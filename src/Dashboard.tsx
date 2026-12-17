import { ArrowRight, Clock3, GraduationCap, LogOut, Users, ClipboardList } from 'lucide-react';
import { dateKey, formatDateTime } from './date-time.mjs';
import type { Data } from './types';

type Props = {
  data: Data;
  studentCount: number | null;
  participantCount: number;
  pendingInvites: number;
  isOwner: boolean;
  navigate: (page: string) => void;
};
export default function Dashboard({ data, studentCount, participantCount, pendingInvites, isOwner, navigate }: Props) {
  const today = dateKey();
  const classes = data.classes.filter(c => !c.archived && !c.deleted);
  const arrivals = data.arrivals.filter(a => a.date === today);
  const departures = data.departures.filter(d => d.date === today);
  const movements = [
    ...arrivals.map(a => ({ ...a, kind: 'Chegada', time: a.enteredAt })),
    ...departures.map(d => ({ ...d, kind: 'Saída', time: d.departedAt })),
  ].sort((a, b) => b.time - a.time);
  const affectedStudents = new Set(movements.map(m => m.studentId)).size;
  const shortcuts = [
    { page: 'Chegadas', label: 'Registrar chegada', icon: Clock3 },
    { page: 'Saídas', label: 'Registrar saída', icon: LogOut },
    { page: 'Turmas', label: 'Gerenciar turmas e alunos', icon: GraduationCap },
    { page: 'Relatórios', label: 'Consultar relatórios', icon: ClipboardList },
  ];
  return <>
    <div className="stats dashboard-stats">{[
      { label: 'Chegadas hoje', value: arrivals.length, icon: Clock3, detail: 'Registros de chegada no dia', highlight: true },
      { label: 'Saídas hoje', value: departures.length, icon: LogOut, detail: 'Registros de saída no dia' },
      { label: 'Turmas ativas', value: classes.length, icon: GraduationCap, detail: 'Turmas disponíveis para registros' },
      { label: 'Alunos cadastrados', value: studentCount ?? "…", icon: Users, detail: 'Alunos com cadastro ativo' },
    ].map(({ label, value, icon: Icon, detail, highlight }) => <article className={`stat ${highlight ? 'green' : ''}`} key={label}><div className="stat-label">{label}<span className="stat-icon"><Icon size={18} /></span></div><div className="stat-value">{value}</div><p>{detail}</p></article>)}</div>
    <section className="dashboard-shortcuts"><h2>Acesso rápido</h2><div className="dashboard-shortcut-grid">{shortcuts.map(({ page, label, icon: Icon }) => <button className="quiet" key={page} onClick={() => navigate(page)}><Icon size={18} /><span>{label}</span><ArrowRight size={16} /></button>)}</div></section>
    {isOwner && <section className="dashboard-team"><div><h2>Equipe da escola</h2><p>{participantCount} participante(s) ativo(s) · {pendingInvites} convite(s) pendente(s)</p></div><button className="quiet" onClick={() => navigate('Participantes')}>Gerenciar participantes<ArrowRight size={16} /></button></section>}
    <section className="results dashboard-recent"><div className="section-heading"><div><h2>Movimentações de hoje</h2><p>{movements.length} registro(s) · {affectedStudents} aluno(s) com movimentação · Horário de Brasília (UTC−3)</p></div><button className="quiet" onClick={() => navigate('Relatórios')}>Ver histórico<ArrowRight size={16} /></button></div>
      {movements.length ? <div className="scroll" tabIndex={0} role="region" aria-label="Movimentações de hoje"><table className="movement-table"><thead><tr>{['Data e hora', 'Aluno', 'Turma', 'Tipo', 'Motivo'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{movements.slice(0, 6).map(m => <tr key={`${m.kind}-${m.id}`}><td>{formatDateTime(m.time)}</td><td>{m.studentName}</td><td>{m.className}</td><td>{m.kind}</td><td>{m.reason || '—'}</td></tr>)}</tbody></table></div> : <div className="empty-state"><Clock3 size={32} /><h3>Nenhuma movimentação hoje</h3><p>Use os atalhos acima para registrar a primeira chegada ou saída do dia.</p></div>}
    </section>
  </>;
}
