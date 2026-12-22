import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, Download, FileText, Plus, RotateCcw, Upload } from 'lucide-react';
import { calendarRows, evaluationStyle, evaluationValue, weekLoadColor } from './calendar.js';
import { downloadCalendarImage } from './calendar-image.js';
import { saveAdditional } from './additional-evaluations.js';
import { EvaluationDetails, EvaluationForm } from './evaluation-dialogs.jsx';
import { allowedWeeks, rescheduleEvaluation, scheduledCourses } from './reschedule.js';
import './style.css';

const storageKey = 'calendario-evaluaciones:v1';

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.cursos)) return saved;
  } catch {
    // Browser storage is optional.
  }
  return null;
}

function remember(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    // Keep the calendar available for this visit.
  }
}

function mergeCourses(current, incoming) {
  const courses = new Map(current.map(course => [course.id, course]));
  for (const course of incoming) courses.set(course.id, course);
  return [...courses.values()];
}

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Ocurrió un problema al leer los sílabos.');
  }
  return data;
}

function Calendar({ courses, rows, busy, onSelect, onDropEvaluation }) {
  const [dragging, setDragging] = useState(null);
  const draggedCourse = courses.find(course => course.id === dragging?.courseId);
  const destinationWeeks = draggedCourse ? new Set(allowedWeeks(draggedCourse, dragging.item, rows.length)) : null;

  function drop(event, courseId, week) {
    if (!dragging || busy) return;
    event.preventDefault();
    setDragging(null);
    onDropEvaluation(dragging, courseId, week);
  }

  return <div className="table-wrap" tabIndex={0} aria-label="Calendario por semana y curso">
    <table aria-label="Cuadro de evaluaciones">
      <thead>
        <tr><th scope="col">Semana</th>{courses.map(course =>
          <th scope="col" key={course.id}>
            <strong>{course.abreviatura}</strong>
            <span>{course.nombre}</span>
          </th>,
        )}</tr>
      </thead>
      <tbody>
        {rows.map(({ week, cells, total }) => {
          const loadLabel = `${total} ${total === 1 ? 'evaluación' : 'evaluaciones'}`;
          return <tr key={week}>
            <th scope="row" aria-description={loadLabel} title={loadLabel} style={{ backgroundColor: weekLoadColor(total) }}>
              {week}
            </th>
            {courses.map((course, column) =>
              <td key={course.id}
                className={course.id === dragging?.courseId && destinationWeeks?.has(week) ? 'drop-target' : undefined}
                onDragOver={event => {
                  if (!dragging || busy) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                }}
                onDrop={event => drop(event, course.id, week)}>
                {cells[column].map((item, index) =>
                  <button
                    key={item.id ?? item.indiceSilabo ?? index}
                    type="button"
                    className={`evaluation ${evaluationStyle(item.etiqueta)}${item.origen === 'manual' ? ' manual' : ''}`}
                    aria-label={`${course.abreviatura}, semana ${week}, ${item.tipo}, ${evaluationValue(item)}`}
                    disabled={busy}
                    draggable={!busy}
                    onClick={() => onSelect({ item, course })}
                    onDragStart={event => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', item.tipo);
                      setDragging({ item, courseId: course.id });
                    }}
                    onDragEnd={() => setDragging(null)}
                  >
                    <span>{item.etiqueta}</span>
                    <strong>{evaluationValue(item)}</strong>
                  </button>,
                )}
              </td>,
            )}
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}

function App() {
  const [data, setData] = useState(() => readSaved() ?? { cursos: [], adicionales: [] });
  const [errors, setErrors] = useState([]);
  const [notice, setNotice] = useState('');
  const [moveProblem, setMoveProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(null);
  const [beforeReset, setBeforeReset] = useState(null);
  const fileInput = useRef(null);

  function persist(updated) {
    setData(updated);
    remember(updated);
  }

  function resetCalendar() {
    setBeforeReset(data);
    persist({ cursos: [], adicionales: [] });
    setErrors([]);
    setMoveProblem('');
    setSelected(null);
    setNotice('Calendario reiniciado. Carga el primer sílabo.');
  }

  function undoReset() {
    persist(beforeReset);
    setBeforeReset(null);
    setErrors([]);
    setNotice('Calendario anterior restaurado.');
  }

  async function importSyllabi(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setErrors([]);
    setMoveProblem('');
    setNotice('');
    try {
      const payload = new FormData();
      files.forEach(file => payload.append('archivos', file));
      const result = await request('/api/silabos', { method: 'POST', body: payload });
      if (result.cursos.length) {
        persist({ ...data, cursos: mergeCourses(data?.cursos || [], result.cursos) });
        setBeforeReset(null);
        setNotice(result.cursos.length === 1 ? 'Se leyó 1 sílabo.' : `Se leyeron ${result.cursos.length} sílabos.`);
      }
      setErrors(result.errores);
    } catch (error) {
      setErrors([{ archivo: 'Carga de sílabos', mensaje: error.message }]);
    } finally {
      setBusy(false);
    }
  }

  const courses = scheduledCourses(data);
  const rows = calendarRows(courses);
  const count = courses.reduce((total, course) => total + course.evaluaciones.length, 0);
  const periods = [...new Set(courses.map(course => course.periodo).filter(Boolean))];
  const observations = courses.flatMap(course => course.observaciones.map(mensaje => ({ archivo: course.abreviatura, mensaje })));
  const subtitle = [
    periods.join(' · ') || 'Planificación académica',
    courses.length && `${courses.length} ${courses.length === 1 ? 'curso' : 'cursos'}`,
    courses.length && `${count} ${count === 1 ? 'evaluación' : 'evaluaciones'}`,
  ].filter(Boolean).join(' · ');

  function saveEvaluation(draft, id) {
    const additional = saveAdditional(data.adicionales || [], data.cursos, draft, id);
    if (id) {
      const previous = data.adicionales.find(entry => entry.id === id);
      const updated = additional.find(entry => entry.id === id);
      if (previous.cursoId === updated.cursoId && previous.semana !== updated.semana) {
        rescheduleEvaluation(data, previous.cursoId, previous, updated.semana);
      } else if (previous.cursoId !== updated.cursoId && courses.some(course =>
        course.id === updated.cursoId && course.evaluaciones.some(item => item.semana === updated.semana),
      )) {
        throw new Error('Ese curso ya tiene una evaluación en la semana elegida.');
      }
    }
    persist({ ...data, adicionales: additional });
    setEditor(null);
    setNotice(id ? 'Evaluación actualizada.' : 'Evaluación agregada al calendario.');
  }

  function editEvaluation(entry) {
    setSelected(null);
    setEditor({ entry });
  }

  function removeEvaluation(id) {
    persist({ ...data, adicionales: data.adicionales.filter(item => item.id !== id) });
    setSelected(null);
    setNotice('Evaluación eliminada.');
  }

  function moveEvaluation(item, courseId, week) {
    const updated = rescheduleEvaluation(data, courseId, item, week);
    setMoveProblem('');
    if (updated === data) return;
    persist(updated);
    setSelected(null);
    setNotice(`${item.tipo} pasó a la semana ${week}.`);
  }

  function dropEvaluation({ item, courseId }, targetCourseId, week) {
    try {
      if (courseId !== targetCourseId) throw new Error('Mueve la evaluación dentro de su mismo curso.');
      moveEvaluation(item, courseId, week);
    } catch (problem) {
      setNotice('');
      setMoveProblem(problem.message);
    }
  }

  function suggestFromMessage(message, signal) {
    return request('/api/asistente', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        mensaje: message,
        cursos: courses.map(({ id, nombre, abreviatura }) => ({ id, nombre, abreviatura })),
      }),
    });
  }

  async function exportImage() {
    setExporting(true);
    setNotice('');
    setErrors(previous => previous.filter(error => error.archivo !== 'Descarga de imagen'));
    try {
      await downloadCalendarImage(courses, subtitle);
      setNotice('Imagen del calendario preparada.');
    } catch (error) {
      setErrors(previous => [...previous, { archivo: 'Descarga de imagen', mensaje: error.message }]);
    } finally {
      setExporting(false);
    }
  }

  return <main>
    <header className="page-header">
      <div className="identity"><span className="logo"><CalendarDays size={27} /></span>
        <div><h1>Calendario de evaluaciones</h1>
          <p>{subtitle}</p>
        </div>
      </div>
      <input type="file" ref={fileInput} accept="application/pdf,.pdf" multiple onChange={importSyllabi} hidden aria-label="Archivos de sílabo" />
      <div className="header-actions">
        <button type="button" className="secondary" onClick={() => setEditor({})} disabled={busy || !courses.length}>
          <Plus size={16} /> Agregar evaluación
        </button>
        <button type="button" className="secondary" onClick={exportImage} disabled={exporting || busy || !courses.length}>
          <Download size={16} /> {exporting ? 'Preparando imagen…' : 'Descargar imagen'}
        </button>
        <button type="button" className="secondary" onClick={resetCalendar} disabled={busy || !courses.length}>
          <RotateCcw size={16} /> Reiniciar calendario
        </button>
        <button type="button" className="primary" onClick={() => fileInput.current.click()} disabled={busy}>
          <Upload size={17} /> {busy ? 'Leyendo sílabos…' : 'Cargar sílabos'}
        </button>
      </div>
    </header>
    {notice && <p className="notice" role="status">{notice}</p>}
    {moveProblem && <p className="messages" role="alert">{moveProblem}</p>}
    {beforeReset && <button type="button" className="undo-button" onClick={undoReset} disabled={busy}>Deshacer reinicio</button>}
    {(errors.length > 0 || observations.length > 0) &&
      <ul className="messages" aria-label="Observaciones de lectura">
        {[...errors, ...observations].map(({ archivo, mensaje }, index) =>
          <li key={index}><strong>{archivo}</strong> · {mensaje}</li>,
        )}
      </ul>}
    {courses.length ? <>
      <p className="calendar-help">Arrastra una evaluación o ábrela para cambiarla de semana.</p>
      <Calendar courses={courses} rows={rows} busy={busy} onSelect={setSelected} onDropEvaluation={dropEvaluation} />
    </> :
      <div className="empty">
        <FileText size={29} />
        <h2>Carga tus sílabos</h2>
        <p>Selecciona un PDF o varios para empezar a armar tu cuadro.</p>
      </div>}
    {selected && <EvaluationDetails selection={selected} onClose={() => setSelected(null)}
      onEdit={editEvaluation} onRemove={removeEvaluation}
      availableWeeks={allowedWeeks(selected.course, selected.item, rows.length)}
      onReschedule={week => moveEvaluation(selected.item, selected.course.id, week)} />}
    {editor && <EvaluationForm courses={courses} entry={editor.entry} onClose={() => setEditor(null)}
      onSave={saveEvaluation} onSuggest={suggestFromMessage} />}
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
