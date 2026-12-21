import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { evaluationValue } from './calendar.js';
import { maxAcademicWeek } from './additional-evaluations.js';

export function Dialog({ title, subtitle, onClose, children }) {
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

export function EvaluationDetails({ selection, onClose, onEdit, onRemove }) {
  const { item, course } = selection;
  const isManual = item.origen === 'manual';
  const [confirmRemove, setConfirmRemove] = useState(false);
  return <Dialog title={item.tipo} subtitle={course.nombre} onClose={onClose}>
    <dl>
      <div><dt>Semana</dt><dd>{item.semana}</dd></div>
      <div><dt>Valor</dt><dd>{evaluationValue(item)}</dd></div>
      <div className="source">
        <dt>Fuente</dt><dd>{isManual ? 'Agregada manualmente' : `${course.archivo}, página ${item.pagina}`}</dd>
      </div>
    </dl>
    {isManual && (confirmRemove
      ? <div className="removal">
        <p>¿Eliminar esta evaluación de la semana {item.semana}?</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => setConfirmRemove(false)}>Cancelar</button>
          <button type="button" className="danger" onClick={() => onRemove(item.id)}>Confirmar eliminación</button>
        </div>
      </div>
      : <div className="dialog-actions">
        <button type="button" className="secondary" onClick={() => setConfirmRemove(true)}>Eliminar</button>
        <button type="button" className="primary" onClick={() => onEdit(item)}>Editar evaluación</button>
      </div>
    )}
  </Dialog>;
}

export function EvaluationForm({ courses, entry, onClose, onSave }) {
  const [draft, setDraft] = useState(() => entry ? {
    cursoId: entry.cursoId, titulo: entry.tipo, semanas: [entry.semana],
    valor: String(entry.peso), unidad: entry.unidad,
  } : { cursoId: '', titulo: '', semanas: [], valor: '', unidad: 'puntos' });
  const [error, setError] = useState('');
  const weekCount = Math.min(maxAcademicWeek, Math.max(16, ...courses.flatMap(
    course => course.evaluaciones.map(item => item.semana),
  )));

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

  function submit(event) {
    event.preventDefault();
    try {
      onSave(draft, entry?.id);
    } catch (problem) {
      setError(problem.message);
    }
  }

  return <Dialog title={entry ? 'Editar evaluación' : 'Agregar evaluación'} onClose={onClose}>
    <form onSubmit={submit} className="evaluation-form">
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
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="primary">{entry ? 'Guardar cambios' : 'Guardar evaluación'}</button>
      </div>
    </form>
  </Dialog>;
}
