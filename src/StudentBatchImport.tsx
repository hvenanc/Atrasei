import { useState } from 'react';
import { Upload } from 'lucide-react';
import ImportStudents from './ImportStudents';
import { friendly } from './useSchool';
import type { Classroom, Student } from './types';

export default function StudentBatchImport({classes, students, onImport}: {
  classes: Classroom[];
  students: Student[];
  onImport:(classId:string,names:string[])=>Promise<{imported:number;skipped:number}>;
}) {
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const selected = classes.find(c=>c.id===classId);
  return <section aria-labelledby="student-import-title" aria-busy={busy}>
    <div className="section-heading"><span className="section-icon"><Upload size={22}/></span><div><h2 id="student-import-title">Importar alunos em lote</h2><p>Escolha a turma, cole os nomes e revise antes de confirmar.</p></div></div>
    <label>Turma de destino<select value={selected?classId:''} disabled={busy || !classes.length} onChange={e=>{setClassId(e.target.value);setMessage('');setError('');}}><option value="">Selecione a turma</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name} · {c.shift} · {c.year}</option>)}</select></label>
    {!classes.length && <p className="form-help">Cadastre uma turma antes de importar os alunos.</p>}
    {error && <p role="alert" className="import-error">{error}</p>}
    {message && <p role="status">{message}</p>}
    {selected && <ImportStudents key={`${classId}-${version}`} className={`${selected.name} · ${selected.shift} · ${selected.year}`} existingNames={students.filter(s=>s.classId===classId).map(s=>s.name)} busy={busy} close={()=>{setClassId('');setError('');setMessage('');}} onImport={async names=>{
      setBusy(true);setError('');setMessage('');
      try {
        const result=await onImport(classId,names);
        setMessage(`${result.imported} aluno(s) importado(s) na turma ${selected.name}. ${result.skipped} repetido(s) ignorado(s) no envio.`);
        setVersion(v=>v+1);
      } catch(e) {setError(friendly(e));}
      finally {setBusy(false);}
    }}/>}
  </section>;
}
