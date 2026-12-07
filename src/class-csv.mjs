import { userError } from "./errors.mjs";
import { nameKey, parseRecords, studentImportId } from './student-csv.mjs';
export const MAX_CLASSES = 100;
export const SHIFTS = ['Manhã', 'Tarde', 'Noite', 'Integral'];
const clean = value => String(value ?? '').trim().normalize('NFC');
const fold = value => nameKey(value).normalize('NFD').replace(/\p{Diacritic}/gu, '');
export const classKey = row => JSON.stringify([nameKey(row.name), fold(row.shift), Number(row.year)]);
export const classImportId = row => studentImportId('class', classKey(row));
export function validateClass(row) {
  const name = clean(row.name).replace(/\s+/gu, ' ');
  const shift = SHIFTS.find(v => fold(v) === fold(clean(row.shift))) || clean(row.shift);
  const year = Number(row.year);
  const error = !name ? 'Informe o nome da turma.' : name.length > 100 ? 'Nome deve ter até 100 caracteres.' : /[\u0000-\u001f\u007f]/u.test(name) ? 'Nome contém caracteres inválidos.' : !SHIFTS.includes(shift) ? 'Turno deve ser Manhã, Tarde, Noite ou Integral.' : !Number.isInteger(year) || year < 2000 || year > 2100 ? 'Ano deve ser um inteiro entre 2000 e 2100.' : '';
  return { ...row, name, shift, year, error };
}
export function parseClassList(text, shift, year) {
  const rows = text.split(/\r\n?|\n/u).map((name, i) => ({name, line:i+1, shift, year})).filter(r => r.name.trim());
  if(rows.length > MAX_CLASSES) throw userError(`Importe até ${MAX_CLASSES} turmas por lote.`);
  return rows.map(validateClass);
}
export function parseClassCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  if(text.includes('\0')) throw userError('Selecione um CSV de texto válido.');
  const header = text.split(/\r\n?|\n/u).find(line=>line.trim()) || '';
  const delimiter = [';', ',', '\t'].sort((a,b)=>header.split(b).length-header.split(a).length)[0];
  const records = parseRecords(text, delimiter);
  if(!records.length) throw userError('O arquivo está vazio.');
  const columns = records[0].values.map(fold);
  const aliases = [['nome', 'turma', 'nome da turma'], ['turno'], ['ano', 'ano letivo']];
  const indexes = aliases.map(names => columns.map((v,i)=>names.includes(v)?i:-1).filter(i=>i>=0));
  if(indexes.some(i=>i.length!==1)) throw userError('O CSV precisa das colunas nome, turno e ano. Baixe o modelo para conferir.');
  const data = records.slice(1);
  if(!data.length) throw userError('O arquivo contém somente o cabeçalho.');
  if(data.length > MAX_CLASSES) throw userError(`Importe até ${MAX_CLASSES} turmas por arquivo.`);
  return data.map(r=>{
    const row = validateClass({line:r.line, name:r.values[indexes[0][0]], shift:r.values[indexes[1][0]], year:r.values[indexes[2][0]]});
    if(r.values.length!==columns.length) row.error='Quantidade de colunas diferente do cabeçalho.';
    return row;
  });
}
export function previewClasses(rows, existing) {
  const seen = new Set(existing.map(classKey));
  return rows.map(row=>{
    const key = classKey(row);
    const status = row.error ? 'invalid' : seen.has(key) ? 'duplicate' : 'ready';
    if(!row.error) seen.add(key);
    return {...row, status};
  });
}
export function validateClassBatch(rows) {
  if(!Array.isArray(rows) || !rows.length || rows.length>MAX_CLASSES) throw userError(`Selecione entre 1 e ${MAX_CLASSES} turmas.`);
  const unique = new Map();
  for(const raw of rows) {
    if(!raw || typeof raw.name!=='string' || typeof raw.shift!=='string') throw userError('Dados de turma inválidos.');
    const row=validateClass(raw);
    if(row.error) throw userError(row.error);
    unique.set(classKey(row), {name:row.name, shift:row.shift, year:row.year});
  }
  return [...unique.values()];
}
