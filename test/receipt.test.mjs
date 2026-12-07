import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiptHtml } from '../src/receipt.mjs';
const record = {id:'registro-1',studentName:'Ana <script>alert(1)</script>',className:'8º A',enteredAt:new Date('2026-01-02T08:30:00').getTime(),reason:'Consulta & exames',kind:'departure'};
test('comprovantes de saída e chegada escapam conteúdo e oferecem larguras térmicas',()=>{
  const html=receiptHtml(record,'Escola Teste','Marina');
  assert.match(html,/Comprovante de saída/);
  assert.match(html,/Motivo/);
  assert.match(html,/width:50mm/);
  assert.match(html,/Ana &lt;script&gt;/);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/Consulta &amp; exames/);
  assert.match(html,/registro-1/);
  const arrival=receiptHtml({...record,kind:'arrival'},'Escola Teste','Marina','80');
  assert.match(arrival,/Comprovante de chegada/);
  assert.match(arrival,/width:72mm/);
  assert.match(arrival,/Motivo do Atraso/);
});
