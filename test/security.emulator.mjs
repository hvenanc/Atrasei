import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  writeBatch,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
let env;
const passwordContext = (uid, verified = false) => env.authenticatedContext(uid, { email_verified: verified, firebase: { sign_in_provider: "password" } });
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-presenca",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [p, d] of Object.entries({
      "schools/one": { ownerId: "admin" },
      "schoolInvites/rules-invite": { schoolId: "one", email: "private@example.com", status: "pending" },
      "users/admin": { schoolId: "one", active: true, role: "admin" },
      "users/teacher": { schoolId: "one", active: true, role: "teacher" },
      "users/outsider": { schoolId: "two", active: true, role: "admin" },
      "users/inactive": { schoolId: "one", active: false, role: "admin" },
      "schools/one/classes/a": { teacherIds: ["teacher"] },
      "schools/one/classes/b": { teacherIds: [] },
      "schools/one/students/s": { classId: "a" },
      "schools/one/students/other": { classId: "b" },
      "schools/one/exits/e": { classId: "a" },
      "schools/one/exits/e/audit/log": { actorId: "admin" },
    }))
      await setDoc(doc(db, p), d);
  });
});
after(async () => {
  await env.cleanup();
});
test("anônimo, outra escola e usuário desativado não leem alunos", async () => {
  for (const ctx of [
    env.unauthenticatedContext(),
    passwordContext("outsider"),
    passwordContext("inactive"),
  ])
    await assertFails(getDoc(doc(ctx.firestore(), "schools/one/students/s")));
});
test("professor lê apenas sua turma e consulta filtrada de alunos", async () => {
  const db = passwordContext("teacher").firestore();
  await assertSucceeds(getDoc(doc(db, "schools/one/students/s")));
  await assertFails(getDoc(doc(db, "schools/one/students/other")));
  await assertFails(getDocs(collection(db, "schools/one/students")));
  await assertSucceeds(
    getDocs(
      query(
        collection(db, "schools/one/students"),
        where("classId", "==", "a"),
      ),
    ),
  );
});
test("professor não acessa auditoria nem outros perfis", async () => {
  const db = passwordContext("teacher").firestore();
  await assertFails(getDoc(doc(db, "schools/one/exits/e/audit/log")));
  await assertFails(getDoc(doc(db, "users/admin")));
});
test("administrador acessa escola e auditoria, mas escrita direta é bloqueada", async () => {
  const db = passwordContext("admin").firestore();
  await assertSucceeds(getDoc(doc(db, "schools/one/students/other")));
  await assertSucceeds(getDoc(doc(db, "schools/one/exits/e/audit/log")));
  for (const p of [
    "users/admin",
    "schools/one/classes/a",
    "schools/one/students/s",
    "schools/one/exits/e",
    "schools/one/exits/e/audit/log",
  ])
    await assertFails(setDoc(doc(db, p), { role: "admin", active: true }));
});

test("primeiro cadastro exige escola e perfil próprios na mesma operação", async () => {
  const db = passwordContext("new-school-owner", true).firestore();
  await assertFails(
    setDoc(doc(db, "schools/new-school"), {
      name: "Minha escola",
      ownerId: "new-school-owner",
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(db, "users/new-school-owner"), {
      name: "Responsável",
      schoolId: "one",
      role: "admin",
      active: true,
    }),
  );
  const batch = writeBatch(db);
  batch.set(doc(db, "schools/new-school"), {
    name: "Minha escola",
    ownerId: "new-school-owner",
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "users/new-school-owner"), {
    name: "Responsável",
    schoolId: "new-school",
    role: "admin",
    active: true,
  });
  await assertSucceeds(batch.commit());
  await assertFails(
    updateDoc(doc(db, "users/new-school-owner"), { schoolId: "one" }),
  );
  await assertFails(getDoc(doc(db, "schools/one/students/s")));
});

test("professor não promove a própria conta nem altera trava do aluno isoladamente", async () => {
  const db = passwordContext("teacher").firestore();
  await assertFails(updateDoc(doc(db, "users/teacher"), { role: "admin" }));
  await assertFails(
    updateDoc(doc(db, "schools/one/students/s"), { activeExitId: "fake-exit" }),
  );
  await assertFails(
    updateDoc(doc(db, "schools/one/classes/a"), {
      activeExitCount: 0,
      lastExitId: "fake-exit",
    }),
  );
});

test("provedores diferentes de senha não acessam perfis nem dados da escola", async () => {
  for (const provider of ["google.com", "anonymous", "custom"]) {
    const db = env.authenticatedContext("admin", { firebase: { sign_in_provider: provider } }).firestore();
    await assertFails(getDoc(doc(db, "users/admin")));
    await assertFails(getDoc(doc(db, "schools/one/students/s")));
  }
});

test("responsável lista os convites da escola e não pode forçar um aceite", async () => {
  await assertSucceeds(getDocs(query(collection(passwordContext("admin").firestore(), "schoolInvites"), where("schoolId", "==", "one"))));
  for (const uid of ["teacher", "outsider", "inactive"]) await assertFails(getDoc(doc(passwordContext(uid).firestore(), "schoolInvites/rules-invite")));
  await assertFails(updateDoc(doc(passwordContext("admin").firestore(), "schoolInvites/rules-invite"), { status: "accepted" }));
});
