// Executar da pasta functions: node ../scripts/provision-user.mjs ...
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const [projectId, schoolId, schoolName, uid, name, role] =
  process.argv.slice(2);
if (
  !projectId ||
  !schoolId ||
  !schoolName ||
  !uid ||
  !name ||
  !["admin", "teacher"].includes(role)
) {
  console.error(
    'Uso: node scripts/provision-user.mjs PROJECT_ID SCHOOL_ID "Nome da escola" AUTH_UID "Nome da pessoa" admin|teacher',
  );
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), projectId });
await getAuth().getUser(uid);
const batch = getFirestore().batch();
batch.set(
  getFirestore().doc(`schools/${schoolId}`),
  { name: schoolName },
  { merge: true },
);
batch.set(getFirestore().doc(`users/${uid}`), {
  schoolId,
  name,
  role,
  active: true,
});
await batch.commit();
console.log(
  "Perfil provisionado. Vincule os professores às turmas no aplicativo.",
);
