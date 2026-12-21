import { units } from './additional-evaluations.js';

const numberFormat = new Intl.NumberFormat('es-PE');
export const percent = value => `${numberFormat.format(value)} %`;
export const evaluationValue = item => `${numberFormat.format(item.peso)} ${units[item.unidad] || '%'}`;

export function calendarRows(courses) {
  const byWeek = courses.map(course => {
    const weeks = new Map();
    for (const item of course.evaluaciones) {
      if (!weeks.has(item.semana)) weeks.set(item.semana, []);
      weeks.get(item.semana).push(item);
    }
    return weeks;
  });
  const count = Math.max(16, ...byWeek.flatMap(weeks => [...weeks.keys()]));
  return Array.from({ length: count }, (_, index) => ({
    week: index + 1,
    cells: byWeek.map(weeks => weeks.get(index + 1) || []),
  }));
}

export function evaluationStyle(label) {
  if (label === 'Proyecto') return 'project';
  if (label === 'Exposición') return 'oral';
  return 'assessment';
}
