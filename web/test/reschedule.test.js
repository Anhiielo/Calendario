import assert from 'node:assert/strict';
import test from 'node:test';
import { allowedWeeks, rescheduleEvaluation, scheduledCourses } from '../src/reschedule.js';

const eda = {
  id: 'eda', periodo: '2026-2',
  evaluaciones: [
    { semana: 4, tipo: 'Ejercicio 1', peso: 15 },
    { semana: 8, tipo: 'Ejercicio 2', peso: 20 },
    { semana: 13, tipo: 'Proyecto', peso: 30 },
    { semana: 15, tipo: 'Ejercicio 3', peso: 35 },
  ],
};
const gpo = { id: 'go', periodo: '2026-2', evaluaciones: [{ semana: 5, tipo: 'Examen', peso: 25 }] };
const initial = { cursos: [eda, gpo], adicionales: [] };

test('mueve solo la evaluación elegida y admite coincidencias con otro curso', () => {
  const [course] = scheduledCourses(initial);
  const updated = rescheduleEvaluation(initial, eda.id, course.evaluaciones[0], 5);
  assert.deepEqual(scheduledCourses(updated)[0].evaluaciones.map(item => item.semana), [5, 8, 13, 15]);
  assert.equal(scheduledCourses(updated)[1].evaluaciones[0].semana, 5);
  assert.equal(eda.evaluaciones[0].semana, 4);
  assert.equal(scheduledCourses(updated)[0].evaluaciones[0].semanaOriginal, 4);
});

test('rechaza semanas ocupadas y que el examen cruce a otro del mismo curso', () => {
  const [course] = scheduledCourses(initial);
  const [first, second] = course.evaluaciones;
  assert.throws(() => rescheduleEvaluation(initial, eda.id, first, 8), /ya tiene/);
  assert.throws(() => rescheduleEvaluation(initial, eda.id, first, 9), /antes de la siguiente/);
  assert.throws(() => rescheduleEvaluation(initial, eda.id, second, 3), /después de la anterior/);
  assert.deepEqual(allowedWeeks(course, first, 16), [1, 2, 3, 5, 6, 7]);
});

test('usa la semana actual de la siguiente evaluación después de otro movimiento', () => {
  const [course] = scheduledCourses(initial);
  const updated = rescheduleEvaluation(initial, eda.id, course.evaluaciones[1], 10);
  const [latest] = scheduledCourses(updated);
  assert.ok(allowedWeeks(latest, latest.evaluaciones[0], 16).includes(8));
});

test('conserva el movimiento al recargar el mismo cuadro de evaluaciones', () => {
  const [course] = scheduledCourses(initial);
  const updated = rescheduleEvaluation(initial, eda.id, course.evaluaciones[0], 5);
  const sameSchedule = { ...eda, evaluaciones: eda.evaluaciones.map(item => ({ ...item, pagina: 4 })) };
  assert.equal(scheduledCourses({ ...updated, cursos: [sameSchedule] })[0].evaluaciones[0].semana, 5);
  const revised = { ...eda, evaluaciones: [{ ...eda.evaluaciones[0], semana: 6 }, ...eda.evaluaciones.slice(1)] };
  assert.equal(scheduledCourses({ ...updated, cursos: [revised] })[0].evaluaciones[0].semana, 6);
  const reverted = rescheduleEvaluation(updated, eda.id, course.evaluaciones[0], 4);
  assert.deepEqual(reverted.reprogramaciones, []);
});

test('mueve una evaluación manual sin alterar sus puntos ni las evaluaciones del sílabo', () => {
  const manual = { id: 'manual-1', cursoId: eda.id, origen: 'manual', tipo: 'Exposición', semana: 6, peso: 5, unidad: 'puntos' };
  const data = { ...initial, adicionales: [manual] };
  const updated = rescheduleEvaluation(data, eda.id, manual, 7);
  assert.deepEqual(updated.adicionales, [{ ...manual, semana: 7 }]);
  assert.equal(updated.cursos, data.cursos);
  assert.throws(() => rescheduleEvaluation(data, eda.id, manual, 9), /antes de la siguiente/);
  assert.throws(() => rescheduleEvaluation(data, eda.id, scheduledCourses(data)[0].evaluaciones[0], 7), /antes de la siguiente/);
});
