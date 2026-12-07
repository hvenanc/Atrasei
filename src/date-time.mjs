export const TIME_ZONE = 'America/Recife';
const parts = value => Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(new Date(value)).map(part => [part.type, part.value]));
export function dateKey(value = Date.now()) {
  const p = parts(value);
  return `${p.year}-${p.month}-${p.day}`;
}
export function formatDate(value) {
  const key = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : dateKey(value);
  return key.split('-').reverse().join('/');
}
export function formatTime(value) {
  const p = parts(value);
  return `${p.hour}:${p.minute}`;
}
export function formatDateTime(value = Date.now()) {
  return `${formatDate(value)} ${formatTime(value)}`;
}
export function parseDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return '';
  const [, day, month, year] = match;
  const key = `${year}-${month}-${day}`;
  const date = new Date(`${key}T12:00:00-03:00`);
  return Number.isFinite(date.getTime()) && dateKey(date) === key ? key : '';
}
export function parseDateTime(value) {
  const match = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}):(\d{2})$/.exec(value);
  if (!match) return NaN;
  const key = parseDate(match[1]);
  if (!key || Number(match[2]) > 23 || Number(match[3]) > 59) return NaN;
  // Prefer standard time when a historical clock change repeats a local hour.
  for (const offset of ["-03:00", "-02:00"]) {
    const instant = Date.parse(`${key}T${match[2]}:${match[3]}:00${offset}`);
    if (formatDateTime(instant) === value) return instant;
  }
  return NaN;
}

// Keep partial input editable; validation remains in parseDate/parseDateTime.
export function maskDateInput(value, withTime = false) {
  const digits = value.replace(/\D/g, '').slice(0, withTime ? 12 : 8);
  return digits.slice(0, 2)
    + (digits.length > 2 ? '/' + digits.slice(2, 4) : '')
    + (digits.length > 4 ? '/' + digits.slice(4, 8) : '')
    + (withTime && digits.length > 8 ? ' ' + digits.slice(8, 10) : '')
    + (withTime && digits.length > 10 ? ':' + digits.slice(10, 12) : '');
}
