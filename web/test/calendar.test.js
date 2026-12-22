import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarRows, weekLoadColor } from '../src/calendar.js';

test('el color de la semana cuenta todas las actividades, incluso si comparten una celda', () => {
  const courses = [
    { evaluaciones: [{ semana: 3 }, { semana: 3, origen: 'manual' }, { semana: 4 }] },
    { evaluaciones: [{ semana: 3 }] },
  ];
  const [empty, , busy, quiet] = calendarRows(courses);
  assert.deepEqual([empty.total, quiet.total, busy.total], [0, 1, 3]);
  assert.equal(new Set([0, 1, 2, 3, 4, 5].map(weekLoadColor)).size, 6);
  assert.equal(weekLoadColor(5), weekLoadColor(6));
});
