import { dateKey } from "./date-time.mjs";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { GraduationCap, Plus, Upload, X } from 'lucide-react';
import ImportStudents from './ImportStudents';
import ImportClasses from './ImportClasses';
import { friendly } from './useSchool';
import type { Classroom, Student } from './types';

type Mode = 'class' | 'student' | 'students' | 'classes' | 'editStudent' | 'deactivateStudent';

const dialogTitles: Record<Mode, string> = {
  class: 'Nova turma',
  student: 'Novo aluno',
  students: 'Importar alunos',
  classes: 'Importar turmas',
  editStudent: 'Editar nome',
  deactivateStudent: 'Inativar aluno',
};
export default function ClassManagement({ classes, students, action, counts, selectedId, select }: {
  counts: Record<string, number>;
  selectedId: string;
  select: (id: string) => void;
  classes: Classroom[];
  students: Student[];
  action: (name: string, payload: Record<string, unknown>) => Promise<unknown>;
}) {
  const active = classes.filter(c => !c.archived && !c.deleted);
  const selected = active.find(c => c.id === selectedId);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<Mode | null>(null);
  const [student, setStudent] = useState<Student | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (mode) dialog.current?.showModal(); }, [mode]);
  const close = () => { if (!busy) { dialog.current?.close(); setMode(null); setError(''); } };
  const open = (next: Mode, target: Student | null = null) => {
    setError('');
    setNotice('');
    setStudent(target);
    setMode(next);
  };
  async function save(name: string, payload: Record<string, unknown>, message: string) {
    setBusy(true); setError('');
    try {
      await action(name, payload);
      setNotice(message); dialog.current?.close(); setMode(null);
    } catch (e) { setError(friendly(e)); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (mode === 'editStudent' && student) {
      const name = String(fields.name ?? '').trim();
      if (!name) {
        setError('Informe o nome do aluno.');
        return;
      }
      void save('saveStudent', { id: student.id, name }, 'Nome atualizado.');
      return;
    }
    if (mode === 'deactivateStudent' && student) {
      void save('archiveStudent', { id: student.id, active: false }, 'Aluno inativado.');
      return;
    }
    void save(mode === 'class' ? 'saveClass' : 'saveStudent', fields, mode === 'class' ? 'Turma cadastrada.' : 'Aluno cadastrado.');
  }
  const roster = students.filter(s => s.classId === selected?.id);
  const activeCount = roster.filter(s => s.active).length;
  const visible = roster.filter(s => s.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'))).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
  return <div className="class-management">
    <div className="class-management-toolbar"><p>Selecione uma turma para gerenciar seus alunos.</p><div className="actions"><button className="quiet" onClick={() => open('classes')}><Upload size={16}/> Importar turmas</button><button onClick={() => open('class')}><Plus size={18}/> Nova turma</button></div></div>
    {notice && <p role="status">{notice}</p>}
    <div className="class-grid">{active.map(c => <button key={c.id} className={`class-card quiet ${selected?.id === c.id ? 'selected' : ''}`} aria-pressed={selected?.id === c.id} onClick={() => { select(c.id); setSearch(''); }}><GraduationCap size={24}/><strong>{c.name}</strong><span>{c.shift} · {c.year}</span><span>{counts[c.id] ?? "…"} alunos</span></button>)}</div>
    {!active.length && <section className="empty-state"><GraduationCap size={38}/><h2>Sua primeira turma começa aqui</h2><p>Cadastre uma turma e adicione os alunos.</p></section>}
    {selected && <section className="class-students"><div className="section-heading"><div><h2>{selected.name}</h2><p>{selected.shift} · {selected.year} · {activeCount} {activeCount === 1 ? 'aluno ativo' : 'alunos ativos'}</p></div><div className="actions"><input type="search" aria-label="Buscar aluno" placeholder="Buscar aluno…" value={search} onChange={e => setSearch(e.target.value)}/><button className="quiet" onClick={() => open('students')}><Upload size={16}/> Importar alunos</button><button onClick={() => open('student')}><Plus size={16}/> Aluno</button></div></div>{visible.length ? <div className="scroll"><table aria-label="Alunos da turma"><thead><tr><th>Aluno</th><th>Situação</th><th>Ações</th></tr></thead>
      <tbody>{visible.map(s => <tr key={s.id}>
        <td>{s.name}</td>
        <td>{s.active ? 'Ativo' : 'Inativo'}</td>
        <td><div className="student-actions">
          <button className="quiet" type="button" aria-label={`Editar nome de ${s.name}`} onClick={() => open('editStudent', s)}>Editar nome</button>
          {s.active && <button className="quiet" type="button" aria-label={`Inativar ${s.name}`} onClick={() => open('deactivateStudent', s)}>Inativar</button>}
        </div></td>
      </tr>)}</tbody></table></div> : <div className="empty-state"><h3>{roster.length ? 'Nenhum aluno encontrado' : 'Esta turma ainda não tem alunos'}</h3><p>{roster.length ? 'Experimente buscar por outro nome.' : 'Use o botão “Aluno” ou importe uma lista para começar.'}</p></div>}</section>}
    {mode && <dialog ref={dialog} className="registration-dialog" aria-labelledby="registration-title" onCancel={e => { e.preventDefault(); close(); }}><div className="section-heading"><h2 id="registration-title">{dialogTitles[mode]}</h2><button className="icon-button" type="button" disabled={busy} aria-label="Fechar janela" onClick={close}><X size={20}/></button></div>{error && <p role="alert" className="import-error">{error}</p>}
      {(mode === 'class' || mode === 'student') && <form onSubmit={submit}><fieldset disabled={busy} className="registration-fields"><label>{mode === 'class' ? 'Nome da turma' : 'Nome completo'}<input autoFocus required name="name" maxLength={100} placeholder={mode === 'class' ? 'Ex.: 8º ano A' : 'Nome completo do aluno'}/></label>{mode === 'class' ? <div className="grid"><label>Turno<select name="shift">{['Manhã','Tarde','Noite','Integral'].map(v => <option key={v}>{v}</option>)}</select></label><label>Ano letivo<input name="year" type="number" required min={2000} max={2100} defaultValue={Number(dateKey().slice(0, 4))}/></label></div> : <label>Turma<select name="classId" required defaultValue={selected?.id}>{active.map(c => <option key={c.id} value={c.id}>{c.name} · {c.shift} · {c.year}</option>)}</select></label>}</fieldset><div className="form-actions"><button type="button" className="quiet" disabled={busy} onClick={close}>Cancelar</button><button disabled={busy}>{busy ? 'Salvando…' : mode === 'class' ? 'Salvar turma' : 'Salvar aluno'}</button></div></form>}
      {student && (mode === 'editStudent' || mode === 'deactivateStudent') && <form onSubmit={submit}>
        {mode === 'editStudent'
          ? <fieldset disabled={busy} className="registration-fields">
              <label>Nome completo<input autoFocus required name="name" maxLength={100} defaultValue={student.name}/></label>
            </fieldset>
          : <p><strong>{student.name}</strong> ficará indisponível para novos registros. O histórico será preservado.</p>}
        <div className="form-actions">
          <button type="button" className="quiet" disabled={busy} onClick={close} autoFocus={mode === 'deactivateStudent'}>Cancelar</button>
          <button disabled={busy}>{mode === 'editStudent'
            ? (busy ? 'Salvando…' : 'Salvar nome')
            : (busy ? 'Inativando…' : 'Inativar aluno')}</button>
        </div>
      </form>}
      {mode === 'students' && selected && <ImportStudents className={selected.name} existingNames={students.filter(s => s.classId === selected.id).map(s => s.name)} busy={busy} close={close} onImport={async names => { setBusy(true); setError(''); try { const result = await action('importStudents', {classId:selected.id,names}) as {imported:number;skipped:number}; setNotice(`${result.imported} alunos importados.${result.skipped ? ` ${result.skipped} repetidos ignorados.` : ''}`); dialog.current?.close(); setMode(null); } catch(e) {setError(friendly(e));} finally {setBusy(false);} }}/>}
      {mode === 'classes' && <ImportClasses existing={classes} onImport={async rows => { setBusy(true); try { const result = await action('importClasses', {classes:rows}) as {imported:number;skipped:number}; setNotice(`${result.imported} turmas importadas. ${result.skipped} repetidas ignoradas.`); dialog.current?.close(); setMode(null); return result; } finally {setBusy(false);} }}/>}
    </dialog>}
  </div>;
}
