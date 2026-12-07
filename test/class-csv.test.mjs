import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClassCsv, parseClassList, previewClasses, validateClassBatch, classImportId, MAX_CLASSES } from '../src/class-csv.mjs';

test('turmas: CSV aceita BOM, acentos, ponto e vírgula e normaliza turno e ano',()=>{
  const rows=parseClassCsv('\uFEFFnome;turno;ano\r\n8º ano A;manha;2026\r\n9º ano B;Tarde;2027');
  assert.equal(rows.length,2);assert.equal(rows[0].shift,'Manhã');assert.equal(rows[0].year,2026);assert.equal(rows[0].error,'');
});
test('turmas: CSV aceita vírgulas entre aspas, tabulação e cabeçalhos alternativos',()=>{
  assert.equal(parseClassCsv('turma,turno,ano letivo\n"8º ano, A",Integral,2026')[0].name,'8º ano, A');
  assert.equal(parseClassCsv('nome\tturno\tano\nA\tNoite\t2026')[0].shift,'Noite');
});
test('turmas: estrutura inválida e limites bloqueiam importação',()=>{
  for(const text of ['', 'nome;ano\nA;2026','nome;turno;ano','nome;nome;turno;ano\nA;B;Manhã;2026','nome;turno;ano\n"A;Manhã;2026']) assert.throws(()=>parseClassCsv(text));
  assert.throws(()=>parseClassList(Array(MAX_CLASSES+1).fill('A').join('\n'),'Manhã',2026));
  assert.throws(()=>validateClassBatch([]));assert.throws(()=>validateClassBatch([{name:'A',shift:'Outro',year:2026}]));
});
test('turmas: erros de linha identificam campos inválidos sem descartar prévia',()=>{
  const rows=parseClassCsv('nome;turno;ano\n;Manhã;2026\nA;Outro;2026\nB;Tarde;1999\nC;Noite;2026;extra\nD;Integral;2026');
  assert.deepEqual(rows.map(r=>!!r.error),[true,true,true,true,false]);
});
test('turmas: lista mantém linha original, turno e ano comuns; duplicação considera os três campos',()=>{
  const rows=parseClassList(' 8º ano A \n\n8º   ano A\n9º ano B','Manhã',2026);
  assert.equal(rows[2].line,4);
  const preview=previewClasses(rows,[{name:'8º ano A',shift:'Manhã',year:2026}]);
  assert.deepEqual(preview.map(r=>r.status),['duplicate','duplicate','ready']);
  assert.equal(previewClasses(rows,[{name:'8º ano A',shift:'Tarde',year:2026}])[0].status,'ready');
});
test('turmas: lote valida tudo e IDs estáveis permitem reenvio sem novas cópias',async()=>{
  const a={name:'8º ano A',shift:'Manhã',year:2026};
  const b={name:' 8º ANO A ',shift:'manha',year:'2026'};
  assert.equal(validateClassBatch([a,b]).length,1);
  assert.equal(await classImportId(a),await classImportId(b));
  assert.notEqual(await classImportId(a),await classImportId({...a,year:2027}));
});
