import { userError } from "./errors.mjs";
export function duration(start, end) {
  return Math.max(0, end - start);
}
export function formatDuration(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  return h
    ? `${h}h ${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}min`
    : `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
// O período seleciona saídas pelo início, incluindo o último dia inteiro no fuso de Brasília (UTC−3).
export function filterExits(
  exits,
  { from = "", to = "", classId = "", studentId = "", reason = "" } = {},
) {
  const min = from ? new Date(`${from}T00:00:00-03:00`).getTime() : -Infinity;
  const max = to ? new Date(`${to}T23:59:59.999-03:00`).getTime() : Infinity;
  return exits.filter(
    (e) =>
      !e.cancelled &&
      e.startedAt >= min &&
      e.startedAt <= max &&
      (!classId || e.classId === classId) &&
      (!studentId || e.studentId === studentId) &&
      (!reason || e.reason === reason),
  );
}
export function filterArrivals(
  arrivals,
  { from = "", to = "", classId = "", studentId = "" } = {},
) {
  return arrivals.filter(
    (arrival) =>
      (!from || arrival.date >= from) &&
      (!to || arrival.date <= to) &&
      (!classId || arrival.classId === classId) &&
      (!studentId || arrival.studentId === studentId),
  );
}
export function report(exits, sort = "time") {
  const rows = new Map();
  for (const e of exits) {
    if (e.cancelled) continue;
    const r = rows.get(e.studentId) || {
      studentId: e.studentId,
      name: e.studentName,
      bathroom: 0,
      water: 0,
      office: 0,
      snack: 0,
      total: 0,
      time: 0,
      open: 0,
    };
    r[e.reason]++;
    r.total++;
    if (e.endedAt === null) r.open++;
    else r.time += duration(e.startedAt, e.endedAt);
    rows.set(e.studentId, r);
  }
  return [...rows.values()].sort((a, b) =>
    sort === "name"
      ? a.name.localeCompare(b.name, "pt-BR")
      : (sort === "count" ? b.total - a.total : b.time - a.time) ||
        a.name.localeCompare(b.name, "pt-BR"),
  );
}
export function validateTimes(startedAt, endedAt, now = Date.now()) {
  if (!Number.isFinite(startedAt) || startedAt > now || startedAt < 0)
    throw userError("Horário de saída inválido.");
  if (
    endedAt !== null &&
    (!Number.isFinite(endedAt) || endedAt < startedAt || endedAt > now)
  )
    throw userError("O retorno deve ocorrer entre a saída e o momento atual.");
}
