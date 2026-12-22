import { units } from './additional-evaluations.js';

const numberFormat = new Intl.NumberFormat('es-PE');
const weekLoadColors = ['#f6f8fb', '#e6f2f6', '#d6eaf1', '#c2e0e8', '#a9d5e0', '#91c9d6'];
export const evaluationValue = item => `${numberFormat.format(item.peso)} ${units[item.unidad] || '%'}`;
export const weekLoadColor = total => weekLoadColors[Math.min(total, weekLoadColors.length - 1)];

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
  return Array.from({ length: count }, (_, index) => {
    const week = index + 1;
    const cells = byWeek.map(weeks => weeks.get(week) || []);
    const total = cells.reduce((sum, cell) => sum + cell.length, 0);
    return { week, cells, total };
  });
}

export function evaluationStyle(label) {
  if (label === 'Proyecto') return 'project';
  if (label === 'Exposición') return 'oral';
  return 'assessment';
}
