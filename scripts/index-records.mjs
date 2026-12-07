// Run during the write freeze imposed by the new rules, once per existing school.
import { createRequire } from "node:module";
import { sessionKey, attendanceKey, movementKey } from "../src/record-keys.mjs";
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const [projectId, schoolId, mode] = process.argv.slice(2);
if (!projectId || !schoolId || schoolId.includes("/") || (mode && mode !== "--apply"))
  throw Error("Uso: node scripts/index-records.mjs PROJECT_ID SCHOOL_ID [--apply]");
const db = getFirestore(initializeApp({ projectId }));
const school = db.collection("schools").doc(schoolId);
if (!(await school.get()).exists) throw Error("Escola não encontrada.");
const ready = school.collection("integrity").doc("ready");
if ((await ready.get()).exists) throw Error("Escola já indexada.");
const keys = {
  attendanceSessions: d => sessionKey(d.classId, d.date),
  attendanceRecords: d => attendanceKey(d.sessionId, d.lesson, d.studentId),
  arrivals: d => movementKey(d.classId, d.studentId, d.date, d.reason ?? d.lesson ?? ""),
  departures: d => movementKey(d.classId, d.studentId, d.date, d.reason, d.departedAt.toMillis()),
};
for (const [kind, key] of Object.entries(keys)) {
  const seen = new Map();
  for await (const row of school.collection(kind).stream()) {
    const logical = await key(row.data());
    if (seen.has(logical)) throw Error("Conflito em " + kind + ": " + seen.get(logical) + " e " + row.id);
    seen.set(logical, row.id);
    if (mode && row.id !== logical) {
      const alias = school.collection("recordAliases").doc(kind + "-" + logical);
      await db.runTransaction(async tx => {
        const old = await tx.get(alias);
        if (!old.exists) tx.create(alias, { recordId: row.id });
        else if (old.data().recordId !== row.id) throw Error("Alias em conflito: " + alias.path);
      });
    }
  }
  console.log(kind, seen.size);
}
if (mode) await ready.create({ version: 1 });
