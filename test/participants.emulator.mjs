import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { changeParticipant } from '../src/participant-actions.mjs';

let env;
const email = 'invitee@example.com';
function client(uid, address, verified = true) {
  return env.authenticatedContext(uid, { email: address, email_verified: verified, firebase: { sign_in_provider: 'password' } }).firestore();
}
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-presenca', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'schools/invite-school'), { ownerId: 'invite-owner', name: 'Escola' });
    await setDoc(doc(db, 'users/invite-owner'), { schoolId: 'invite-school', active: true, role: 'admin' });
  });
});
after(() => env.cleanup());
test('convite em tempo real e aceite atômico por destinatário verificado', async () => {
  const owner = client('invite-owner', 'owner@example.com');
  const db = client('invite-user', email);
  const act = (action, payload) => changeParticipant(owner, { uid: 'invite-owner' }, 'invite-school', 'Escola', action, payload);
  const inbox = query(collection(db, 'schoolInvites'), where('email', '==', email), where('status', '==', 'pending'));
  let unsubscribe;
  const received = new Promise((resolve, reject) => {
    unsubscribe = onSnapshot(inbox, snap => { if (!snap.empty) resolve(snap.docs[0].id); }, reject);
  });
  try {
    await act('inviteMember', { email: email.toUpperCase() });
    const id = await received;
    await assertFails(act('inviteMember', { email }));
    const ref = doc(db, 'schoolInvites', id);
    for (const forbidden of [client('other', 'other@example.com'), client('unverified', email, false)]) {
      await assertFails(getDoc(doc(forbidden, ref.path)));
      await assertFails(updateDoc(doc(forbidden, ref.path), { status: 'declined' }));
    }
    await assertFails(updateDoc(ref, { status: 'accepted', acceptedBy: 'invite-user', acceptedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, 'users/invite-user'), { inviteId: id, name: 'Pessoa', email, schoolId: 'invite-school', role: 'admin', active: true }));
    await changeParticipant(db, { uid: 'invite-user' }, null, null, 'acceptInvite', { id });
    assert.equal((await getDoc(doc(db, 'users/invite-user'))).data().role, 'admin');
    assert.equal((await getDocs(inbox)).size, 0);
    await act('setMemberActive', { id: 'invite-user', active: false });
    assert.equal((await getDoc(doc(db, 'users/invite-user'))).data().active, false);
    await assertFails(act('setMemberActive', { id: 'invite-owner', active: false }));
    await act('inviteMember', { email });
    await assert.rejects(changeParticipant(db, { uid: 'invite-user' }, null, null, 'acceptInvite', { id }));
    await changeParticipant(db, { uid: 'invite-user' }, null, null, 'declineInvite', { id });
    await act('inviteMember', { email });
    await act('cancelInvite', { id });
    assert.equal((await getDocs(inbox)).size, 0);
  } finally { unsubscribe(); }
});

test('convites antigos respeitam o prazo do servidor e mantêm o aceite atômico', async () => {
  const address = 'legacy@example.com';
  const uid = 'legacy-user';
  const db = client(uid, address);
  const path = 'schoolInvites/legacy-invite';
  const seed = expiresAt => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), {
    schoolId: 'invite-school', schoolName: 'Escola', email: address,
    status: 'pending', createdAt: Date.now() - 100000, expiresAt,
  }));
  await seed(Date.now() - 1000);
  await assertFails(updateDoc(doc(db, path), { status: 'declined' }));
  await assert.rejects(changeParticipant(db, { uid }, null, null, 'acceptInvite', { id: 'legacy-invite' }));
  assert.equal((await getDoc(doc(db, 'users', uid))).exists(), false);
  await seed(Date.now() + 60000);
  await changeParticipant(db, { uid }, null, null, 'acceptInvite', { id: 'legacy-invite' });
  assert.equal((await getDoc(doc(db, path))).data().status, 'accepted');
  await assert.rejects(changeParticipant(db, { uid }, null, null, 'acceptInvite', { id: 'legacy-invite' }));
});

test('aceitar outra escola preserva a origem e permite revogação independente', async () => {
  const uid = 'two-schools', address = 'multi@example.com';
  const db = client(uid, address), owner = client('invite-owner', 'owner@example.com');
  await env.withSecurityRulesDisabled(async ctx => {
    const store = ctx.firestore();
    await setDoc(doc(store, 'schools/original'), { name: 'Original', ownerId: uid });
    await setDoc(doc(store, 'users', uid), { name: 'Pessoa', schoolId: 'original', active: true, role: 'admin' });
  });
  await changeParticipant(owner, { uid: 'invite-owner' }, 'invite-school', 'Escola', 'inviteMember', { email: address });
  const inbox = await getDocs(query(collection(db, 'schoolInvites'), where('email', '==', address)));
  await changeParticipant(db, { uid }, null, null, 'acceptInvite', { id: inbox.docs[0].id });
  const links = await getDocs(query(collectionGroup(db, 'schoolMemberships'), where('uid', '==', uid)));
  assert.equal(links.size, 1);
  assert.equal((await getDoc(doc(db, 'users', uid))).data().schoolId, 'original');
  const { firestoreAction } = await import('../src/firestore-actions.mjs');
  const { id } = await firestoreAction(db, uid, 'saveClass', { name: 'Segunda', shift: 'Manhã', year: 2026 }, 'invite-school');
  assert.equal((await getDoc(doc(db, 'schools/invite-school/classes', id))).exists(), true);
  assert.equal((await getDoc(doc(db, 'schools/original/classes', id))).exists(), false);
  await assertFails(getDoc(doc(db, 'schools/unrelated')));
  await changeParticipant(owner, { uid: 'invite-owner' }, 'invite-school', 'Escola', 'setMemberActive', { id: uid, additional: true, active: false });
  await assertFails(getDoc(doc(db, 'schools/invite-school')));
  assert.equal((await getDoc(doc(db, 'schools/original'))).exists(), true);
  await assertFails(updateDoc(links.docs[0].ref, { active: true }));
});
