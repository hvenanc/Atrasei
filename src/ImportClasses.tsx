import { friendly } from "./errors.mjs";
import { dateKey } from "./date-time.mjs";
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Download, Upload, CheckCircle2 } from 'lucide-react';
import { MAX_CLASSES, SHIFTS, parseClassList, parseClassCsv, previewClasses, type ClassInput, type ClassRow } from './class-csv.mjs';

export default function ImportClasses({existing, onImport}: {
  existing: ClassInput[];
  onImport: (classes: ClassInput[]) => Promise<{imported:number; skipped:number}>;
}) {
  const [mode, setMode] = useState<'paste'|'csv'>('paste');
  const [text, setText] = useState('');
  const [shift, setShift] = useState('Manhã');
  const [year, setYear] = useState(String(Number(dateKey().slice(0, 4))));
  const [fileRows, setFileRows] = useState<ClassRow[]>([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const parsed = useMemo(()=>{
    try { return {rows:mode==='paste'?parseClassList(text,shift,Number(year)):fileRows, error:''}; }
    catch(e) { return {rows:[],error:friendly(e)}; }
  },[mode,text,shift,year,fileRows]);
  const preview = previewClasses(parsed.rows,existing);
  const ready = preview.filter(r=>r.status==='ready');
  const invalid = preview.filter(r=>r.status==='invalid');
  const duplicates = preview.filter(r=>r.status==='duplicate');
  const locked = reading || busy;
  const change = () => {setError('');setResult('');};
  const load = async (event:ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const token = ++sequence.current;
    change();setFileRows([]);setFilename(file?.name || '');setReading(false);
    if(!file) return;
    if(file.size>256*1024) {setError('O arquivo deve ter até 256 KB.');return;}
    setReading(true);
    try {
      const bytes=await file.arrayBuffer();
      let content;
      try {content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch {content=new TextDecoder('windows-1252').decode(bytes);}
      const rows=parseClassCsv(content);
      if(token===sequence.current) setFileRows(rows);
    } catch(e) {if(token===sequence.current) setError(friendly(e));}
    finally {if(token===sequence.current) setReading(false);}
  };
  const model = () => {
    const content=`\uFEFFnome;turno;ano\r\n8º ano A;Manhã;${Number(dateKey().slice(0, 4))}\r\n9º ano B;Tarde;${Number(dateKey().slice(0, 4))}\r\n`;
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='modelo-turmas.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const importRows = async () => {
    setBusy(true);change();
    try {
      const response=await onImport(ready.map(({name,shift,year})=>({name,shift,year})));
      setResult(`${response.imported} turma(s) importada(s). ${duplicates.length+response.skipped} repetida(s) ignorada(s).`);
      setText('');setFileRows([]);setFilename('');if(fileInput.current) fileInput.current.value='';
    } catch(e) {setError(friendly(e));}
    finally {setBusy(false);}
  };
  return <section aria-labelledby="import-classes-title" aria-busy={locked}>
    <div className="section-heading"><span className="section-icon"><Upload size={22}/></span><div><h2 id="import-classes-title">Importar turmas</h2><p>Cadastre várias turmas de uma vez e revise antes de confirmar.</p></div></div>
    <div className="import-modes" role="group" aria-label="Forma de importação">
      {(['paste','csv'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} disabled={locked} onClick={()=>{setMode(m);change();}}>{m==='paste'?'Colar lista':'Arquivo CSV'}</button>)}
    </div>
    {mode==='paste'?<div className="import-fields">
      <div className="grid"><label>Turno do lote<select disabled={locked} value={shift} onChange={e=>{setShift(e.target.value);change();}}>{SHIFTS.map(v=><option key={v}>{v}</option>)}</select></label><label>Ano letivo do lote<input type="number" min={2000} max={2100} disabled={locked} value={year} onChange={e=>{setYear(e.target.value);change();}}/></label></div>
      <label>Nome das turmas<textarea rows={6} disabled={locked} value={text} onChange={e=>{setText(e.target.value);change();}} placeholder={'8º ano A\n8º ano B\n9º ano A'} aria-describedby="class-list-help"/></label>
      <p id="class-list-help" className="form-help">Uma turma por linha, até {MAX_CLASSES} por lote. O turno e o ano acima serão aplicados a todas.</p>
    </div>:<div className="import-fields"><button type="button" className="quiet" disabled={locked} onClick={model}><Download size={17}/>Baixar modelo CSV</button><label>Arquivo de turmas<input ref={fileInput} disabled={locked} type="file" accept=".csv,text/csv,text/tab-separated-values" onChange={load} aria-describedby="class-csv-help"/></label><p id="class-csv-help" className="form-help">Colunas: nome, turno e ano. Até {MAX_CLASSES} turmas e 256 KB. Aceita vírgula, ponto e vírgula ou tabulação.</p></div>}
    {reading && <p role="status">Lendo arquivo…</p>}
    {(error || parsed.error) && <p role="alert" className="import-error">{error || parsed.error}</p>}
    {result && <p role="status"><CheckCircle2 size={18}/> {result}</p>}
    {!!preview.length && <><p className="form-help">{mode==='csv' && filename && `${filename} · `}{ready.length} nova(s) · {duplicates.length} repetida(s) · {invalid.length} inválida(s)</p><div className="scroll import-preview"><table><thead><tr>{['Linha','Turma','Turno','Ano','Situação'].map(v=><th scope="col" key={v}>{v}</th>)}</tr></thead><tbody>{preview.map(row=><tr key={row.line}><td>{row.line}</td><td>{row.name || '—'}</td><td>{row.shift || '—'}</td><td>{Number.isFinite(row.year)?row.year:'—'}</td><td><span className={`import-status ${row.status}`}>{row.status==='ready'?'Pronta':row.status==='duplicate'?'Repetida':row.error}</span></td></tr>)}</tbody></table></div></>}
    <p className="form-help">Turmas com o mesmo nome, turno e ano serão ignoradas, inclusive as arquivadas ou excluídas. {invalid.length>0?'Corrija as linhas inválidas antes de importar.':''}</p>
    <button type="button" disabled={locked || !!error || !!parsed.error || !!invalid.length || !ready.length} onClick={()=>void importRows()}><Upload size={18}/>{busy?'Importando…':`Importar${ready.length?` ${ready.length} turma(s)`: ' turmas'}`}</button>
  </section>;
}
