export const units = { porcentaje: '%', puntos: 'p' };
export const maxAcademicWeek = 32;

export function coursesWithAdditional(courses, additional = []) {
  const byCourse = new Map();
  for (const entry of additional) {
    if (!byCourse.has(entry.cursoId)) byCourse.set(entry.cursoId, []);
    byCourse.get(entry.cursoId).push(entry);
  }
  return courses.map(course => ({
    ...course,
    evaluaciones: [...course.evaluaciones, ...(byCourse.get(course.id) || [])],
  }));
}

export function saveAdditional(current, courses, draft, editingId) {
  if (!courses.some(course => course.id === draft.cursoId)) {
    throw new Error('Selecciona un curso del calendario.');
  }
  const title = draft.titulo.trim().replace(/\s+/g, ' ');
  if (!title || title.length > 100) {
    throw new Error('Escribe un nombre de hasta 100 caracteres.');
  }
  const weeks = [...new Set(draft.semanas)].sort((a, b) => a - b);
  if (!weeks.length || weeks.some(week => !Number.isInteger(week) || week < 1 || week > maxAcademicWeek)) {
    throw new Error('Selecciona al menos una semana válida.');
  }
  if (editingId && weeks.length !== 1) {
    throw new Error('Selecciona una semana para esta evaluación.');
  }
  if (!Object.hasOwn(units, draft.unidad)) {
    throw new Error('Selecciona puntos o porcentaje.');
  }
  const rawValue = String(draft.valor).trim();
  const value = Number(rawValue.replace(',', '.'));
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(rawValue) || !Number.isSafeInteger(Math.round(value * 100))) {
    throw new Error('Escribe un valor con hasta dos decimales.');
  }
  if (draft.unidad === 'porcentaje' && value > 100) {
    throw new Error('El porcentaje debe estar entre 0 y 100.');
  }

  const previous = current.filter(entry => entry.id !== editingId);
  const duplicates = weeks.filter(week => previous.some(entry =>
    entry.cursoId === draft.cursoId && entry.semana === week
    && entry.tipo.toLocaleLowerCase('es') === title.toLocaleLowerCase('es')
    && entry.unidad === draft.unidad && entry.peso === value,
  ));
  if (duplicates.length) {
    throw new Error(`Esta evaluación ya existe en ${duplicates.length === 1 ? 'la semana' : 'las semanas'} ${duplicates.join(', ')}.`);
  }

  return [...previous, ...weeks.map(week => ({
    id: editingId || crypto.randomUUID(),
    origen: 'manual',
    cursoId: draft.cursoId,
    semana: week,
    tipo: title,
    etiqueta: title,
    peso: value,
    unidad: draft.unidad,
  }))];
}
