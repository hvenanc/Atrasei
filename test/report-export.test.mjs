import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reportText} from '../src/report-export.mjs';
test('compartilhamento mantém contexto, ordenação e separa saídas abertas do tempo consolidado',()=>{
 const text=reportText({school:'Escola Teste',author:'Professora Ana',generatedAt:'20/10/2026 15:00 (America/Recife)',period:'01/10/2026 até 20/10/2026',className:'8º A',studentName:'Todos os alunos',reason:'Água',sort:'Maior tempo fora',demo:true,rows:[{studentId:'b',name:'Bruno',bathroom:0,water:2,office:0,snack:1,total:3,time:120000,open:1},{studentId:'a',name:'Alice',bathroom:0,water:1,office:0,snack:0,total:1,time:60000,open:0}],arrivals:[{studentName:'Carla Silva',className:'8º A',date:'2026-10-20',reason:'Matemática',enteredAt:new Date('2026-10-20T08:10:00').getTime()}]});
 assert.ok(text.includes('Turma: 8º A'));
 assert.ok(text.includes('Motivo: Água'));
 assert.ok(text.includes('America/Recife'));
 assert.ok(text.includes('DEMONSTRAÇÃO'));
 assert.ok(text.includes('Total de saídas: 4'));
 assert.ok(text.includes('Lanche: 1'));
 assert.ok(text.includes('ALUNOS QUE CHEGARAM ATRASADOS (1)'));
 assert.ok(text.includes('Carla Silva | 8º A | 20/10/2026 | Matemática | 08:10'));
 assert.ok(text.includes('Tempo consolidado: 03:00'));
 assert.ok(text.includes('Saídas em andamento: 1 (tempo não incluído'));
 assert.ok(text.indexOf('Bruno')<text.indexOf('Alice'));
});
