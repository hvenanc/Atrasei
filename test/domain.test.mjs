import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duration,
  formatDuration,
  filterArrivals,
  filterExits,
  report,
  validateTimes,
} from "../src/domain.mjs";
const base = {
  studentId: "a",
  studentName: "Ana",
  classId: "old-class",
  reason: "bathroom",
  startedAt: new Date("2026-10-20T12:00:00-03:00").getTime(),
  endedAt: null,
  cancelled: false,
};
test("filtros de atraso respeitam período, turma e aluno independentemente do motivo de saída", () => {
  const arrivals = [
    { date: "2026-10-20", classId: "a", studentId: "s1" },
    { date: "2026-10-21", classId: "a", studentId: "s2" },
    { date: "2026-10-22", classId: "b", studentId: "s1" },
  ];
  assert.deepEqual(
    filterArrivals(arrivals, {
      from: "2026-10-20",
      to: "2026-10-21",
      classId: "a",
      studentId: "s2",
    }),
    [arrivals[1]],
  );
  assert.equal(
    filterArrivals(arrivals, { from: "2026-10-23" }).length,
    0,
  );
});
test("saídas abertas são contadas sem inflar o tempo consolidado e canceladas são excluídas", () => {
  const rows = report([
    base,
    { ...base, endedAt: base.startedAt + 60000 },
    { ...base, cancelled: true, endedAt: base.startedAt + 999999 },
  ]);
  assert.equal(rows[0].time, 60000);
  assert.equal(rows[0].total, 2);
  assert.equal(rows[0].open, 1);
  assert.equal(rows[0].bathroom, 2);
});
test("saídas para lanche entram na categoria própria do relatório", () => {
  const rows = report([{ ...base, reason: "snack" }]);
  assert.equal(rows[0].snack, 1);
  assert.equal(rows[0].total, 1);
});
test("período inclui o último segundo do último dia e usa a turma histórica", () => {
  const last = {
    ...base,
    startedAt: new Date("2026-10-20T23:59:59.999-03:00").getTime(),
  };
  assert.equal(
    filterExits([last], {
      from: "2026-10-20",
      to: "2026-10-20",
      classId: "old-class",
    }).length,
    1,
  );
  assert.equal(filterExits([last], { classId: "new-class" }).length, 0);
  assert.equal(filterExits([last], { from: "2026-10-21" }).length, 0);
});
test("ordena por duração, quantidade e nome", () => {
  const b = {
    ...base,
    studentId: "b",
    studentName: "Bruno",
    endedAt: base.startedAt + 120000,
  };
  const rows = [base, { ...base, endedAt: base.startedAt + 60000 }, b];
  assert.equal(report(rows)[0].name, "Bruno");
  assert.equal(report(rows, "count")[0].name, "Ana");
  assert.equal(report(rows, "name")[0].name, "Ana");
});
test("duração persistente é derivada dos horários e permite mais de uma hora", () => {
  assert.equal(duration(1000, 61000), 60000);
  assert.equal(formatDuration(3661000), "1h 01min");
  assert.equal(formatDuration(72000), "01:12");
  assert.equal(duration(3000, 2000), 0);
});
test("correções rejeitam retorno anterior, horários futuros e valores inválidos", () => {
  assert.throws(() => validateTimes(100, 99, 1000));
  assert.throws(() => validateTimes(100, 1001, 1000));
  assert.throws(() => validateTimes(NaN, null, 1000));
  assert.doesNotThrow(() => validateTimes(100, 900, 1000));
});
