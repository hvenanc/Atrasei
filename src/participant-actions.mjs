import { doc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { userError } from './errors.mjs';

const week = 7 * 86400000;
export function inviteExpiry(invite) {
  return invite.expiresAt ?? invite.createdAt?.toMillis() + week;
}

export async function changeParticipant(db, user, schoolId, schoolName, action, payload) {
  if (action === 'inviteMember') {
    const email = String(payload.email).trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw userError('Informe um e-mail válido.');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(schoolId + ':' + email));
    const id = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    return setDoc(doc(db, 'schoolInvites', id), { schoolId, schoolName, email, status: 'pending', createdAt: serverTimestamp() });
  }
  if (action === 'setMemberActive') return updateDoc(payload.additional ? doc(db, 'schools', schoolId, 'schoolMemberships', payload.id) : doc(db, 'users', payload.id), { active: payload.active });
  const ref = doc(db, 'schoolInvites', payload.id);
  if (action === 'cancelInvite') return updateDoc(ref, { status: 'cancelled' });
  if (action === 'declineInvite') return updateDoc(ref, { status: 'declined' });
  if (action !== 'acceptInvite') throw userError('Ação desconhecida.');
  return runTransaction(db, async tx => {
    const profile = doc(db, 'users', user.uid);
    const [snapshot, existing] = await Promise.all([tx.get(ref), tx.get(profile)]);
    const invite = snapshot.data();
    if (!invite || invite.status !== 'pending' || inviteExpiry(invite) <= Date.now()) throw userError('Este convite expirou ou não está mais disponível.');
    const membership = existing.exists() ? doc(db, 'schools', invite.schoolId, 'schoolMemberships', user.uid) : profile;
    if (existing.exists() && (existing.data().schoolId === invite.schoolId || (await tx.get(membership)).exists()))
      throw userError('Esta conta já possui um vínculo com esta escola.');
    const details = existing.exists() ? { uid: user.uid, schoolName: invite.schoolName } : {};
    tx.set(membership, { ...details, inviteId: ref.id, schoolId: invite.schoolId, email: invite.email, name: (user.displayName?.trim() || invite.email).slice(0, 100), role: 'admin', active: true });
    tx.update(ref, { status: 'accepted', acceptedBy: user.uid, acceptedAt: serverTimestamp() });
  });
}
