import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskDateInput, dateKey, formatDate, formatTime, formatDateTime, parseDate, parseDateTime } from '../src/date-time.mjs';
import { receiptHtml } from '../src/receipt.mjs';
import { filterExits } from '../src/domain.mjs';
test('formato brasileiro e virada do dia usam UTC−3 independente do dispositivo', () => {
  const instant = Date.parse('2026-12-06T02:05:00Z');
  assert.equal(dateKey(instant), '2026-12-05');
  assert.equal(formatDateTime(instant), '05/12/2026 23:05');
  assert.equal(formatTime(Date.parse('2026-12-06T03:00:00Z')), '00:00');
  assert.equal(formatDate('2026-01-02'), '02/01/2026');
  assert.equal(parseDateTime('05/12/2026 23:05'), instant);
});
test('datas e horas inválidas são rejeitadas, incluindo anos bissextos', () => {
  assert.equal(parseDate('29/02/2024'), '2024-02-29');
  for (const value of ['29/02/2026', '31/04/2026', '12/31/2026', '2026-12-05']) assert.equal(parseDate(value), '');
  for (const value of ['05/12/2026 24:00', '05/12/2026 12:60', '31/02/2026 12:00']) assert.ok(Number.isNaN(parseDateTime(value)));
});
test('comprovantes e limites dos relatórios concordam à meia-noite de Brasília', () => {
  const enteredAt = Date.parse('2026-12-06T02:59:00Z');
  assert.match(receiptHtml({ enteredAt }, 'Escola', 'Ana'), /05\/12\/2026 23:59/);
  const rows = [{startedAt: enteredAt}, {startedAt: Date.parse('2026-12-06T03:00:00Z')}];
  assert.deepEqual(filterExits(rows, {from:'2026-12-05',to:'2026-12-05'}), [rows[0]]);
});

test('máscara aceita digitação parcial, colagem, exclusão e data com hora', () => {
  assert.deepEqual(['', '0', '05', '051', '0512', '05122', '05122026'].map(v => maskDateInput(v)), ['', '0', '05', '05/1', '05/12', '05/12/2', '05/12/2026']);
  assert.equal(maskDateInput('05/12/2026'), '05/12/2026');
  assert.equal(maskDateInput('051220262305', true), '05/12/2026 23:05');
  assert.equal(maskDateInput('05/12/2026 23:0', true), '05/12/2026 23:0');
  assert.equal(maskDateInput('abc051220261234'), '05/12/2026');
});

test('horário histórico de Recife preserva a data local', () => {
  assert.equal(parseDateTime('10/01/2002 00:15'), Date.parse('2002-01-10T02:15:00Z'));
  assert.ok(Number.isNaN(parseDateTime('14/10/2001 00:15')));
});
