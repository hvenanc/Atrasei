import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, ClipboardList, LoaderCircle, Trash2, X } from "lucide-react";
import type { AttendanceStatus, Data } from "./types";
import { friendly, type useSchool } from "./useSchool";

function Empty({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
type AttendanceDraftStatus = AttendanceStatus | "unmarked";
const attendanceCellKey = (
  sessionId: string,
  lesson: number,
  studentId: string,
) => JSON.stringify([sessionId, lesson, studentId]);

type Props = {
  data: Data;
  school: Pick<ReturnType<typeof useSchool>, "action" | "attendanceLoading">;
  attendanceClassId: string;
  setAttendanceClassId: (value: string) => void;
  attendanceDate: string;
  setAttendanceDate: (value: string) => void;
};
export default function Attendance({
  data,
  school,
  attendanceClassId,
  setAttendanceClassId,
  attendanceDate,
  setAttendanceDate,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [justification, setJustification] = useState("");
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [attendanceLessonCount, setAttendanceLessonCount] = useState(1),
    [attendanceDraft, setAttendanceDraft] = useState<
      Record<string, AttendanceDraftStatus>
    >({}),
    [attendanceConfirmed, setAttendanceConfirmed] = useState<
      Record<string, AttendanceDraftStatus>
    >({}),
    [attendanceSaving, setAttendanceSaving] = useState(false);
  const attendanceSession = data.attendanceSessions.find(
    (session) =>
      session.classId === attendanceClassId && session.date === attendanceDate,
  );
  const attendanceStudents = data.students
    .filter(
      (student) => student.classId === attendanceClassId && student.active,
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const attendanceRecords = useMemo(
    () =>
      new Map(
        data.attendanceRecords
          .filter((record) => record.sessionId === attendanceSession?.id)
          .map((record) => [
            `${record.lesson}:${record.studentId}`,
            record.status,
          ]),
      ),
    [data.attendanceRecords, attendanceSession?.id],
  );
  const attendanceLessons = attendanceSession
    ? Array.from(
        { length: attendanceSession.lessonCount },
        (_, index) => index + 1,
      )
    : [];
  const attendanceDirty = attendanceSession
    ? Object.entries(attendanceDraft).flatMap(([key, status]) => {
        const [sessionId, lessonValue, studentId] = JSON.parse(key) as [
          string,
          number,
          string,
        ];
        if (sessionId !== attendanceSession.id) return [];
        const current = attendanceRecords.get(`${lessonValue}:${studentId}`);
        const next = status === "unmarked" ? undefined : status;
        if (current === next) return [];
        return [{ key, lesson: lessonValue, studentId, status }];
      })
    : [];
  const correcting = attendanceDirty.some((entry) =>
    attendanceRecords.has(`${entry.lesson}:${entry.studentId}`),
  );
  useEffect(() => {
    setJustification("");
    setNotice("");
    setFailure("");
  }, [attendanceClassId, attendanceDate]);
  useEffect(() => {
    setAttendanceConfirmed((confirmed) =>
      Object.fromEntries(
        Object.entries(confirmed).filter(([key, status]) => {
          const [sessionId, lesson, studentId] = JSON.parse(key) as [
            string,
            number,
            string,
          ];
          if (sessionId !== attendanceSession?.id) return false;
          const expected = status === "unmarked" ? undefined : status;
          return attendanceRecords.get(`${lesson}:${studentId}`) !== expected;
        }),
      ),
    );
  }, [attendanceRecords, attendanceSession?.id]);
  const startAttendance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFailure("");
    try {
      await school.action("startAttendance", {
        classId: attendanceClassId,
        date: attendanceDate,
        lessonCount: attendanceLessonCount,
      });
      setNotice(
        "Frequência iniciada. Marque as aulas e confirme os registros.",
      );
    } catch (error) {
      setFailure(friendly(error));
    } finally {
      setBusy(false);
    }
  };
  const stageAttendance = (
    studentId: string,
    lesson: number,
    status: AttendanceDraftStatus,
  ) => {
    if (!attendanceSession) return;
    const key = attendanceCellKey(attendanceSession.id, lesson, studentId);
    setAttendanceDraft((draft) => ({ ...draft, [key]: status }));
    setAttendanceConfirmed((confirmed) => {
      const next = { ...confirmed };
      delete next[key];
      return next;
    });
    setFailure("");
    setNotice(
      "Alteração pendente. Clique em “Confirmar frequência” para salvar.",
    );
  };
  const markAttendanceForAll = (status: AttendanceStatus) => {
    if (!attendanceSession) return;
    setFailure("");
    const draft: Record<string, AttendanceDraftStatus> = {};
    for (const lesson of attendanceLessons)
      for (const student of attendanceStudents)
        draft[attendanceCellKey(attendanceSession.id, lesson, student.id)] =
          status;
    setAttendanceDraft((current) => ({ ...current, ...draft }));
    setNotice(
      `Todos marcados como ${status === "present" ? "presentes" : "faltas"} nas ${attendanceLessons.length} aulas. Confirme para salvar.`,
    );
  };
  const clearAttendanceForAll = () => {
    if (!attendanceSession) return;
    const draft: Record<string, AttendanceDraftStatus> = {};
    for (const lesson of attendanceLessons)
      for (const student of attendanceStudents)
        draft[attendanceCellKey(attendanceSession.id, lesson, student.id)] =
          "unmarked";
    setAttendanceDraft((current) => ({ ...current, ...draft }));
    setNotice(
      "Frequências limpas no rascunho. Confirme para excluir os registros.",
    );
  };
  const confirmAttendance = async () => {
    if (!attendanceSession || !attendanceDirty.length) return;
    setAttendanceSaving(true);
    setFailure("");
    const grouped = new Map<number, (typeof attendanceDirty)[number][]>();
    for (const entry of attendanceDirty) {
      const group = grouped.get(entry.lesson) || [];
      group.push(entry);
      grouped.set(entry.lesson, group);
    }
    let saved = 0;
    let failed = 0;
    let firstError: unknown;
    try {
      for (const [lesson, entries] of grouped) {
        for (let start = 0; start < entries.length; start += 2) {
          // Keep audited updates within the Firestore rules transaction read budget.
          const chunk = entries.slice(start, start + 2);
          try {
            await school.action("setAttendanceBatch", {
              sessionId: attendanceSession.id,
              lesson,
              justification: justification.trim(),
              entries: chunk.map((entry) => ({
                studentId: entry.studentId,
                status: entry.status === "unmarked" ? null : entry.status,
              })),
            });
            saved += chunk.length;
            setAttendanceConfirmed((confirmed) => ({
              ...confirmed,
              ...Object.fromEntries(
                chunk.map((entry) => [entry.key, entry.status]),
              ),
            }));
            setAttendanceDraft((draft) => {
              const next = { ...draft };
              chunk.forEach((entry) => delete next[entry.key]);
              return next;
            });
          } catch (error) {
            failed += chunk.length;
            firstError ||= error;
          }
        }
      }
      if (failed)
        setFailure(
          `${friendly(firstError)} ${saved} frequência(s) confirmada(s); ${failed} não foram salvas. Tente confirmar novamente.`,
        );
      else {
        setJustification("");
        setNotice(`${saved} frequência(s) confirmada(s) com sucesso.`);
      }
    } finally {
      setAttendanceSaving(false);
    }
  };
  return (
    <div className="attendance">
      {failure && (
        <p role="alert" className="action-error">
          {failure}
        </p>
      )}
      <div role="status" className="action-notice">
        {notice}
      </div>
      <section className="results attendance-setup">
        <form onSubmit={startAttendance}>
          <label>
            Turma
            <select
              required
              disabled={attendanceSaving || busy}
              value={attendanceClassId}
              onChange={(event) => setAttendanceClassId(event.target.value)}
            >
              <option value="" disabled>
                Selecione uma turma
              </option>
              {data.classes
                .filter((c) => !c.archived && !c.deleted)
                .map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>
                    {classroom.name} · {classroom.shift} · {classroom.year}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Data
            <input
              type="date"
              required
              disabled={attendanceSaving || busy}
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
            />
          </label>
          <label>
            Número de aulas
            <input
              type="number"
              min={1}
              max={20}
              required
              value={attendanceSession?.lessonCount ?? attendanceLessonCount}
              disabled={!!attendanceSession}
              onChange={(event) =>
                setAttendanceLessonCount(Number(event.target.value))
              }
            />
          </label>
          <button
            className="primary"
            type="submit"
            disabled={
              school.attendanceLoading ||
              busy ||
              !attendanceClassId ||
              !attendanceStudents.length ||
              !!attendanceSession
            }
          >
            <ClipboardList size={17} />
            {attendanceSession ? "Chamada iniciada" : "Iniciar frequência"}
          </button>
        </form>
        {attendanceSession && (
          <p className="form-help">
            Chamada de {attendanceSession.lessonCount} aulas iniciada para{" "}
            {new Date(`${attendanceSession.date}T00:00:00`).toLocaleDateString(
              "pt-BR",
            )}
            . Marque as frequências e confirme para salvar.
          </p>
        )}
      </section>
      {school.attendanceLoading ? (
        <p role="status">Carregando frequência…</p>
      ) : attendanceSession ? (
        <section className="results attendance-panel">
          <div className="results-header">
            <div>
              <h2>
                {data.classes.find(
                  (classroom) => classroom.id === attendanceSession.classId,
                )?.name || attendanceSession.className}
              </h2>
              <p>
                {attendanceStudents.length} alunos ·{" "}
                {attendanceSession.lessonCount} aulas no dia
              </p>
            </div>
            <span className="status in">
              {new Date(
                `${attendanceSession.date}T00:00:00`,
              ).toLocaleDateString("pt-BR")}
            </span>
          </div>
          <div className="attendance-legend" aria-label="Status de frequência">
            <span>
              <i className="present">P</i> Presente
            </span>
            <span>
              <i className="absent">F</i> Falta
            </span>
            <span>
              <i className="justified">J</i> Justificado
            </span>
            <span>
              <i className="unmarked">—</i> Frequência não informada
            </span>
          </div>
          <div className="attendance-list-heading">
            <div>
              <h3>Frequência do dia</h3>
              <p>As alterações ficam em rascunho até serem confirmadas.</p>
            </div>
            <div className="attendance-bulk-actions">
              <button
                type="button"
                className="quiet attendance-clear-action"
                disabled={attendanceSaving || !attendanceStudents.length}
                onClick={clearAttendanceForAll}
              >
                <Trash2 size={16} /> Limpar frequências
              </button>
              <button
                type="button"
                className="quiet"
                disabled={attendanceSaving || !attendanceStudents.length}
                onClick={() => markAttendanceForAll("present")}
              >
                <Check size={16} /> Inserir presença para todos
              </button>
              <button
                type="button"
                className="quiet attendance-absent-action"
                disabled={attendanceSaving || !attendanceStudents.length}
                onClick={() => markAttendanceForAll("absent")}
              >
                <X size={16} /> Inserir falta para todos
              </button>
              <button
                type="button"
                className="primary attendance-confirm-action"
                disabled={
                  attendanceSaving ||
                  !attendanceDirty.length ||
                  (correcting && !justification.trim())
                }
                onClick={confirmAttendance}
              >
                {attendanceSaving ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <Check size={16} />
                )}
                {attendanceSaving
                  ? "Salvando frequência…"
                  : `Confirmar frequência${attendanceDirty.length ? ` (${attendanceDirty.length})` : ""}`}
              </button>
            </div>
          </div>
          {correcting && (
            <label className="attendance-reason">
              Motivo da correção
              <input
                maxLength={300}
                required
                value={justification}
                disabled={attendanceSaving}
                onChange={(event) => setJustification(event.target.value)}
              />
            </label>
          )}
          {attendanceStudents.length ? (
            <div className="table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th>Aluno</th>
                    {attendanceLessons.map((lesson) => (
                      <th key={lesson}>
                        <span>{`Aula ${lesson}`}</span>
                        <small>
                          {new Date(
                            `${attendanceSession.date}T00:00:00`,
                          ).toLocaleDateString("pt-BR")}
                        </small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {attendanceStudents.map((student) => {
                    return (
                      <tr key={student.id}>
                        <td>
                          <div className="person">
                            <strong>{student.name}</strong>
                          </div>
                        </td>
                        {attendanceLessons.map((lesson) => {
                          const key = attendanceCellKey(
                            attendanceSession.id,
                            lesson,
                            student.id,
                          );
                          const savedKey = `${lesson}:${student.id}`;
                          const display =
                            attendanceDraft[key] ??
                            attendanceConfirmed[key] ??
                            attendanceRecords.get(savedKey) ??
                            "";
                          const displayedStatus = display || "unmarked";
                          const statuses: {
                            status: AttendanceDraftStatus;
                            label: string;
                            symbol: string;
                          }[] = [
                            {
                              status: "present",
                              label: "Presente",
                              symbol: "P",
                            },
                            {
                              status: "absent",
                              label: "Falta",
                              symbol: "F",
                            },
                            {
                              status: "justified",
                              label: "Justificado",
                              symbol: "J",
                            },
                            {
                              status: "unmarked",
                              label: "Frequência não informada",
                              symbol: "–",
                            },
                          ];
                          return (
                            <td key={lesson}>
                              <div
                                className="attendance-status-options"
                                role="group"
                                aria-label={`Frequência de ${student.name} na aula ${lesson}`}
                              >
                                {statuses.map(({ status, label, symbol }) => (
                                  <button
                                    key={status}
                                    type="button"
                                    className={`attendance-status-icon ${status}${displayedStatus === status ? " selected" : ""}`}
                                    aria-label={`${label} — ${student.name}, aula ${lesson}`}
                                    aria-pressed={displayedStatus === status}
                                    title={label}
                                    disabled={attendanceSaving}
                                    onClick={() =>
                                      stageAttendance(
                                        student.id,
                                        lesson,
                                        status,
                                      )
                                    }
                                  >
                                    {symbol}
                                  </button>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="Nenhum aluno ativo nesta turma"
              description="Adicione ou restaure alunos para registrar a frequência."
            />
          )}
        </section>
      ) : (
        <section className="results">
          <Empty
            title={
              attendanceClassId
                ? "Frequência ainda não iniciada"
                : "Selecione uma turma"
            }
            description={
              attendanceClassId
                ? "Escolha a data e o número de aulas para abrir a chamada."
                : "Escolha uma turma ativa para iniciar a chamada."
            }
          />
        </section>
      )}
    </div>
  );
}
