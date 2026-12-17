import { dateKey } from "../src/date-time.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
} from "firebase/auth";
import {
  getFirestore as clientFirestore,
  connectFirestoreEmulator,
} from "firebase/firestore";
import { firestoreAction } from "../src/firestore-actions.mjs";
const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const { initializeApp: adminApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth: adminAuth } = require("firebase-admin/auth");
let db,
  apps = [],
  call,
  teacherCall,
  outsiderCall;
before(async () => {
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  const app = adminApp({ projectId: "demo-presenca" }, "backend-tests");
  db = getFirestore(app);
  for (const [uid, email, role, school] of [
    ["backend-admin", "admin@example.com", "admin", "test-school"],
    ["backend-teacher", "teacher@example.com", "teacher", "test-school"],
    ["backend-outsider", "other@example.com", "admin", "other-school"],
  ]) {
    await adminAuth(app).createUser({ uid, email, password: "Password123!" });
    await db
      .doc(`users/${uid}`)
      .set({ name: uid, schoolId: school, role, active: true });
    const client = initializeApp(
      {
        projectId: "demo-presenca",
        apiKey: "demo-key",
        authDomain: "localhost",
      },
      uid,
    );
    apps.push(client);
    const auth = getAuth(client);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    await signInWithEmailAndPassword(auth, email, "Password123!");
    const clientDb = clientFirestore(client);
    connectFirestoreEmulator(clientDb, "127.0.0.1", 8080);
    const action = async (action, payload) => ({
      data: await firestoreAction(clientDb, uid, action, payload),
    });
    if (role === "teacher") teacherCall = action;
    else if (school === "other-school") outsiderCall = action;
    else call = action;
  }
  await db.doc("schools/test-school/integrity/ready").set({ version: 1 });
  await db.doc("schools/test-school/classes/a").set({
    name: "8º A",
    shift: "Manhã",
    year: 2026,
    teacherIds: ["backend-teacher"],
    archived: false,
    activeExitCount: 0,
    lastExitId: null,
  });
  await db.doc("schools/test-school/classes/b").set({
    name: "8º B",
    shift: "Tarde",
    year: 2026,
    teacherIds: [],
    archived: false,
    activeExitCount: 0,
    lastExitId: null,
  });
  await db
    .doc("schools/test-school/students/s")
    .set({ name: "Ana", classId: "a", active: true, activeExitId: null });
  await db
    .doc("schools/test-school/students/t")
    .set({ name: "Bruno", classId: "b", active: true, activeExitId: null });
});
after(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
});
let exitId;
test("duas saídas simultâneas criam exatamente um registro", async () => {
  const results = await Promise.allSettled([
    teacherCall("startExit", { studentId: "s", reason: "water" }),
    call("startExit", { studentId: "s", reason: "bathroom" }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const s = await db.doc("schools/test-school/students/s").get();
  exitId = s.data().activeExitId;
  const exits = await db
    .collection("schools/test-school/exits")
    .where("studentId", "==", "s")
    .get();
  assert.equal(exits.size, 1);
  assert.equal(exits.docs[0].id, exitId);
});
test("professor não altera cadastros nem acessa turma não atribuída", async () => {
  await assert.rejects(
    teacherCall("saveStudent", { name: "Invasão", classId: "a" }),
  );
  await assert.rejects(
    teacherCall("startExit", { studentId: "t", reason: "water" }),
  );
  await assert.rejects(
    outsiderCall("startExit", { studentId: "s", reason: "water" }),
  );
});
test("aluno fora impede transferência e arquivamento de turma", async () => {
  await assert.rejects(
    call("saveStudent", { id: "s", name: "Ana", classId: "b" }),
  );
  await assert.rejects(call("archiveStudent", { id: "s", active: false }));
  await assert.rejects(call("archiveClass", { id: "a", archived: true }));
});
test("retornos simultâneos encerram somente uma vez e auditam", async () => {
  const result = await Promise.allSettled([
    teacherCall("endExit", { id: exitId }),
    call("endExit", { id: exitId }),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  const s = await db.doc("schools/test-school/students/s").get();
  assert.equal(s.data().activeExitId, null);
  const audit = await db
    .collection(`schools/test-school/exits/${exitId}/audit`)
    .get();
  assert.equal(audit.size, 1);
  assert.ok(audit.docs[0].data().before.endedAt === null);
  assert.ok(audit.docs[0].data().after.endedAt.toMillis() > 0);
});
test("correção exige administrador, justificativa e horários válidos", async () => {
  const e = (await db.doc(`schools/test-school/exits/${exitId}`).get()).data();
  await assert.rejects(
    teacherCall("correctExit", {
      id: exitId,
      startedAt: e.startedAt.toMillis(),
      endedAt: e.endedAt.toMillis(),
      note: "teste",
    }),
  );
  await assert.rejects(
    call("correctExit", {
      id: exitId,
      startedAt: e.startedAt.toMillis(),
      endedAt: e.startedAt.toMillis() - 1,
      note: "teste",
    }),
  );
  await assert.rejects(
    call("correctExit", {
      id: exitId,
      startedAt: e.startedAt.toMillis(),
      endedAt: e.endedAt.toMillis(),
      note: "",
    }),
  );
  await call("correctExit", {
    id: exitId,
    startedAt: e.startedAt.toMillis() - 60000,
    endedAt: e.endedAt.toMillis(),
    note: "Ajuste do horário de saída",
  });
  const audit = await db
    .collection(`schools/test-school/exits/${exitId}/audit`)
    .get();
  assert.equal(audit.size, 2);
});
test("transferência preserva turma histórica e cancelamento libera aluno", async () => {
  await call("saveStudent", { id: "s", name: "Ana Souza", classId: "b" });
  assert.equal(
    (await db.doc(`schools/test-school/exits/${exitId}`).get()).data().classId,
    "a",
  );
  const created = await call("startExit", { studentId: "s", reason: "office" });
  const eid = created.data.id;
  await call("cancelExit", { id: eid, note: "Registro feito por engano" });
  assert.equal(
    (await db.doc("schools/test-school/students/s").get()).data().activeExitId,
    null,
  );
  assert.equal(
    (await db.doc(`schools/test-school/exits/${eid}`).get()).data().cancelled,
    true,
  );
  await assert.rejects(call("endExit", { id: eid }));
});

test("frequência é criada por turma e data e status podem ser revisados por aula", async () => {
  const student = await call("saveStudent", {
    name: "Aluno da chamada",
    classId: "a",
  });
  const secondStudent = await call("saveStudent", {
    name: "Segundo aluno da chamada",
    classId: "a",
  });
  const date = "2026-10-21";
  const started = await teacherCall("startAttendance", {
    classId: "a",
    date,
    lessonCount: 3,
  });
  const reopened = await teacherCall("startAttendance", {
    classId: "a",
    date,
    lessonCount: 3,
  });
  assert.equal(reopened.data.id, started.data.id);
  await assert.rejects(
    call("startAttendance", { classId: "a", date, lessonCount: 4 }),
  );

  const present = await teacherCall("setAttendance", {
    sessionId: started.data.id,
    studentId: student.data.id,
    lesson: 1,
    status: "present",
  });
  await assert.rejects(teacherCall("setAttendance", {
    sessionId: started.data.id, studentId: student.data.id, lesson: 1, status: "absent",
  }));
  await teacherCall("setAttendance", {
    sessionId: started.data.id,
    studentId: student.data.id,
    lesson: 1,
    status: "absent",
    justification: "Correção da chamada",
  });
  const justified = await teacherCall("setAttendance", {
    sessionId: started.data.id,
    studentId: student.data.id,
    lesson: 2,
    status: "justified",
  });

  assert.equal(
    (
      await db
        .doc(`schools/test-school/attendanceRecords/${present.data.id}`)
        .get()
    ).data().status,
    "absent",
  );
  assert.equal(
    (
      await db
        .doc(`schools/test-school/attendanceRecords/${justified.data.id}`)
        .get()
    ).data().status,
    "justified",
  );
  await teacherCall("setAttendanceBatch", {
    justification: "Conferência da chamada",
    sessionId: started.data.id,
    lesson: 1,
    entries: [
      { studentId: student.data.id, status: "justified" },
      { studentId: secondStudent.data.id, status: "present" },
    ],
  });
  assert.equal(
    (
      await db
        .doc(`schools/test-school/attendanceRecords/${present.data.id}`)
        .get()
    ).data().status,
    "justified",
  );
  await teacherCall("setAttendanceBatch", {
    justification: "Conferência da chamada",
    sessionId: started.data.id,
    lesson: 1,
    entries: [{ studentId: student.data.id, status: null }],
  });
  assert.equal(
    (
      await db
        .doc(`schools/test-school/attendanceRecords/${present.data.id}`)
        .get()
    ).exists,
    false,
  );
  const history = await db.doc(`schools/test-school/attendanceRecords/${present.data.id}`).collection("audit").orderBy("at").get();
  assert.deepEqual(history.docs.map(event => [event.data().before.status, event.data().afterStatus]), [
    ["present", "absent"], ["absent", "justified"], ["justified", null],
  ]);
  assert.ok(history.docs.every(event => event.data().actor === "backend-teacher" && event.data().reason.trim()));
  await assert.rejects(
    teacherCall("setAttendanceBatch", {
      sessionId: started.data.id,
      lesson: 1,
      entries: [{ studentId: "t", status: "present" }],
    }),
  );
  await assert.rejects(
    teacherCall("setAttendanceBatch", {
      sessionId: started.data.id,
      lesson: 1,
      entries: [
        { studentId: student.data.id, status: "present" },
        { studentId: student.data.id, status: "absent" },
      ],
    }),
  );
  await assert.rejects(
    teacherCall("setAttendance", {
      sessionId: started.data.id,
      studentId: "t",
      lesson: 1,
      status: "present",
    }),
  );
  await assert.rejects(
    teacherCall("setAttendance", {
      sessionId: started.data.id,
      studentId: student.data.id,
      lesson: 4,
      status: "present",
    }),
  );
  await assert.rejects(
    teacherCall("setAttendance", {
      sessionId: started.data.id,
      studentId: student.data.id,
      lesson: 1,
      status: "late",
    }),
  );
});

test("novo usuário cria uma única escola e vira administrador apenas dela", async () => {
  const client = initializeApp(
    { projectId: "demo-presenca", apiKey: "demo-key", authDomain: "localhost" },
    "onboarding-test",
  );
  apps.push(client);
  const auth = getAuth(client);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const { createUserWithEmailAndPassword } = await import("firebase/auth");
  const credential = await createUserWithEmailAndPassword(
    auth,
    "new-owner@example.com",
    "Password123!",
  );
  const clientDb = clientFirestore(client);
  connectFirestoreEmulator(clientDb, "127.0.0.1", 8080);
  const action = async (action, payload) => ({
    data: await firestoreAction(clientDb, credential.user.uid, action, payload),
  });
  await assert.rejects(
    action("createSchool", { name: " ", ownerName: "Responsável" }),
  );
  await assert.rejects(action("createSchool", { name: "Escola Nova", ownerName: "Responsável" }));
  const { sendEmailVerification, applyActionCode } = await import("firebase/auth");
  await sendEmailVerification(credential.user);
  const response = await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-presenca/oobCodes");
  const { oobCodes } = await response.json();
  const link = oobCodes.find(code => code.email === credential.user.email && code.requestType === "VERIFY_EMAIL");
  assert.ok(link);
  await applyActionCode(auth, link.oobCode);
  await credential.user.reload();
  assert.equal(credential.user.emailVerified, true);
  await credential.user.getIdToken(true);
  const result = await Promise.all([
    action("createSchool", {
      name: "Escola Nova",
      ownerName: "Novo Responsável",
      schoolId: "test-school",
    }),
    action("createSchool", {
      name: "Escola Nova",
      ownerName: "Novo Responsável",
    }),
  ]);
  const profile = (await db.doc(`users/${credential.user.uid}`).get()).data();
  assert.equal(profile.role, "admin");
  assert.equal(profile.active, true);
  assert.notEqual(profile.schoolId, "test-school");
  assert.equal(result[0].data.id, result[1].data.id);
  const schools = await db
    .collection("schools")
    .where("ownerId", "==", credential.user.uid)
    .get();
  assert.equal(schools.size, 1);
  assert.equal(schools.docs[0].data().name, "Escola Nova");
  await action("saveClass", {
    name: "6º A",
    shift: "Manhã",
    year: 2026,
    teacherIds: [],
  });
  const classes = await db
    .collection(`schools/${profile.schoolId}/classes`)
    .get();
  assert.equal(classes.size, 1);
  await assert.rejects(
    action("startExit", { studentId: "t", reason: "water" }),
  );
  await db.doc(`users/${credential.user.uid}`).update({ active: false });
  await assert.rejects(
    action("createSchool", { name: "Outra escola", ownerName: "Responsável" }),
  );
});

test("criação de escola não promove um professor já vinculado", async () => {
  const result = await teacherCall("createSchool", {
    name: "Tentativa",
    ownerName: "Professor",
    role: "admin",
  });
  assert.equal(result.data.id, "test-school");
  assert.equal(
    (await db.doc("users/backend-teacher").get()).data().role,
    "teacher",
  );
});

test("importação CSV salva atomicamente, ignora reenvios e bloqueia professor/turma arquivada", async () => {
  const created = await call("saveClass", {
    name: "Turma CSV",
    shift: "Manhã",
    year: 2026,
    teacherIds: [],
  });
  const classId = created.data.id;
  const results = await Promise.all([
    call("importStudents", { classId, names: ["Ana CSV", "Bruno CSV"] }),
    call("importStudents", { classId, names: ["Ana CSV", "Bruno CSV"] }),
  ]);
  assert.equal(
    results.reduce((n, r) => n + r.data.imported, 0),
    2,
  );
  assert.equal(
    (
      await db
        .collection(`schools/test-school/students`)
        .where("classId", "==", classId)
        .get()
    ).size,
    2,
  );
  await assert.rejects(
    call("importStudents", { classId, names: ["Novo válido", ""] }),
  );
  assert.equal(
    (
      await db
        .collection(`schools/test-school/students`)
        .where("classId", "==", classId)
        .get()
    ).size,
    2,
  );
  await assert.rejects(
    teacherCall("importStudents", { classId, names: ["Sem permissão"] }),
  );
  const fullBatch = await call("importStudents", {
    classId,
    names: Array.from({ length: 200 }, (_, i) => `Aluno lote ${i}`),
  });
  assert.equal(fullBatch.data.imported, 200);
  await call("archiveClass", { id: classId, archived: true });
  await assert.rejects(
    call("importStudents", { classId, names: ["Turma arquivada"] }),
  );
});

test("atraso registra entrada com motivo; exclusão de turma preserva registros e permite restauração", async () => {
  const created = await call("saveClass", {
    name: "Turma de entradas",
    shift: "Manhã",
    year: 2026,
    teacherIds: ["backend-teacher"],
  });
  const classId = created.data.id;
  const student = await call("saveStudent", {
    name: "Aluno atrasado",
    classId,
  });
  const studentId = student.data.id;
  const enteredAt = Date.now() - 120000;
  const date = dateKey(enteredAt);
  const late = await teacherCall("recordArrival", {
    studentId,
    enteredAt,
    date,
    reason: "Trânsito",
  });
  const saved = (
    await db.doc(`schools/test-school/arrivals/${late.data.id}`).get()
  ).data();
  assert.equal(saved.enteredAt.toMillis(), enteredAt);
  assert.equal(saved.recordedBy, "backend-teacher");
  assert.equal(saved.reason, "Trânsito");
  assert.equal(saved.classId, classId);
  await assert.rejects(
    teacherCall("recordArrival", {
      studentId,
      enteredAt,
      date,
      reason: "trânsito",
    }),
  );
  await teacherCall("recordArrival", {
    studentId,
    enteredAt,
    date,
    reason: "Consulta médica",
  });
  await assert.rejects(
    teacherCall("recordArrival", {
      studentId,
      enteredAt: Date.now() + 3600000,
      date,
      reason: "Futuro",
    }),
  );
  await assert.rejects(
    outsiderCall("recordArrival", {
      studentId,
      enteredAt,
      date,
      reason: "Outro",
    }),
  );
  await assert.rejects(teacherCall("deleteClass", { id: classId }));
  const exit = await teacherCall("startExit", { studentId, reason: "water" });
  await assert.rejects(call("deleteClass", { id: classId }));
  await assert.rejects(
    teacherCall("recordArrival", {
      studentId,
      enteredAt,
      date,
      reason: "Fora da sala",
    }),
  );
  await teacherCall("endExit", { id: exit.data.id });
  await call("deleteClass", { id: classId });
  const classroom = (
    await db.doc(`schools/test-school/classes/${classId}`).get()
  ).data();
  assert.equal(classroom.deleted, true);
  assert.equal(classroom.archived, true);
  assert.equal(classroom.deletedBy, "backend-admin");
  assert.ok(
    (await db.doc(`schools/test-school/arrivals/${late.data.id}`).get()).exists,
  );
  assert.ok(
    (await db.doc(`schools/test-school/exits/${exit.data.id}`).get()).exists,
  );
  await assert.rejects(call("saveStudent", { name: "Não permitido", classId }));
  await assert.rejects(
    teacherCall("recordArrival", {
      studentId,
      enteredAt,
      date,
      reason: "Turma excluída",
    }),
  );
  await call("restoreClass", { id: classId });
  assert.equal(
    (await db.doc(`schools/test-school/classes/${classId}`).get()).data()
      .deleted,
    false,
  );
  await teacherCall("recordArrival", {
    studentId,
    enteredAt,
    date,
    reason: "Depois da restauração",
  });
});

test('importação de turmas valida lote, ignora existentes e permite reenvio sem duplicar', async () => {
  const classes = [
    { name: 'Lote A', shift: 'Manhã', year: 2026 },
    { name: 'Lote B', shift: 'Tarde', year: 2026 },
  ];
  assert.deepEqual((await call('importClasses', {classes})).data, {imported:2, skipped:0});
  assert.deepEqual((await call('importClasses', {classes})).data, {imported:0, skipped:2});
  await call('saveClass', {name:'Manual lote', shift:'Noite', year:2026});
  assert.deepEqual((await call('importClasses', {classes:[{name:'Manual lote', shift:'Noite', year:2026}]})).data, {imported:0, skipped:1});
  await assert.rejects(call('importClasses', {classes:[{name:'Não gravar', shift:'Manhã', year:2026}, {name:'Inválida', shift:'Outro', year:2026}]}));
  const docs=await db.collection('schools/test-school/classes').where('name','==','Não gravar').get();
  assert.equal(docs.size,0);
  await assert.rejects(teacherCall('importClasses',{classes}));
  assert.deepEqual((await outsiderCall('importClasses',{classes})).data,{imported:2,skipped:0});
});

test('lote de alunos ignora cadastro individual e arquivado, preserva turma e aceita reenvio', async () => {
  const {data: group} = await call('saveClass', {name:'Turma lote alunos', shift:'Manhã', year:2026});
  const {data: manual} = await call('saveStudent', {name:'Ana Manual', classId:group.id});
  await call('archiveStudent', {id:manual.id, active:false});
  const payload={classId:group.id,names:['Ana Manual','Bruno Lote','Carla Lote']};
  assert.deepEqual((await call('importStudents',payload)).data,{imported:2,skipped:1});
  assert.deepEqual((await call('importStudents',payload)).data,{imported:0,skipped:3});
  const docs=await db.collection('schools/test-school/students').where('classId','==',group.id).get();
  assert.equal(docs.size,3);
  assert.equal(docs.docs.find(d=>d.id===manual.id).data().active,false);
  await assert.rejects(teacherCall('importStudents',payload));
  await assert.rejects(outsiderCall('importStudents',payload));
});

test('saída fora do horário registra histórico independente e valida horário, motivo e acesso', async () => {
  const created=await call('saveClass',{name:'Turma de saídas',shift:'Tarde',year:2026,teacherIds:['backend-teacher']});
  const classId=created.data.id;
  const student=await call('saveStudent',{name:'Aluno de saída',classId});
  const departedAt=Date.now()-120000;
  const date=dateKey(departedAt);
  const payload={studentId:student.data.id,departedAt,date,reason:'Consulta médica'};
  const result=await teacherCall('recordDeparture',payload);
  const saved=(await db.doc(`schools/test-school/departures/${result.data.id}`).get()).data();
  assert.equal(saved.departedAt.toMillis(),departedAt);
  assert.equal(saved.reason,payload.reason);
  assert.equal(saved.studentName,'Aluno de saída');
  assert.equal(saved.recordedBy,'backend-teacher');
  assert.equal((await db.doc(`schools/test-school/students/${student.data.id}`).get()).data().activeExitId,null);
  await assert.rejects(teacherCall('recordDeparture',payload));
  await assert.rejects(teacherCall('recordDeparture',{...payload,reason:' '}));
  await assert.rejects(teacherCall('recordDeparture',{...payload,departedAt:Date.now()+3600000}));
  await assert.rejects(teacherCall('recordDeparture',{...payload,date:'2000-01-01'}));
  await assert.rejects(outsiderCall('recordDeparture',payload));
  await call('deleteClass',{id:classId});
  await assert.rejects(teacherCall('recordDeparture',{...payload,reason:'Outra saída'}));
  assert.ok((await db.doc(`schools/test-school/departures/${result.data.id}`).get()).exists);
});


test("índice preserva a chamada legada e o limite impede novas criações", async () => {
  const { sessionKey } = await import("../src/record-keys.mjs");
  const root = db.doc("schools/test-school");
  const date = "2026-04-20";
  await root.collection("attendanceSessions").doc("antiga").set({ classId: "a", date, lessonCount: 1 });
  await root.collection("recordAliases").doc("attendanceSessions-" + await sessionKey("a", date)).set({ recordId: "antiga" });
  assert.equal((await call("startAttendance", { classId: "a", date, lessonCount: 1 })).data.id, "antiga");
  const rate = root.collection("creationRates").doc("backend-admin");
  await rate.set({ startedAt: new Date(), updatedAt: new Date(), count: 120 });
  await assert.rejects(call("startAttendance", { classId: "a", date: "2026-04-21", lessonCount: 1 }));
});

test("edição de nome preserva turma e situação de aluno inativo", async () => {
  const { data: student } = await call("saveStudent", {
    name: "Nome original",
    classId: "b",
  });
  await call("archiveStudent", { id: student.id, active: false });
  await call("saveStudent", { id: student.id, name: "  Nome atualizado  " });

  const saved = await db.doc(`schools/test-school/students/${student.id}`).get();
  assert.deepEqual(saved.data(), {
    name: "Nome atualizado",
    classId: "b",
    active: false,
    activeExitId: null,
  });
  await assert.rejects(
    call("startExit", { studentId: student.id, reason: "water" }),
    /Aluno indisponível/,
  );
});
