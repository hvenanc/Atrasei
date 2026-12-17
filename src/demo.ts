import { userError } from "./errors.mjs";
import { dateKey } from "./date-time.mjs";
import { validateClassBatch, classKey, classImportId } from "./class-csv.mjs";
import { nameKey, studentImportId } from "./student-csv.mjs";
import type { Data, Profile, Audit } from "./types";
export const demoProfile: Profile = {
  id: "demo-admin",
  name: "Marina Oliveira",
  schoolId: "demo",
  role: "admin",
  active: true,
};
const key = "presenca-demo-v1";
export function initialData(): Data {
  const now = Date.now();
  return {
    classes: [
      {
        id: "c1",
        name: "8º ano A",
        shift: "Manhã",
        year: Number(dateKey().slice(0, 4)),
        teacherIds: ["demo-admin"],
        archived: false,
      },
      {
        id: "c2",
        name: "8º ano B",
        shift: "Manhã",
        year: Number(dateKey().slice(0, 4)),
        teacherIds: ["demo-admin"],
        archived: false,
      },
      {
        id: "c3",
        name: "9º ano A",
        shift: "Tarde",
        year: Number(dateKey().slice(0, 4)),
        teacherIds: ["demo-admin"],
        archived: false,
      },
    ],
    students: [
      "Ana Souza",
      "Bruno Lima",
      "Carlos Santos",
      "Daniela Costa",
      "Eduardo Alves",
      "Fernanda Rocha",
      "Gabriel Martins",
      "Helena Ribeiro",
      "Isabela Ferreira",
      "João Pedro",
      "Laura Mendes",
      "Lucas Oliveira",
    ].map((name, i) => ({
      id: `s${i}`,
      name,
      classId: i < 6 ? "c1" : i < 9 ? "c2" : "c3",
      active: true,
      activeExitId: i === 0 ? "e0" : i === 7 ? "e1" : null,
    })),
    arrivals: [],
    departures: [],
    attendanceSessions: [],
    attendanceRecords: [],
    exits: [
      {
        id: "e0",
        studentId: "s0",
        studentName: "Ana Souza",
        classId: "c1",
        className: "8º ano A",
        reason: "bathroom",
        startedAt: now - 4 * 60000 - 12000,
        endedAt: null,
        cancelled: false,
        createdBy: "demo-admin",
      },
      {
        id: "e1",
        studentId: "s7",
        studentName: "Helena Ribeiro",
        classId: "c2",
        className: "8º ano B",
        reason: "water",
        startedAt: now - 12 * 60000,
        endedAt: null,
        cancelled: false,
        createdBy: "demo-admin",
      },
      ...[1, 2, 3, 4, 5, 6, 8, 9, 10, 11].map((i) => ({
        id: `history${i}`,
        studentId: `s${i}`,
        studentName: [
          "Ana Souza",
          "Bruno Lima",
          "Carlos Santos",
          "Daniela Costa",
          "Eduardo Alves",
          "Fernanda Rocha",
          "Gabriel Martins",
          "Helena Ribeiro",
          "Isabela Ferreira",
          "João Pedro",
          "Laura Mendes",
          "Lucas Oliveira",
        ][i],
        classId: i < 6 ? "c1" : i < 9 ? "c2" : "c3",
        className: i < 6 ? "8º ano A" : i < 9 ? "8º ano B" : "9º ano A",
        reason: (i % 3 === 0
          ? "office"
          : i % 2 === 0
            ? "water"
            : "bathroom") as "office" | "water" | "bathroom",
        startedAt: now - (i + 1) * 3600000,
        endedAt: now - (i + 1) * 3600000 + (i + 2) * 60000,
        cancelled: false,
        createdBy: "demo-admin",
      })),
    ],
  };
}
export function loadDemo(): Data {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        attendanceSessions: [],
        attendanceRecords: [],
        departures: [],
        ...parsed,
        arrivals: (parsed.arrivals || []).map(({ lesson, ...arrival }: { lesson?: string; reason?: string }) => ({ ...arrival, reason: arrival.reason ?? lesson ?? "" })),
      };
    }
    const data = initialData();
    localStorage.setItem(key, JSON.stringify(data));
    return data;
  } catch {
    return initialData();
  }
}
export async function demoAction(action: string, p: Record<string, any>) {
  const execute = async () => {
    const d = loadDemo();
    let result: { id?: string; imported?: number; skipped?: number } = {};
    const uuid = () => crypto.randomUUID();
    const now = Date.now();
    const student = () => {
      const s = d.students.find((s) => s.id === (p.studentId || p.id));
      if (!s) throw userError("Aluno não encontrado.");
      return s;
    };
    if (action === "startAttendance") {
      const c = d.classes.find((c) => c.id === p.classId);
      if (!c || c.archived || c.deleted)
        throw userError("Selecione uma turma ativa.");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
        !Number.isInteger(p.lessonCount) ||
        p.lessonCount < 1 ||
        p.lessonCount > 20
      )
        throw userError("Informe uma data e um número de 1 a 20 aulas.");
      const id = await studentImportId(
        c.id,
        JSON.stringify(["attendance", p.date]),
      );
      const current = d.attendanceSessions.find((session) => session.id === id);
      if (current) {
        if (current.lessonCount !== p.lessonCount)
          throw userError(
            `Já existe uma chamada com ${current.lessonCount} aulas nesta data.`,
          );
        return { id };
      }
      d.attendanceSessions.push({
        id,
        classId: c.id,
        className: c.name,
        date: p.date,
        lessonCount: p.lessonCount,
        createdBy: "demo-admin",
        createdAt: now,
      });
    }
    if (action === "setAttendance") {
      const session = d.attendanceSessions.find((s) => s.id === p.sessionId);
      const s = d.students.find((s) => s.id === p.studentId);
      if (!session || !s || !s.active || s.classId !== session.classId)
        throw userError("Aluno ou chamada indisponível.");
      if (
        !Number.isInteger(p.lesson) ||
        p.lesson < 1 ||
        p.lesson > session.lessonCount ||
        !["present", "absent", "justified"].includes(p.status)
      )
        throw userError("Aula ou situação de frequência inválida.");
      const id = await studentImportId(
        session.classId,
        JSON.stringify([session.id, p.lesson, s.id]),
      );
      const existing = d.attendanceRecords.find((record) => record.id === id);
      if (existing) {
        existing.status = p.status;
        existing.recordedAt = now;
      } else {
        d.attendanceRecords.push({
          id,
          sessionId: session.id,
          classId: session.classId,
          date: session.date,
          lesson: p.lesson,
          studentId: s.id,
          studentName: s.name,
          status: p.status,
          recordedBy: "demo-admin",
          recordedAt: now,
        });
      }
    }
    if (action === "setAttendanceBatch") {
      const session = d.attendanceSessions.find((s) => s.id === p.sessionId);
      const entries = p.entries;
      if (
        !session ||
        !Number.isInteger(p.lesson) ||
        p.lesson < 1 ||
        p.lesson > session.lessonCount ||
        !Array.isArray(entries) ||
        entries.length < 1 ||
        entries.length > 200
      )
        throw userError("Chamada ou lista de frequências inválida.");
      if (new Set(entries.map((entry) => entry.studentId)).size !== entries.length)
        throw userError("Há alunos repetidos nesta confirmação.");
      for (const entry of entries) {
        const s = d.students.find((student) => student.id === entry.studentId);
        if (!s || !s.active || s.classId !== session.classId)
          throw userError("Aluno indisponível para registrar frequência.");
        if (!["present", "absent", "justified", null].includes(entry.status))
          throw userError("Situação de frequência inválida.");
      }
      for (const entry of entries) {
        const id = await studentImportId(
          session.classId,
          JSON.stringify([session.id, p.lesson, entry.studentId]),
        );
        const recordIndex = d.attendanceRecords.findIndex(
          (record) => record.id === id,
        );
        if (entry.status === null) {
          if (recordIndex >= 0) d.attendanceRecords.splice(recordIndex, 1);
          continue;
        }
        const s = d.students.find((student) => student.id === entry.studentId)!;
        if (recordIndex >= 0) {
          d.attendanceRecords[recordIndex].status = entry.status;
          d.attendanceRecords[recordIndex].recordedAt = now;
        } else {
          d.attendanceRecords.push({
            id,
            sessionId: session.id,
            classId: session.classId,
            date: session.date,
            lesson: p.lesson,
            studentId: s.id,
            studentName: s.name,
            status: entry.status,
            recordedBy: "demo-admin",
            recordedAt: now,
          });
        }
      }
    }
    if (action === "deleteClass" || action === "restoreClass") {
      const c = d.classes.find((c) => c.id === p.id);
      if (!c) throw userError("Turma não encontrada.");
      if (
        action === "deleteClass" &&
        d.exits.some(
          (e) => e.classId === c.id && !e.cancelled && e.endedAt === null,
        )
      )
        throw userError("Registre os retornos antes de excluir a turma.");
      c.deleted = action === "deleteClass";
      c.archived = action === "deleteClass";
    }
    if (action === "recordArrival") {
      const s = student(),
        c = d.classes.find((c) => c.id === s.classId)!;
      if (!s.active || s.activeExitId || c.archived || c.deleted)
        throw userError("Aluno ou turma indisponível para registrar entrada.");
      if (!Number.isFinite(p.enteredAt) || p.enteredAt > Date.now() || dateKey(p.enteredAt) !== p.date)
        throw userError(
          "Informe um horário de entrada válido, até o momento atual.",
        );
      if (
        d.arrivals.some(
          (a) =>
            a.studentId === s.id &&
            a.classId === c.id &&
            a.date === p.date &&
            a.reason.toLocaleLowerCase() ===
              p.reason.trim().toLocaleLowerCase(),
        )
      )
        throw userError("Já existe uma entrada para este aluno nesta data e motivo.");
      result = {id: uuid()};
      d.arrivals.push({
        id: result.id!,
        studentId: s.id,
        studentName: s.name,
        classId: c.id,
        className: c.name,
        enteredAt: p.enteredAt,
        date: p.date,
        reason: p.reason.trim(),
        recordedBy: "demo-admin",
        recordedAt: now,
      });
    }
    if (action === "recordDeparture") {
      const s = student(),
        c = d.classes.find((c) => c.id === s.classId)!;
      if (!s.active || c.archived || c.deleted)
        throw userError("Aluno ou turma indisponível para registrar saída.");
      if (!p.reason?.trim() || p.reason.trim().length > 100 || !Number.isFinite(p.departedAt) || p.departedAt < new Date("2000-01-01").getTime() || p.departedAt > Date.now() || dateKey(p.departedAt) !== p.date)
        throw userError(
          "Informe um horário de saída válido, até o momento atual.",
        );
      if (
        d.departures.some(
          (a) =>
            a.studentId === s.id &&
            a.classId === c.id &&
            a.date === p.date &&
            a.departedAt === p.departedAt &&
            a.reason.toLocaleLowerCase() ===
              p.reason.trim().toLocaleLowerCase(),
        )
      )
        throw userError("Já existe uma saída para este aluno neste horário e motivo.");
      result = {id: uuid()};
      d.departures.push({
        id: result.id!,
        studentId: s.id,
        studentName: s.name,
        classId: c.id,
        className: c.name,
        departedAt: p.departedAt,
        date: p.date,
        reason: p.reason.trim(),
        recordedBy: "demo-admin",
        recordedAt: now,
      });
    }
    if (action === "importClasses") {
      const rows = validateClassBatch(p.classes);
      const existing = new Set(d.classes.map(classKey));
      let imported = 0;
      for (const row of rows) {
        if (existing.has(classKey(row))) continue;
        d.classes.push({...row, id: await classImportId(row), teacherIds: [], archived: false});
        existing.add(classKey(row));
        imported++;
      }
      result = {imported, skipped: rows.length - imported};
    }
    if (action === "saveClass") {
      if (p.id) {
        const c = d.classes.find((c) => c.id === p.id)!;
        Object.assign(c, p);
      } else d.classes.push({ ...p, id: uuid(), archived: false } as any);
    }
    if (action === "archiveClass") {
      if (
        p.archived &&
        d.exits.some(
          (e) => e.classId === p.id && !e.cancelled && e.endedAt === null,
        )
      )
        throw userError("Registre os retornos antes de arquivar.");
      d.classes.find((c) => c.id === p.id)!.archived = p.archived;
    }
    if (action === "importStudents") {
      const c = d.classes.find((c) => c.id === p.classId);
      if (!c || c.archived) throw userError("Selecione uma turma ativa.");
      const existing = new Set(
        d.students
          .filter((s) => s.classId === p.classId)
          .map((s) => nameKey(s.name)),
      );
      let imported = 0;
      for (const name of p.names as string[]) {
        if (existing.has(nameKey(name))) continue;
        d.students.push({
          id: uuid(),
          name,
          classId: p.classId,
          active: true,
          activeExitId: null,
        });
        existing.add(nameKey(name));
        imported++;
      }
      result = { imported, skipped: p.names.length - imported };
    }
    if (action === "saveStudent") {
      if (p.id) {
        const s = student();
        if (s.activeExitId) throw userError("Registre o retorno antes de editar.");
        Object.assign(s, p);
      } else
        d.students.push({
          ...p,
          id: uuid(),
          active: true,
          activeExitId: null,
        } as any);
    }
    if (action === "archiveStudent") {
      const s = student();
      if (s.activeExitId) throw userError("Registre o retorno antes de alterar a situação do aluno.");
      s.active = p.active;
    }
    if (action === "startExit") {
      const s = student();
      if (s.activeExitId) throw userError("Este aluno já está fora de sala.");
      const c = d.classes.find((c) => c.id === s.classId)!;
      if (!s.active || c.archived) throw userError("Aluno ou turma arquivados.");
      const eid = uuid();
      s.activeExitId = eid;
      d.exits.push({
        id: eid,
        studentId: s.id,
        studentName: s.name,
        classId: c.id,
        className: c.name,
        reason: p.reason,
        startedAt: now,
        endedAt: null,
        cancelled: false,
        createdBy: "demo-admin",
      });
    }
    if (["endExit", "correctExit", "cancelExit"].includes(action)) {
      const e = d.exits.find((e) => e.id === p.id)!;
      if (e.cancelled) throw userError("Saída cancelada.");
      const before = { ...e };
      if (action === "endExit") {
        if (e.endedAt !== null) throw userError("Retorno já registrado.");
        e.endedAt = now;
      }
      if (action === "correctExit") {
        if (
          !Number.isFinite(p.startedAt) ||
          !Number.isFinite(p.endedAt) ||
          p.startedAt < 0 ||
          p.endedAt < p.startedAt ||
          p.endedAt > now
        )
          throw userError("Confira os horários informados.");
        e.startedAt = p.startedAt;
        e.endedAt = p.endedAt;
      }
      if (action === "cancelExit") e.cancelled = true;
      const s = d.students.find((s) => s.id === e.studentId);
      if (s?.activeExitId === e.id) s.activeExitId = null;
      const audit: Audit = {
        id: uuid(),
        action,
        actorId: "demo-admin",
        actorName: demoProfile.name,
        at: now,
        note: p.note || "Retorno registrado",
        before,
        after: { ...e },
      };
      const audits = JSON.parse(localStorage.getItem("presenca-audit") || "{}");
      audits[e.id] = [...(audits[e.id] || []), audit];
      localStorage.setItem("presenca-audit", JSON.stringify(audits));
    }
    localStorage.setItem(key, JSON.stringify(d));
    window.dispatchEvent(new Event("demo-change"));
    return result;
  };
  // Web Locks serializa alterações entre abas na demonstração local.
  if (navigator.locks)
    return await navigator.locks.request("presenca-demo", execute);
  else return execute();
}
