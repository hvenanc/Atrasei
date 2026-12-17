import { useState, type FormEvent } from 'react';
import type { Profile } from './types';
import { friendly } from './useSchool';
type Invite = { id: string; email: string; status: string; expiresAt: number };
export default function Participants({ members, invites, ownerId, action }: { members: Profile[]; invites: Invite[]; ownerId: string; action: (name: string, payload: Record<string, unknown>) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [errorMessage, setErrorMessage] = useState('');
  async function run(job: () => Promise<unknown>, success: string) {
    setBusy(true); setMessage(''); setErrorMessage('');
    try { await job(); setMessage(success); } catch (error) { setErrorMessage(friendly(error)); } finally { setBusy(false); }
  }
  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget;
    const email = String(new FormData(form).get('email'));
    void run(async () => { await action('inviteMember', { email }); form.reset(); }, 'Convite criado. Ele aparecerá na conta com o e-mail verificado e é válido por 7 dias.');
  }
  return <section className="results participants"><h2>Participantes da escola</h2><p>Convide a equipe para gerenciar turmas e alunos e registrar chegadas e saídas. Somente você, responsável pela escola, pode gerenciar os participantes.</p>
    <form className="participant-invite-form" onSubmit={invite}><label>E-mail do participante<input name="email" type="email" placeholder="nome@escola.com.br" required maxLength={254} /></label><button disabled={busy}>{busy ? 'Aguarde…' : 'Convidar participante'}</button></form>
    <div className="participant-feedback import-error" role="alert">{errorMessage}</div>
    <div className="participant-feedback" role="status">{message}</div><section className="participant-section" aria-labelledby="team-heading"><h3 id="team-heading">Equipe</h3><div className="scroll"><table><thead><tr><th scope="col">Nome</th><th scope="col">Acesso</th><th scope="col">Status</th><th scope="col">Ações</th></tr></thead><tbody>{members.map(member => <tr key={member.id}><td>{member.name}</td><td>{member.id === ownerId ? 'Responsável pela escola' : 'Gestão de turmas e registros'}</td><td>{member.active ? 'Ativo' : 'Desativado'}</td><td>{member.id !== ownerId && <button className="quiet" disabled={busy} onClick={() => void run(() => action('setMemberActive', { id: member.id, additional: member.additional === true, active: !member.active }), 'Acesso atualizado.')}>{member.active ? 'Desativar acesso' : 'Reativar acesso'}</button>}</td></tr>)}</tbody></table></div>
    </section><section className="participant-section" aria-labelledby="invites-heading"><h3 id="invites-heading">Convites enviados</h3>{!invites.length ? <p>Nenhum convite enviado.</p> : <div className="scroll"><table><thead><tr><th scope="col">E-mail</th><th scope="col">Status</th><th scope="col">Ações</th></tr></thead><tbody>{invites.map(invite => <tr key={invite.id}><td>{invite.email}</td><td>{invite.status === 'pending' ? invite.expiresAt <= Date.now() ? 'Expirado' : 'Pendente' : ({ declined: 'Recusado', accepted: 'Aceito', cancelled: 'Cancelado', failed: 'Falha no envio' }[invite.status] || invite.status)}</td><td>{invite.status === 'pending' && invite.expiresAt > Date.now() && <button className="quiet" disabled={busy} onClick={() => void run(() => action('cancelInvite', { id: invite.id }), 'Convite cancelado.')}>Cancelar convite</button>}</td></tr>)}</tbody></table></div>}
  </section></section>;
}
