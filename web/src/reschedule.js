import { coursesWithAdditional, maxAcademicWeek } from './additional-evaluations.js';

function syllabusSchedule(course) {
  return JSON.stringify([
    course.periodo,
    course.evaluaciones.map(({ semana, tipo, peso }) => [semana, tipo, peso]),
  ]);
}

export function scheduledCourses({ cursos, adicionales, reprogramaciones = [] }) {
  const official = cursos.map(course => {
    const schedule = syllabusSchedule(course);
    const changed = new Map(reprogramaciones
      .filter(move => move.cursoId === course.id && move.plan === schedule)
      .map(move => [move.indice, move.semana]));
    return {
      ...course,
      evaluaciones: course.evaluaciones.map((entry, index) => ({
        ...entry,
        indiceSilabo: index,
        semanaOriginal: entry.semana,
        semana: changed.get(index) ?? entry.semana,
      })),
    };
  });
  return coursesWithAdditional(official, adicionales);
}

export function movementError(course, item, destination) {
  if (!Number.isInteger(destination) || destination < 1 || destination > maxAcademicWeek) {
    return 'Selecciona una semana válida.';
  }
  if (destination === item.semana) return null;
  let previous = 0;
  let next = maxAcademicWeek + 1;
  for (const entry of course.evaluaciones) {
    if (entry.semana === destination) return 'Ese curso ya tiene una evaluación en la semana elegida.';
    if (entry.semana < item.semana) previous = Math.max(previous, entry.semana);
    if (entry.semana > item.semana) next = Math.min(next, entry.semana);
  }
  if (destination >= next) return `La evaluación debe quedar antes de la siguiente, que está en la semana ${next}.`;
  if (destination <= previous) return `La evaluación debe quedar después de la anterior, que está en la semana ${previous}.`;
  return null;
}

export function allowedWeeks(course, item, weekCount) {
  return Array.from({ length: weekCount }, (_, index) => index + 1)
    .filter(week => week !== item.semana && !movementError(course, item, week));
}

export function rescheduleEvaluation(data, courseId, item, destination) {
  const original = data.cursos.find(course => course.id === courseId);
  if (!original) throw new Error('El curso ya no está en el calendario.');
  const [course] = scheduledCourses({ ...data, cursos: [original] });
  const current = course.evaluaciones.find(entry => item.id
    ? entry.id === item.id
    : entry.indiceSilabo === item.indiceSilabo,
  );
  if (!current) throw new Error('La evaluación ya no está en el calendario.');
  const error = movementError(course, current, destination);
  if (error) throw new Error(error);
  if (destination === current.semana) return data;

  if (current.origen === 'manual') {
    return {
      ...data,
      adicionales: data.adicionales.map(entry => entry.id === current.id ? { ...entry, semana: destination } : entry),
    };
  }
  const plan = syllabusSchedule(original);
  const indice = current.indiceSilabo;
  const moves = (data.reprogramaciones || []).filter(move =>
    move.cursoId !== courseId || move.plan !== plan || move.indice !== indice,
  );
  if (destination !== current.semanaOriginal) moves.push({ cursoId: courseId, plan, indice, semana: destination });
  return { ...data, reprogramaciones: moves };
}
