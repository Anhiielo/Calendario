import assert from 'node:assert/strict';
import test from 'node:test';
import { coursesWithAdditional, saveAdditional } from '../src/additional-evaluations.js';
import { calendarRows, evaluationValue } from '../src/calendar.js';

const syllabus = { id: 'propuesta de investigacion', evaluaciones: [{ semana: 5, peso: 20 }] };
const request = {
  cursoId: syllabus.id,
  titulo: ' Exposición ',
  semanas: [13, 3, 8, 8],
  valor: '5',
  unidad: 'puntos',
};

test('crea una evaluación por semana y distingue puntos de porcentaje', () => {
  const results = saveAdditional([], [syllabus], request);
  assert.deepEqual(results.map(entry => entry.semana), [3, 8, 13]);
  assert.equal(new Set(results.map(entry => entry.id)).size, 3);
  assert.equal(results[0].tipo, 'Exposición');
  assert.equal(evaluationValue(results[0]), '5 p');
  assert.equal(evaluationValue(syllabus.evaluaciones[0]), '20 %');
});

test('los adicionales se combinan con el sílabo actualizado sin cambiar los datos de origen', () => {
  const additional = saveAdditional([], [syllabus], request);
  const latest = { ...syllabus, evaluaciones: [{ semana: 5, peso: 25 }, { semana: 8, peso: 15 }] };
  const calendar = calendarRows(coursesWithAdditional([latest], additional));
  assert.deepEqual(calendar[7].cells[0].map(evaluationValue), ['15 %', '5 p']);
  assert.equal(latest.evaluaciones.length, 2);
  assert.equal(coursesWithAdditional([syllabus]).at(0).evaluaciones.length, 1);
});

test('editar reemplaza una sola entrada y conserva su identidad', () => {
  const initial = saveAdditional([], [syllabus], request);
  const updated = saveAdditional(initial, [syllabus], {
    ...request, semanas: [9], valor: '7,5',
  }, initial[1].id);
  assert.equal(updated.length, 3);
  assert.deepEqual(updated.map(entry => entry.semana).sort((a, b) => a - b), [3, 9, 13]);
  assert.equal(evaluationValue(updated.find(entry => entry.id === initial[1].id)), '7.5 p');
});

test('rechaza porcentajes inválidos, semanas vacías y duplicados', () => {
  assert.throws(() => saveAdditional([], [syllabus], {
    ...request, unidad: 'porcentaje', valor: '101',
  }), /entre 0 y 100/);
  assert.throws(() => saveAdditional([], [syllabus], { ...request, semanas: [] }), /semana válida/);
  const initial = saveAdditional([], [syllabus], request);
  assert.throws(() => saveAdditional(initial, [syllabus], request), /ya existe/);
  assert.equal(initial.length, 3);
});
