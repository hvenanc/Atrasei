async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}
export function sessionKey(classId, date) {
  return digest(classId + "/" + date);
}
export function attendanceKey(sessionId, lesson, studentId) {
  return digest(sessionId + "/" + lesson + "/" + studentId);
}
export function movementKey(classId, studentId, date, reason, millis) {
  const time = millis === undefined ? "" : millis + "/";
  return digest(classId + "/" + studentId + "/" + date + "/" + time + reason.trim().replace(/\s+/gu, " ").toLowerCase());
}
