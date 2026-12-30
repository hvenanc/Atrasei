import AttendanceReport from "./AttendanceReport";
import { userError } from "./errors.mjs";
import { maskDateInput, dateKey, formatDate, formatDateTime, parseDate, parseDateTime } from "./date-time.mjs";
import { FormEvent, ChangeEvent, useState, useEffect } from "react";
import { LayoutDashboard, Clock3, GraduationCap, ClipboardList, Printer, LogOut, Download, Users, ArrowRight, Search, CheckCircle2, School, ShieldCheck, CalendarDays, CircleAlert, LoaderCircle, Menu, X } from "lucide-react";
import { useSchool, friendly } from "./useSchool";
import Attendance from "./Attendance";
import Dashboard from "./Dashboard";
import Participants from "./Participants";
import ClassManagement from "./ClassManagement";
import { printReceipt, type ReceiptRecord } from "./receipt.mjs";
import ThemeToggle from "./ThemeToggle";
import type { Arrival } from "./types";

const localTime = () => formatDateTime();
const stamp = (a: Arrival) => formatDateTime(a.enteredAt);
function maskTime(event: ChangeEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const position = input.selectionStart ?? input.value.length;
  const count = input.value.slice(0, position).replace(/\D/g, "").length;
  input.value = maskDateInput(input.value, true);
  let caret = 0, seen = 0;
  while (caret < input.value.length && seen < count) {
    if (/\d/.test(input.value[caret])) seen++;
    caret++;
  }
  input.setSelectionRange(caret, caret);
}
type Fields = Record<string, string>;
export default function App() {
  const [page, navigate] = useState("Dashboard");
  const [mobile, setMobile] = useState(false);
  const [register, setRegister] = useState(false);
  const [recover, setRecover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState("");
  const [actionError, setActionError] = useState("");
  const [classId, choose] = useState("");
  const [from, start] = useState("");
  const [to, end] = useState("");
  const [managedClass, selectManagedClass] = useState("");
  const [attendanceClass, setAttendanceClass] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(dateKey());
  const report = page === "Relatórios";
  const [movement, setMovement] = useState("all");
  const attendanceReport = report && movement === "attendance";
  const s = useSchool(report ? parseDate(from) : dateKey(), report ? parseDate(to) : dateKey(), page, page === "Turmas" ? managedClass : page === "Frequência" ? attendanceClass : classId, attendanceDate, attendanceReport);
  const [group, filter] = useState("");
  const [search, find] = useState("");
  const [paper, setPaper] = useState("58");
  useEffect(() => {
    const report = () => setActionError(friendly(null));
    window.addEventListener("app-error", report);
    return () => window.removeEventListener("app-error", report);
  }, []);
  const [order, sort] = useState("recentes");
  function clearFeedback() {
    notify("");
    setActionError("");
    s.clearError();
  }
  async function run(job: () => Promise<unknown>, message = "") {
    setBusy(true); clearFeedback();
    try { await job(); notify(message); } catch (e) { setActionError(friendly(e)); } finally { setBusy(false); }
  }
  function submit(job: (f: Fields) => Promise<unknown>, message = "", reset = false) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = Object.fromEntries(new FormData(form)) as Fields;
      void run(async () => { await job(fields); if (reset) { form.reset(); const time = form.elements.namedItem("time"); if (time instanceof HTMLInputElement) time.value = localTime(); } }, message);
    };
  }
  const classes = s.data.classes.filter(c => !c.archived && !c.deleted);
  const students = s.data.students.filter(a => a.active && a.classId === classId);
  const movements: ReceiptRecord[] = [
    ...s.data.arrivals.map(a => ({ ...a, kind: "arrival" as const })),
    ...s.data.departures.map(a => ({ ...a, enteredAt: a.departedAt, kind: "departure" as const })),
  ];
  function receipt(a: ReceiptRecord) { return printReceipt(a, s.schoolName, a.recordedBy === s.profile!.id ? s.profile!.name : s.teachers.find(t => t.id === a.recordedBy)?.name || a.recordedBy, paper); }
  async function recordMovement(f: Fields) {
    const departure = page === "Saídas";
    const time = parseDateTime(f.time);
    if (!Number.isFinite(time)) throw userError("Informe uma data e hora válidas no formato DD/MM/AAAA HH:mm.");
    await s.action(departure ? "recordDeparture" : "recordArrival", { studentId: f.student, [departure ? "departedAt" : "enteredAt"]: time, date: dateKey(time), reason: f.reason });
  }
  const periodError = from && !parseDate(from) || to && !parseDate(to) ? "Informe as datas no formato DD/MM/AAAA." : from && to && parseDate(from) > parseDate(to) ? "A data inicial deve ser anterior ou igual à data final." : "";
  const records = movements.filter(a => (page === "Chegadas" ? a.kind === "arrival" : page === "Saídas" ? a.kind === "departure" : movement === "all" || a.kind === movement)).filter(a => page === "Chegadas" || page === "Saídas" ? a.date === dateKey() :
    (!periodError) && (!from || (!!parseDate(from) && a.date >= parseDate(from))) && (!to || (!!parseDate(to) && a.date <= parseDate(to))) && (!group || group === a.classId) && a.studentName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => page === "Relatórios" && order === "antigos" ? a.enteredAt - b.enteredAt : b.enteredAt - a.enteredAt);
  const schoolSelector = !s.demo && s.profile && (
    <label className="school-selector">
      Escola ativa
      <select value={s.profile.schoolId} disabled={busy || s.schools.length < 2}
        onChange={event => s.switchSchool(event.target.value)}>
        {s.schools.map(school => <option key={school.schoolId} value={school.schoolId}>
          {school.schoolName || (school.schoolId === s.profile?.schoolId ? s.schoolName : school.schoolId)}
        </option>)}
      </select>
    </label>
  );
  const verifyNewAccount = !!s.signedInEmail && !s.demo && !s.verified && !s.profile && s.needsSchool;
  const invitationPanel = !s.demo && s.signedInEmail && <section className="invitations" aria-label="Convites recebidos">{!verifyNewAccount && <h2>Convites recebidos</h2>}<p>{s.signedInEmail}</p>
    {!s.verified ? <><p>{verifyNewAccount ? "Abra o link enviado para este endereço e volte para continuar. Confira também a pasta de spam." : "Confirme seu e-mail para visualizar os convites desta conta."}</p><div className="actions"><button disabled={busy} onClick={() => void run(s.sendVerification, "Link de verificação enviado.")}>{verifyNewAccount ? "Reenviar link de verificação" : "Enviar link de verificação"}</button><button className="quiet" disabled={busy} onClick={() => void run(s.checkVerification)}>Já verifiquei meu e-mail</button></div></> :
      s.inboxError ? <p role="alert" className="import-error">{s.inboxError}</p> : !s.incomingInvites.length && <p>Nenhum convite pendente para este e-mail.</p>}
    {s.incomingInvites.map(invite => <article key={invite.id}><h3>{invite.schoolName}</h3><p>Você foi convidado para gerenciar turmas e registrar chegadas e saídas.</p>{s.schools.some(p => p.schoolId === invite.schoolId) && <p>Você já tem acesso a esta escola.</p>}<div className="actions"><button disabled={busy || s.schools.some(p => p.schoolId === invite.schoolId)} onClick={() => void run(() => s.participantAction("acceptInvite", { id: invite.id }), s.schools.length ? "Convite aceito. Use Escola ativa para alternar entre suas escolas." : "Convite aceito.")}>Aceitar convite</button><button className="quiet" disabled={busy} onClick={() => void run(() => s.participantAction("declineInvite", { id: invite.id }), "Convite recusado.")}>Recusar</button></div></article>)}</section>;
  const errorMessage = actionError || s.error;
  const feedback = <>
    <div id="action-error" className="action-error" role="alert">
      {errorMessage && <><CircleAlert size={18} aria-hidden="true" /><span>{errorMessage}</span></>}
    </div>
    <div className="action-notice" role="status">{notice}</div>
  </>;
  const leave = () => run(async () => { await s.logout(); setRegister(false); setRecover(false); setAttendanceClass(""); setAttendanceDate(dateKey()); selectManagedClass(""); choose(""); filter(""); find(""); start(""); end(""); navigate("Dashboard"); });
  const classOptions = classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.shift} · {c.year}</option>);
  const brand = <div className="brand"><span className="brand-mark"><Clock3 size={25} /></span><span>Atrasei<span className="brand-period">.</span><small>Coordenação escolar</small></span></div>;
  if (s.loading) return <main className="app-state loading">
    <span className="loading-mark" aria-hidden="true"><Clock3 size={30} /></span>
    <p className="loading-copy" role="status">Preparando sua escola…</p>
  </main>;
  const schoolForm = s.needsSchool && !s.incomingInvites.length;
  const accessMessage = s.pendingAccess || s.profile || s.needsSchool;
  if (!s.profile || s.profile.role !== "admin") return <div className="login-page"><div className="login-theme"><ThemeToggle /></div><aside className="login-story">{brand}<div className="login-story-content"><p className="login-story-title">A rotina escolar, em dia.</p><p>Registre chegadas e saídas, organize as turmas e consulte o histórico da escola.</p></div></aside><section className="login-form-side"><div className="login-form"><h1>{verifyNewAccount ? "Verifique seu e-mail" : s.incomingInvites.length ? "Convites para sua conta" : s.needsSchool ? "Cadastrar escola" : s.pendingAccess || s.profile ? "Acesso da coordenação" : recover ? "Recuperar senha" : register ? "Criar conta" : "Entrar"}</h1>

    {schoolSelector}{invitationPanel}
    {verifyNewAccount ? null : schoolForm ? <form onSubmit={submit(f => s.createSchool(f.school, f.name))}><label>Seu nome<input name="name" defaultValue={s.suggestedName} required maxLength={100} /></label><label>Nome da escola<input name="school" required maxLength={100} /></label>{feedback}<button disabled={busy}>Cadastrar escola</button></form> :
      accessMessage ? <p>{s.incomingInvites.length ? "Aceite um convite acima para acessar a escola." : "Solicite à escola um perfil ativo de coordenação."}</p> :
        <form key={`${register}-${recover}`} aria-label={recover ? "Recuperar senha" : register ? "Criar conta" : "Entrar"} aria-describedby={errorMessage ? "action-error" : undefined} onSubmit={submit(async f => {
          if (recover) { await s.reset(f.email); return; }
          if (register && f.password !== f.confirmPassword) throw userError("As senhas não coincidem.");
          await (register ? s.register(f.name, f.email, f.password) : s.login(f.email, f.password));
        }, recover ? "Se houver uma conta para este e-mail, você receberá as instruções para redefinir a senha." : "")}>
          {register && <label>Nome completo<input name="name" autoComplete="name" required maxLength={100} /></label>}
          <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>{!recover && <label>Senha<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} aria-describedby={register ? "password-help" : undefined} required /></label>}
          {register && <><small id="password-help">Use no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.</small><label>Confirmar senha<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></label></>}
          {feedback}
          <button disabled={busy}>{busy ? "Aguarde…" : recover ? "Enviar instruções" : register ? "Criar conta" : "Entrar"}{busy ? <LoaderCircle size={18} className="spin" aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}</button><button className="quiet" disabled={busy} type="button" onClick={() => { setRecover(false); setRegister(recover ? false : !register); clearFeedback(); }}>{register || recover ? "Voltar para entrar" : "Criar uma conta"}</button>{!register && !recover && <button className="quiet" disabled={busy} type="button" onClick={() => { setRecover(true); clearFeedback(); }}>Esqueci minha senha</button>}</form>}
    {(verifyNewAccount || (!schoolForm && accessMessage)) && feedback}
    {(s.needsSchool || s.pendingAccess || s.profile) && <button onClick={leave}>Sair</button>}<p className="developer-credit">Desenvolvido por Henrique Venâncio</p></div></section></div>;
  function exportText() {
    if (periodError) return;
    const body = ["Relatório de chegadas e saídas · " + s.schoolName, "Gerado em: " + formatDateTime() + " (horário de Brasília, UTC−3)", "Período: " + (from || "Início") + " até " + (to || "Sem limite final"), ...records.map(a => [a.kind === "departure" ? "Saída" : "Chegada", stamp(a), a.studentName, a.className, a.reason].filter(Boolean).join(" | "))].join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "movimentacoes.txt"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const reportUnavailable = !!periodError || s.moreMovements || s.movementsLoading;
  async function exportExcel() {
    if (reportUnavailable || busy || !s.profile) return;
    const { name } = s.profile;
    const generatedAt = Date.now();
    try {
      const { movementWorkbook, movementFilename } = await import("./movement-xlsx.mjs");
      const workbook = await movementWorkbook({
        records: records.map(({ id, kind, enteredAt, studentName, className, reason, recordedAt }) => ({
          id, kind, enteredAt, studentName, className, reason, recordedAt,
        })),
        schoolName: s.schoolName,
        author: name,
        generatedAt,
        demo: s.demo,
        filters: {
          from,
          to,
          className: s.data.classes.find(c => c.id === group)?.name || (group ? "Turma indisponível" : ""),
          search: search.trim(),
          kind: movement,
          order,
        },
      });
      const url = URL.createObjectURL(new Blob([workbook], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }));
      const link = document.createElement("a");
      link.href = url;
      link.download = movementFilename(generatedAt);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      throw userError("Não foi possível gerar o relatório Excel. Tente novamente.");
    }
  }
  return <><a className="skip-link" href="#conteudo">Pular para o conteúdo</a><div className="app-shell">
    <aside className={`sidebar ${mobile ? "open" : ""}`}>
      {brand}<button className="icon-button mobile-close" aria-label="Fechar menu" onClick={() => setMobile(false)}><X size={20} /></button>
      <div className="school-badge"><span className="school-icon"><School size={19} /></span><div><strong>{s.schoolName}</strong><small>Gestão escolar</small></div><ShieldCheck size={15} /></div>
      <nav aria-label="Menu principal">{[["Dashboard", LayoutDashboard], ["Chegadas", Clock3], ["Saídas", LogOut], ["Frequência", CalendarDays], ["Turmas", GraduationCap], ["Relatórios", ClipboardList], ...(s.ownerId === s.profile.id ? [["Participantes", Users]] : [])].map(([title, Icon]) => {
        const name = String(title); const Symbol = Icon as typeof Clock3;
        return <button key={name} className={page === name ? "active" : ""} aria-current={page === name ? "page" : undefined} onClick={() => { navigate(name); clearFeedback(); setMobile(false); }}><Symbol size={20} />{name}</button>;
      })}</nav>
      <div className="sidebar-bottom"><ThemeToggle /><div className="profile"><span className="avatar small">{s.profile.name.split(" ").filter(Boolean).map(n => n[0]).slice(0, 2).join("")}</span><div><strong title={s.profile.name}>{s.profile.name}</strong><small>Coordenação</small></div><button className="icon-button" disabled={busy} aria-label="Sair da conta" title="Sair da conta" onClick={leave}><LogOut size={18} /></button></div></div>
    </aside>
    {mobile && <button className="mobile-shade" aria-label="Fechar menu" onClick={() => setMobile(false)} />}
    <div className="main-shell"><header className="topbar"><div className="breadcrumbs"><button className="icon-button mobile-menu" aria-label="Abrir menu" aria-expanded={mobile} onClick={() => setMobile(true)}><Menu size={20} /></button><strong>{page}</strong></div><div className="topbar-right"><span className="live-label"><span className="live-dot" />{s.demo ? "Modo demonstração" : "Atualização em tempo real"}</span><span className="topbar-divider" /><CalendarDays size={16} /><span className="date-label">{formatDate(Date.now())}</span></div></header>
      <main id="conteudo"><div className="page-heading"><div className="heading-row"><div><h1>{page === "Turmas" ? "Turmas e alunos" : page === "Dashboard" ? "Visão geral" : page}</h1><p>{page === "Dashboard" ? "Acompanhe o resumo da escola e as movimentações de hoje." : page === "Chegadas" ? "Registre os atrasos e acompanhe as chegadas de hoje." : page === "Saídas" ? "Registre a saída do estudante fora do horário regular de aula." : page === "Frequência" ? "Registre a presença dos alunos em cada aula." : page === "Turmas" ? "Organize as turmas e os alunos da sua escola." : page === "Participantes" ? "Convide e gerencie a equipe da sua escola." : "Encontre os registros e acompanhe o histórico de chegadas e saídas."}</p></div>{schoolSelector}</div></div>{feedback}{(page === "Dashboard" || page === "Participantes" || s.incomingInvites.length > 0) && invitationPanel}
        {page === "Frequência" && <Attendance key={s.profile.schoolId} school={s} data={s.data} attendanceClassId={attendanceClass} setAttendanceClassId={setAttendanceClass} attendanceDate={attendanceDate} setAttendanceDate={setAttendanceDate} />}
        {page === "Dashboard" && s.highActivity && <p role="status">Atividade elevada de registro. Pelo menos um operador atingiu 100 criações em um minuto na última janela registrada.</p>}
        {page === "Dashboard" && s.moreMovements && <p role="status">Os totais exibidos são parciais. <button onClick={s.loadMoreMovements}>Carregar mais registros de hoje</button></p>}
        {page === "Dashboard" && <Dashboard studentCount={s.studentCount} data={s.data} participantCount={s.teachers.filter(p => p.active).length} pendingInvites={s.invites.filter(i => i.status === "pending" && i.expiresAt > Date.now()).length} isOwner={s.ownerId === s.profile.id} navigate={name => { navigate(name); clearFeedback(); }} />}

        {(page === "Chegadas" || page === "Saídas") && <section className="arrival-form" key={page}><div className="section-heading"><span className="section-icon"><Clock3 size={22} /></span><div><h2>{page === "Saídas" ? "Registrar saída" : "Registrar chegada"}</h2><p>Selecione a turma e o aluno para começar.</p></div></div><form className="grid" onSubmit={submit(recordMovement, "Registro salvo.", true)}>
          <label>Turma<select required value={classId} onChange={e => choose(e.target.value)}><option value="">Selecione a turma</option>{classOptions}</select></label>
          <label>Aluno<select disabled={!classId || !students.length} key={classId} required name="student" defaultValue=""><option value="">{!classId ? "Primeiro, selecione a turma" : students.length ? "Selecione o aluno" : "Esta turma ainda não tem alunos"}</option>{students.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label>Data e hora da {page === "Saídas" ? "saída" : "chegada"}<input type="text" name="time" onChange={maskTime} required defaultValue={localTime()} placeholder="DD/MM/AAAA HH:mm" aria-label="Data e hora (DD/MM/AAAA HH:mm)" maxLength={16} /></label>
          <label>{page === "Saídas" ? "Motivo da saída" : "Motivo do Atraso (opcional)"}<input required={page === "Saídas"} name="reason" placeholder={page === "Saídas" ? "Ex.: Consulta médica" : "Ex.: Trânsito intenso"} maxLength={100} /></label>
          <div className="movement-submit"><button className="primary" disabled={busy || !students.length}>{busy ? "Registrando…" : page === "Saídas" ? "Registrar saída" : "Registrar chegada"}<ArrowRight size={18} /></button></div></form>
          {!students.length && <p>{classes.length ? "Selecione uma turma com alunos cadastrados." : "Cadastre a primeira turma e seus alunos em Turmas."}</p>}{!classes.length && <button className="quiet" onClick={() => navigate("Turmas")}>Cadastrar primeira turma<ArrowRight size={16} /></button>}</section>}
        {page === "Participantes" && s.ownerId === s.profile.id && <Participants members={s.teachers} invites={s.invites} ownerId={s.ownerId} action={s.participantAction} />}
        {page === "Turmas" && <ClassManagement counts={s.classCounts} selectedId={managedClass} select={selectManagedClass} classes={s.data.classes} students={s.data.students} action={async (name, payload) => { s.clearError(); return s.action(name, payload); }} />}
        {page === "Relatórios" && <section className="filters"><div className="section-heading"><Search size={22} /><h2>Filtrar registros</h2><button className="quiet" onClick={() => { start(""); end(""); filter(""); find(""); sort("recentes"); }}>Limpar filtros</button></div><div className="grid"><label>De<input type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={from} aria-invalid={!!from && !parseDate(from)} onChange={e => start(maskDateInput(e.target.value))} /></label><label>Até<input type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={to} aria-invalid={!!to && !parseDate(to)} onChange={e => end(maskDateInput(e.target.value))} /></label><label>Turma<select value={group} onChange={e => filter(e.target.value)}><option value="">Todas as turmas</option>{s.data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Nome do aluno<input placeholder="Buscar pelo nome…" type="search" value={search} onChange={e => find(e.target.value)} /></label><label>Tipo de registro<select value={movement} onChange={e => setMovement(e.target.value)}><option value="all">Chegadas e saídas</option><option value="arrival">Chegadas</option><option value="departure">Saídas</option><option value="attendance">Frequência</option></select></label>{!attendanceReport && <label>Ordenação<select value={order} onChange={e => sort(e.target.value)}><option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option></select></label>}</div>{periodError && <p role="alert" className="import-error">{periodError}</p>}</section>}
        {attendanceReport && <AttendanceReport data={s.data} school={s.schoolName} from={parseDate(from)} to={parseDate(to)} group={group} search={search} invalid={!!periodError} loading={s.movementsLoading} more={s.moreMovements} load={s.loadMoreMovements} busy={busy} run={run} />}
        {!attendanceReport && ["Chegadas", "Saídas", "Relatórios"].includes(page) && <section className="results"><h2>{page === "Chegadas" ? "Chegadas de hoje" : page === "Saídas" ? "Saídas de hoje" : "Relatório de chegadas e saídas"}</h2><p>{s.schoolName} · {records.length} registro(s){page === "Relatórios" && (from || to) && " · " + (from || "Início") + " a " + (to || "Sem limite final")} · Horário de Brasília (UTC−3)</p>
          {s.moreMovements && <button onClick={s.loadMoreMovements}>Carregar mais registros</button>}
          {page === "Relatórios" && <div className="actions"><button disabled={reportUnavailable} onClick={() => window.print()}><Printer size={16} /> Imprimir</button><button className="quiet" disabled={reportUnavailable} onClick={exportText}><Download size={16} /> Baixar texto</button><button className="quiet" disabled={reportUnavailable || busy} onClick={() => void run(exportExcel)}><Download size={16} /> Baixar Excel</button></div>}
          {records.length ? <><div className="receipt-settings"><label>Papel do comprovante<select value={paper} onChange={e => setPaper(e.target.value)}><option value="58">58 mm</option><option value="80">80 mm</option></select></label></div><div className="scroll" tabIndex={0} role="region" aria-label="Registros de chegadas e saídas"><table className="movement-table"><thead><tr>{["Data e hora", "Aluno", "Turma", "Tipo", "Motivo", "Comprovante"].map(label => <th className={label === "Comprovante" ? "receipt-action" : undefined} scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{records.map(a => <tr key={a.id}><td>{stamp(a)}</td><td>{a.studentName}</td><td>{a.className}</td><td>{a.kind === "departure" ? "Saída" : "Chegada"}</td><td>{a.reason || "—"}</td><td className="receipt-action"><div className="receipt-actions"><button className="quiet" aria-label={"Imprimir comprovante de " + a.studentName} onClick={() => { void run(() => receipt(a)); }}><Printer size={16} /> Imprimir</button></div></td></tr>)}</tbody></table></div></> : <div className="empty-state"><CheckCircle2 size={38} /><h3>{page === "Chegadas" ? "Tudo em dia por aqui" : "Nenhum registro encontrado"}</h3><p>{page === "Saídas" ? "As saídas registradas hoje aparecerão aqui." : page === "Chegadas" ? "As chegadas registradas hoje aparecerão aqui." : "Experimente outro período, turma ou nome de aluno."}</p></div>}</section>}<footer className="footer"><span>Atrasei<span className="brand-period">.</span><span>Gestão da rotina escolar</span></span><span><ShieldCheck size={12} /> Desenvolvido por Henrique Venâncio</span></footer></main></div></div></>;
}
