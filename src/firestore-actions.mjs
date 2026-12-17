import { sessionKey, attendanceKey, movementKey } from "./record-keys.mjs";
import { userError } from "./errors.mjs";
import { dateKey } from "./date-time.mjs";
import { validateClassBatch, classKey, classImportId } from "./class-csv.mjs";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { validateTimes } from "./domain.mjs";
import { studentImportId, nameKey, MAX_STUDENTS } from "./student-csv.mjs";
const text = (value, max = 100) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw userError("Preencha os campos corretamente.");
  return value.trim();
};
const id = (value) => {
  const result = text(value, 128);
  if (result.includes("/")) throw userError("Identificador inválido.");
  return result;
};
export function normalize(value) {
  if (value?.toMillis instanceof Function) return value.toMillis();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, normalize(v)]),
    );
  return value;
}
export async function firestoreAction(db, uid, action, p = {}, additionalSchool) {
  if (!uid) throw userError("Entre para continuar.");
  const userRef = additionalSchool && action !== "createSchool" ? doc(db, "schools", additionalSchool, "schoolMemberships", uid) : doc(db, "users", uid);
  const schoolRef = doc(collection(db, "schools"));
  if (action === "createSchool") {
    const name = text(p.name),
      ownerName = text(p.ownerName);
    try {
      return await runTransaction(db, async (tx) => {
        const user = await tx.get(userRef);
        if (user.exists()) {
          if (!user.data().active) throw userError("Seu acesso está desativado.");
          return { id: user.data().schoolId };
        }
        tx.set(doc(schoolRef, "integrity", "ready"), { version: 1 });
        tx.set(schoolRef, { name, ownerId: uid, createdAt: serverTimestamp() });
        tx.set(userRef, {
          name: ownerName,
          schoolId: schoolRef.id,
          role: "admin",
          active: true,
        });
        return { id: schoolRef.id };
      });
    } catch (error) {
      // As regras podem rejeitar o segundo commit antes do retry da transação.
      // Só reconhecemos sucesso se o próprio perfil já estiver ativo.
      if (error.code === "permission-denied") {
        const current = await getDoc(userRef);
        if (current.exists() && current.data().active)
          return { id: current.data().schoolId };
      }
      throw error;
    }
  }
  let classRows = [], existingClassKeys = new Set();
  if (action === "importClasses") {
    const rows = validateClassBatch(p.classes);
    const user = await getDoc(userRef);
    const actor = user.data();
    if (!actor?.active || actor.role !== "admin") throw userError("Esta ação exige um administrador ativo.");
    const existing = await getDocs(collection(db, `schools/${id(actor.schoolId)}/classes`));
    existingClassKeys = new Set(existing.docs.map(d => classKey(d.data())));
    classRows = await Promise.all(rows.map(async row => ({...row, id: await classImportId(row)})));
  }
  let existingStudentKeys = new Set();
  let importRows = [];
  if (action === "importStudents") {
    if (
      !Array.isArray(p.names) ||
      !p.names.length ||
      p.names.length > MAX_STUDENTS
    )
      throw userError(`Selecione entre 1 e ${MAX_STUDENTS} alunos.`);
    const names = [
      ...new Map(
        p.names.map((value) => {
          const name = text(value).replace(/\s+/gu, " ");
          return [nameKey(name), name];
        }),
      ).values(),
    ];
    const importingUser = (await getDoc(userRef)).data();
    if (!importingUser?.active || importingUser.role !== "admin") throw userError("Esta ação exige um administrador ativo.");
    const existingStudents = await getDocs(query(collection(db, `schools/${id(importingUser.schoolId)}/students`), where("classId", "==", id(p.classId))));
    existingStudentKeys = new Set(existingStudents.docs.map(d => nameKey(d.data().name)));
    importRows = await Promise.all(
      names.map(async (name) => ({
        name,
        id: await studentImportId(id(p.classId), name),
      })),
    );
  }
  return runTransaction(db, async (tx) => {
    const user = await tx.get(userRef);
    const actor = user.data();
    if (!actor?.active)
      throw userError("Seu acesso está desativado ou sem vínculo com uma escola.");
    const root = `schools/${id(actor.schoolId)}`;
    const ref = (kind, key) => doc(db, root, kind, id(key));
    const admin = () => {
      if (actor.role !== "admin")
        throw userError("Esta ação exige um administrador.");
    };
    const getClass = async (key) => {
      const c = await tx.get(ref("classes", key));
      if (!c.exists()) throw userError("Turma não encontrada.");
      if (actor.role !== "admin" && !c.data().teacherIds.includes(uid))
        throw userError("Você não tem acesso a esta turma.");
      return c;
    };
    async function countCreation(kind, recordId) {
      const target = ref("creationRates", uid);
      const previous = (await tx.get(target)).data();
      // The server enforces the minute boundary even if the device clock is fast.
      const reset = !previous || Date.now() - previous.startedAt.toMillis() >= 60000;
      const count = reset ? 1 : previous.count + 1;
      if (count > 120) throw userError("Limite de registros atingido. Aguarde um minuto.");
      tx.set(target, { kind, recordId, count, startedAt: reset ? serverTimestamp() : previous.startedAt, updatedAt: serverTimestamp() });
    }
    async function resolveRecord(kind, key) {
      const alias = await tx.get(ref("recordAliases", kind + "-" + key));
      return ref(kind, alias.data()?.recordId ?? key);
    }
    function auditAttendance(target, previous, status) {
      const at = previous.recordedAt;
      const event = doc(target, "audit", Math.floor(at.toMillis()) + "-" + at.nanoseconds);
      tx.set(event, { before: previous, afterStatus: status, actor: uid, at: serverTimestamp(), reason: text(p.justification, 300) });
    }
    if (action === "startAttendance") {
      const classId = id(p.classId);
      const date = text(p.date, 10);
      const lessonCount = Number(p.lessonCount);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(`${date}T00:00:00.000Z`)) ||
        new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date ||
        !Number.isInteger(lessonCount) ||
        lessonCount < 1 ||
        lessonCount > 20
      )
        throw userError("Informe uma data válida e um número de 1 a 20 aulas.");
      const c = await getClass(classId);
      if (c.data().archived || c.data().deleted)
        throw userError("Selecione uma turma ativa.");
      const target = await resolveRecord("attendanceSessions", await sessionKey(c.id, date));
      const sessionId = target.id;
      const current = await tx.get(target);
      if (current.exists()) {
        if (current.data().lessonCount !== lessonCount)
          throw userError(
            `Já existe uma chamada com ${current.data().lessonCount} aulas nesta data.`,
          );
        return { id: sessionId };
      }
      await countCreation("attendanceSessions", target.id);
      tx.set(target, {
        classId: c.id,
        className: c.data().name,
        date,
        lessonCount,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      return { id: sessionId };
    }
    if (action === "setAttendance") {
      const sessionId = id(p.sessionId);
      const studentId = id(p.studentId);
      const lesson = Number(p.lesson);
      if (
        !Number.isInteger(lesson) ||
        lesson < 1 ||
        !["present", "absent", "justified"].includes(p.status)
      )
        throw userError("Aula ou situação de frequência inválida.");
      const sessionRef = ref("attendanceSessions", sessionId);
      const session = await tx.get(sessionRef);
      if (!session.exists()) throw userError("Chamada não encontrada.");
      const sessionData = session.data();
      if (lesson > sessionData.lessonCount)
        throw userError("A aula informada não pertence a esta chamada.");
      const c = await getClass(sessionData.classId);
      if (c.data().archived || c.data().deleted)
        throw userError("A turma desta chamada está arquivada.");
      const studentRef = ref("students", studentId);
      const student = await tx.get(studentRef);
      if (
        !student.exists() ||
        !student.data().active ||
        student.data().classId !== c.id
      )
        throw userError("Aluno indisponível para registrar frequência.");
      const target = await resolveRecord("attendanceRecords", await attendanceKey(sessionId, lesson, studentId));
      const recordId = target.id;
      const current = await tx.get(target);
      if (current.exists()) {
        if (current.data().status === p.status) return { id: recordId };
        auditAttendance(target, current.data(), p.status);
      }
      tx.set(target, {
        sessionId,
        classId: c.id,
        date: sessionData.date,
        lesson,
        studentId,
        studentName: current.data()?.studentName || student.data().name,
        status: p.status,
        recordedBy: uid,
        recordedAt: serverTimestamp(),
      });
      return { id: recordId };
    }
    if (action === "setAttendanceBatch") {
      const sessionId = id(p.sessionId);
      const lesson = Number(p.lesson);
      if (
        !Number.isInteger(lesson) ||
        lesson < 1 ||
        !Array.isArray(p.entries) ||
        p.entries.length < 1 ||
        p.entries.length > 200
      )
        throw userError("Informe de 1 a 200 frequências para uma aula válida.");
      const entries = p.entries.map((entry) => {
        if (
          !entry ||
          !["present", "absent", "justified", null].includes(entry.status)
        )
          throw userError("Situação de frequência inválida.");
        return { studentId: id(entry.studentId), status: entry.status };
      });
      if (new Set(entries.map((entry) => entry.studentId)).size !== entries.length)
        throw userError("Há alunos repetidos nesta confirmação.");
      const session = await tx.get(ref("attendanceSessions", sessionId));
      if (!session.exists()) throw userError("Chamada não encontrada.");
      const sessionData = session.data();
      if (lesson > sessionData.lessonCount)
        throw userError("A aula informada não pertence a esta chamada.");
      const c = await getClass(sessionData.classId);
      if (c.data().archived || c.data().deleted)
        throw userError("A turma desta chamada está arquivada.");
      const studentRefs = entries.map((entry) =>
        ref("students", entry.studentId),
      );
      const students = await Promise.all(studentRefs.map((student) => tx.get(student)));
      const recordRefs = await Promise.all(
        entries.map(async entry => resolveRecord("attendanceRecords", await attendanceKey(sessionId, lesson, entry.studentId))),
      );
      const existingRecords = await Promise.all(
        recordRefs.map((record) => tx.get(record)),
      );
      let updated = 0;
      let removed = 0;
      entries.forEach((entry, index) => {
        const student = students[index];
        if (
          !student.exists() ||
          !student.data().active ||
          student.data().classId !== c.id
        )
          throw userError("Aluno indisponível para registrar frequência.");
        const existing = existingRecords[index];
        if (existing.exists()) {
          if (existing.data().status === entry.status) return;
          auditAttendance(recordRefs[index], existing.data(), entry.status);
        }
        if (entry.status === null) {
          if (existing.exists()) {
            tx.delete(recordRefs[index]);
            removed++;
          }
          return;
        }
        tx.set(recordRefs[index], {
          sessionId,
          classId: c.id,
          date: sessionData.date,
          lesson,
          studentId: entry.studentId,
          studentName: existing.data()?.studentName || student.data().name,
          status: entry.status,
          recordedBy: uid,
          recordedAt: serverTimestamp(),
        });
        updated++;
      });
      return { updated, removed };
    }
    if (action === "importClasses") {
      admin();
      const snapshots = await Promise.all(classRows.map(row => tx.get(ref("classes", row.id))));
      let imported = 0;
      classRows.forEach((row, index) => {
        if (snapshots[index].exists() || existingClassKeys.has(classKey(row))) return;
        tx.set(ref("classes", row.id), {
          name: row.name, shift: row.shift, year: row.year, teacherIds: [],
          archived: false, activeExitCount: 0, lastExitId: null,
          deleted: false, deletedAt: null, deletedBy: null,
        });
        imported++;
      });
      return {imported, skipped: classRows.length - imported};
    }
    if (action === "saveClass") {
      admin();
      const name = text(p.name),
        shift = text(p.shift),
        year = Number(p.year);
      if (
        !["Manhã", "Tarde", "Noite", "Integral"].includes(shift) ||
        !Number.isInteger(year) ||
        year < 2000 ||
        year > 2100
      )
        throw userError("Turno ou ano inválido.");
      const teacherIds = Array.isArray(p.teacherIds)
        ? [...new Set(p.teacherIds.map(id))]
        : [];
      const target = p.id
        ? ref("classes", p.id)
        : doc(collection(db, root, "classes"));
      const old = await tx.get(target);
      if (p.id && !old.exists()) throw userError("Turma não encontrada.");
      tx.set(target, {
        name,
        shift,
        year,
        teacherIds,
        archived: old.data()?.archived ?? false,
        activeExitCount: old.data()?.activeExitCount ?? 0,
        lastExitId: old.data()?.lastExitId ?? null,
        deleted: old.data()?.deleted ?? false,
        deletedAt: old.data()?.deletedAt ?? null,
        deletedBy: old.data()?.deletedBy ?? null,
      });
      return { id: target.id };
    }
    if (action === "deleteClass" || action === "restoreClass") {
      admin();
      const c = await getClass(p.id);
      if (action === "deleteClass" && (c.data().activeExitCount || 0) > 0)
        throw userError("Registre os retornos antes de excluir a turma.");
      const deleted = action === "deleteClass";
      tx.update(c.ref, {
        deleted,
        archived: deleted,
        deletedAt: deleted ? serverTimestamp() : null,
        deletedBy: deleted ? uid : null,
      });
      return { ok: true };
    }
    if (action === "recordArrival") {
      const s = await tx.get(ref("students", p.studentId));
      if (!s.exists() || !s.data().active || s.data().activeExitId)
        throw userError("Aluno indisponível para registrar entrada.");
      const c = await getClass(s.data().classId);
      if (c.data().archived || c.data().deleted)
        throw userError("Selecione uma turma ativa.");
      const enteredAt = Number(p.enteredAt),
        reason = typeof p.reason === "string" ? p.reason.trim() : "";
      if (
        !Number.isFinite(enteredAt) ||
        enteredAt < new Date("2000-01-01").getTime() ||
        enteredAt > Date.now() ||
        reason.length > 100 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(p.date || "")
      )
        throw userError("Informe data e horário válidos, até o momento atual.");
      const day = dateKey(enteredAt);
      if (day !== p.date)
        throw userError("A data precisa corresponder ao horário de entrada.");
      const target = await resolveRecord("arrivals", await movementKey(c.id, s.id, day, reason));
      const previous = await tx.get(target);
      if (previous.exists())
        throw userError("Já existe uma entrada para este aluno nesta data e motivo.");
      await countCreation("arrivals", target.id);
      tx.set(target, {
        studentId: s.id,
        studentName: s.data().name,
        classId: c.id,
        className: c.data().name,
        enteredAt: Timestamp.fromMillis(enteredAt),
        date: p.date,
        reason,
        recordedBy: uid,
        recordedAt: serverTimestamp(),
      });
      return { id: target.id };
    }
    if (action === "recordDeparture") {
      const s = await tx.get(ref("students", p.studentId));
      if (!s.exists() || !s.data().active)
        throw userError("Aluno indisponível para registrar saída.");
      const c = await getClass(s.data().classId);
      if (c.data().archived || c.data().deleted)
        throw userError("Selecione uma turma ativa.");
      const departedAt = Number(p.departedAt),
        reason = typeof p.reason === "string" ? p.reason.trim() : "";
      if (
        !Number.isFinite(departedAt) ||
        departedAt < new Date("2000-01-01").getTime() ||
        departedAt > Date.now() ||
        !reason || reason.length > 100 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(p.date || "")
      )
        throw userError("Informe data e horário válidos, até o momento atual.");
      const day = dateKey(departedAt);
      if (day !== p.date)
        throw userError("A data precisa corresponder ao horário de saída.");
      const target = await resolveRecord("departures", await movementKey(c.id, s.id, day, reason, departedAt));
      const previous = await tx.get(target);
      if (previous.exists())
        throw userError("Já existe uma saída para este aluno neste horário e motivo.");
      await countCreation("departures", target.id);
      tx.set(target, {
        studentId: s.id,
        studentName: s.data().name,
        classId: c.id,
        className: c.data().name,
        departedAt: Timestamp.fromMillis(departedAt),
        date: p.date,
        reason,
        recordedBy: uid,
        recordedAt: serverTimestamp(),
      });
      return { id: target.id };
    }
    if (action === "archiveClass") {
      admin();
      const c = await getClass(p.id);
      if (p.archived && (c.data().activeExitCount || 0) > 0)
        throw userError("Registre os retornos antes de arquivar a turma.");
      tx.update(c.ref, { archived: !!p.archived });
      return { ok: true };
    }
    if (action === "importStudents") {
      admin();
      const c = await getClass(p.classId);
      if (c.data().archived) throw userError("Selecione uma turma ativa.");
      const docs = await Promise.all(
        importRows.map((row) => tx.get(ref("students", row.id))),
      );
      let imported = 0;
      docs.forEach((existing, index) => {
        if (existing.exists() || existingStudentKeys.has(nameKey(importRows[index].name))) return;
        tx.set(existing.ref, {
          name: importRows[index].name,
          classId: c.id,
          active: true,
          activeExitId: null,
        });
        imported++;
      });
      return { imported, skipped: importRows.length - imported };
    }
    if (action === "saveStudent") {
      admin();
      const name = text(p.name);
      const target = p.id
        ? ref("students", p.id)
        : doc(collection(db, root, "students"));
      const old = await tx.get(target);
      if (p.id && !old.exists()) throw userError("Aluno não encontrado.");
      const c = await getClass(p.classId ?? old.data()?.classId);
      if (c.data().archived) throw userError("Selecione uma turma ativa.");
      if (old.data()?.activeExitId)
        throw userError("Registre o retorno antes de editar o aluno.");
      tx.set(target, {
        name,
        classId: c.id,
        active: old.data()?.active ?? true,
        activeExitId: null,
      });
      return { id: target.id };
    }
    if (action === "archiveStudent") {
      admin();
      const s = await tx.get(ref("students", p.id));
      if (!s.exists()) throw userError("Aluno não encontrado.");
      if (s.data().activeExitId)
        throw userError("Registre o retorno antes de alterar a situação do aluno.");
      tx.update(s.ref, { active: !!p.active });
      return { ok: true };
    }
    if (action === "startExit") {
      if (!["bathroom", "water", "office", "snack"].includes(p.reason))
        throw userError("Motivo inválido.");
      const s = await tx.get(ref("students", p.studentId));
      if (!s.exists() || !s.data().active) throw userError("Aluno indisponível.");
      const c = await getClass(s.data().classId);
      if (c.data().archived) throw userError("Turma arquivada.");
      if (s.data().activeExitId)
        throw userError("Este aluno já está fora de sala.");
      const target = doc(collection(db, root, "exits"));
      tx.set(target, {
        studentId: s.id,
        studentName: s.data().name,
        classId: c.id,
        className: c.data().name,
        reason: p.reason,
        startedAt: serverTimestamp(),
        endedAt: null,
        cancelled: false,
        createdBy: uid,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
        lastAuditId: null,
      });
      tx.update(s.ref, { activeExitId: target.id });
      tx.update(c.ref, {
        activeExitCount: (c.data().activeExitCount || 0) + 1,
        lastExitId: target.id,
      });
      return { id: target.id };
    }
    if (["endExit", "correctExit", "cancelExit"].includes(action)) {
      const target = ref("exits", p.id);
      const snap = await tx.get(target);
      if (!snap.exists()) throw userError("Saída não encontrada.");
      const e = snap.data();
      const c = await getClass(e.classId);
      const s = await tx.get(ref("students", e.studentId));
      if (e.cancelled) throw userError("Esta saída foi cancelada.");
      let changes = { updatedBy: uid, updatedAt: serverTimestamp() },
        note = "Retorno registrado";
      if (action === "endExit") {
        if (e.endedAt !== null) throw userError("O retorno já foi registrado.");
        changes.endedAt = serverTimestamp();
      } else {
        admin();
        note = text(p.note, 500);
        if (action === "cancelExit") changes.cancelled = true;
        else {
          validateTimes(p.startedAt, p.endedAt);
          if (p.endedAt === null) throw userError("Informe o horário de retorno.");
          changes.startedAt = Timestamp.fromMillis(p.startedAt);
          changes.endedAt = Timestamp.fromMillis(p.endedAt);
        }
      }
      const audit = doc(collection(db, root, "exits", target.id, "audit"));
      changes.lastAuditId = audit.id;
      const after = { ...e, ...changes };
      tx.update(target, changes);
      if (e.endedAt === null) {
        if (s.data()?.activeExitId !== target.id)
          throw userError("A situação do aluno mudou. Atualize a página.");
        tx.update(s.ref, { activeExitId: null });
        tx.update(c.ref, {
          activeExitCount: c.data().activeExitCount - 1,
          lastExitId: target.id,
        });
      }
      tx.set(audit, {
        action,
        actorId: uid,
        actorName: actor.name,
        at: serverTimestamp(),
        note,
        before: e,
        after,
      });
      return { ok: true };
    }
    throw userError("Ação desconhecida.");
  });
}
