import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { evaluationValue } from './calendar.js';
import { maxAcademicWeek } from './additional-evaluations.js';

function Dialog({ title, subtitle, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return <dialog ref={dialog} aria-labelledby="evaluation-dialog-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="details">
      <div className="details-heading">
        <div>
          {subtitle && <p>{subtitle}</p>}
          <h2 id="evaluation-dialog-title">{title}</h2>
        </div>
        <button className="icon-button" aria-label="Cerrar diálogo" onClick={onClose}><X size={20} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function EvaluationDetails({ selection, onClose, onEdit, onRemove, availableWeeks, onReschedule }) {
  const { item, course } = selection;
  const isManual = item.origen === 'manual';
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [moving, setMoving] = useState(false);
  const [week, setWeek] = useState('');
  const [error, setError] = useState('');

  function submitMove(event) {
    event.preventDefault();
    try {
      onReschedule(Number(week));
    } catch (problem) {
      setError(problem.message);
    }
  }

  return <Dialog title={item.tipo} subtitle={course.nombre} onClose={onClose}>
    <dl>
      <div><dt>Semana</dt><dd>{item.semana}</dd></div>
      <div><dt>Valor</dt><dd>{evaluationValue(item)}</dd></div>
      {!isManual && item.semanaOriginal !== item.semana &&
        <div><dt>Semana en el sílabo</dt><dd>{item.semanaOriginal}</dd></div>}
      <div className="source">
        <dt>Fuente</dt><dd>{isManual ? 'Agregada manualmente' : `${course.archivo}, página ${item.pagina}`}</dd>
      </div>
    </dl>
    {confirmRemove ? <div className="removal">
        <p>¿Eliminar esta evaluación de la semana {item.semana}?</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => setConfirmRemove(false)}>Cancelar</button>
          <button type="button" className="danger" onClick={() => onRemove(item.id)}>Confirmar eliminación</button>
        </div>
      </div> : moving ? <form className="evaluation-form" onSubmit={submitMove}>
        {availableWeeks.length > 0 ? <label>
          <span>Nueva semana</span>
          <select value={week} required onChange={event => { setWeek(event.target.value); setError(''); }}>
            <option value="">Selecciona una semana</option>
            {availableWeeks.map(option => <option key={option} value={option}>Semana {option}</option>)}
          </select>
        </label> : <p className="move-help">No hay semanas libres para mover esta evaluación sin cambiar su orden.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => { setMoving(false); setWeek(''); setError(''); }}>Cancelar</button>
          {availableWeeks.length > 0 && <button type="submit" className="primary">Confirmar cambio</button>}
        </div>
      </form> : <div className="dialog-actions">
        {isManual && <>
          <button type="button" className="secondary" onClick={() => setConfirmRemove(true)}>Eliminar</button>
          <button type="button" className="secondary" onClick={() => onEdit(item)}>Editar evaluación</button>
        </>}
        <button type="button" className="primary" onClick={() => setMoving(true)}>Mover de semana</button>
      </div>}
  </Dialog>;
}

export function EvaluationForm({ courses, entry, onClose, onSave, onSuggest }) {
  const [draft, setDraft] = useState(() => entry ? {
    cursoId: entry.cursoId, titulo: entry.tipo, semanas: [entry.semana],
    valor: String(entry.peso), unidad: entry.unidad,
  } : { cursoId: '', titulo: '', semanas: [], valor: '', unidad: 'puntos' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [suggestionStatus, setSuggestionStatus] = useState('');
  const [pending, setPending] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const weekCount = Math.min(maxAcademicWeek, Math.max(16, ...courses.flatMap(
    course => course.evaluaciones.map(item => item.semana),
  ), ...draft.semanas));

  function setField(name, value) {
    setDraft(previous => ({ ...previous, [name]: value }));
    setError('');
  }

  function toggleWeek(week) {
    const selection = draft.semanas;
    const weeks = selection.includes(week)
      ? selection.filter(item => item !== week)
      : entry ? [week] : [...selection, week];
    setField('semanas', weeks);
  }

  async function fillForm(event) {
    event.preventDefault();
    if (!message.trim() || pending) return;
    controller.current = new AbortController();
    const { signal } = controller.current;
    setPending(true);
    setError('');
    setSuggestionStatus('');
    try {
      const { propuesta, aclaracion, metodo } = await onSuggest(message.trim(), signal);
      if (signal.aborted) return;
      if (!propuesta) {
        setSuggestionStatus(aclaracion || 'Describe la evaluación que quieres agregar.');
        return;
      }
      setDraft({ ...propuesta, valor: String(propuesta.valor) });
      setSuggestionStatus(metodo === 'ollama' ? 'Campos completados con Ollama.' : 'Campos completados con reglas locales.');
    } catch (problem) {
      if (!signal.aborted) setSuggestionStatus(problem.message);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (pending) return;
    try {
      onSave(draft, entry?.id);
    } catch (problem) {
      setError(problem.message);
    }
  }

  return <Dialog title={entry ? 'Editar evaluación' : 'Agregar evaluación'} onClose={onClose}>
    {!entry && <form className="evaluation-form assistant-form" onSubmit={fillForm}>
      <label>
        <span>Instrucción para completar el formulario (opcional)</span>
        <textarea rows={3} maxLength={600} value={message} disabled={pending}
          placeholder="Ej. Agrega Exposición de 5 puntos a PI en las semanas 3, 8 y 13"
          onChange={event => { setMessage(event.target.value); setSuggestionStatus(''); }} />
      </label>
      <button type="submit" className="secondary" disabled={pending || !message.trim()}>
        <Sparkles size={16} /> {pending ? 'Completando formulario…' : 'Completar formulario'}
      </button>
      {suggestionStatus && <p className="assistant-status" role="status">{suggestionStatus}</p>}
    </form>}
    <form onSubmit={submit} className="evaluation-form">
      <fieldset className="evaluation-fields" aria-label="Datos de la evaluación" disabled={pending}>
        <label>
          <span>Curso</span>
          <select required value={draft.cursoId} onChange={event => setField('cursoId', event.target.value)}>
            <option value="">Selecciona un curso</option>
            {courses.map(course => <option key={course.id} value={course.id}>{course.nombre}</option>)}
          </select>
        </label>
        <label>
          <span>Nombre de la evaluación</span>
          <input required maxLength={100} placeholder="Ej. Exposición"
            value={draft.titulo} onChange={event => setField('titulo', event.target.value)} />
        </label>
        <fieldset>
          <legend>{entry ? 'Semana' : 'Semanas'}</legend>
          <div className="week-picker">
            {Array.from({ length: weekCount }, (_, index) => index + 1).map(week =>
              <button type="button" key={week} aria-pressed={draft.semanas.includes(week)} aria-label={`Semana ${week}`}
                onClick={() => toggleWeek(week)}>{week}</button>,
            )}
          </div>
        </fieldset>
        <div className="value-fields">
          <label>
            <span>Valor</span>
            <input required inputMode="decimal" placeholder="Ej. 5"
              value={draft.valor} onChange={event => setField('valor', event.target.value)} />
          </label>
          <label>
            <span>Unidad</span>
            <select value={draft.unidad} onChange={event => setField('unidad', event.target.value)}>
              <option value="puntos">Puntos</option>
              <option value="porcentaje">Porcentaje (%)</option>
            </select>
          </label>
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="primary" disabled={pending}>{entry ? 'Guardar cambios' : 'Guardar evaluación'}</button>
      </div>
    </form>
  </Dialog>;
}
