import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { evaluationValue } from './calendar.js';
import { Dialog } from './evaluation-dialogs.jsx';

export function AssistantDialog({ courses, onClose, onSuggest, onConfirm }) {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  function changeMessage(value) {
    setMessage(value);
    setResult(null);
    setError('');
  }

  async function suggest(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text || pending) return;
    controller.current = new AbortController();
    setPending(true);
    setError('');
    setResult(null);
    try {
      setResult(await onSuggest(text, controller.current.signal));
    } catch (problem) {
      if (problem.name !== 'AbortError') setError(problem.message);
    } finally {
      setPending(false);
    }
  }

  function confirm() {
    try {
      onConfirm(result.propuesta);
    } catch (problem) {
      setError(problem.message);
    }
  }

  const proposal = result?.propuesta;
  const course = proposal && courses.find(item => item.id === proposal.cursoId);
  return <Dialog title="Agregar con IA" onClose={onClose}>
    <form className="evaluation-form assistant-form" onSubmit={suggest}>
      <label>
        <span>Escribe tu instrucción</span>
        <textarea required rows={4} maxLength={600} value={message} disabled={pending}
          placeholder="Ej. Agrega Exposición de 5 puntos a PI en las semanas 3, 8 y 13"
          onChange={event => changeMessage(event.target.value)} />
      </label>
      <div className="dialog-actions">
        <button type="submit" className="secondary" disabled={pending || !message.trim()}>
          <Sparkles size={16} /> {pending ? 'Preparando propuesta…' : 'Ver propuesta'}
        </button>
      </div>
    </form>
    {result?.aclaracion && <p className="notice" role="status">{result.aclaracion}</p>}
    {proposal && <section className="assistant-preview" aria-label="Propuesta de evaluación">
      <h3>{proposal.titulo}</h3>
      <p>{course?.nombre} · {evaluationValue({ peso: proposal.valor, unidad: proposal.unidad })}</p>
      <p>{proposal.semanas.length === 1 ? 'Semana' : 'Semanas'} {proposal.semanas.join(', ')}</p>
      <small>{result.metodo === 'ollama' ? 'Interpretada con Ollama' : 'Interpretada con reglas locales'}</small>
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={confirm}>Confirmar y agregar</button>
      </div>
    </section>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </Dialog>;
}
