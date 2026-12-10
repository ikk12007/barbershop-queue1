// Client-side checks that mirror the API's rules exactly (so a form that passes here is accepted there).
// Every validator returns '' when the value is fine, otherwise a translation KEY. Templates call t(key),
// so a message already on screen switches language together with the rest of the page.

/** Same pattern as the API and the database CHECK constraint. */
export const GMAIL_RE = /^[a-z0-9._%+-]+@gmail\.com$/i;
// \p{L} + \p{M}: Thai vowel and tone marks are combining marks.
export const NAME_RE = /^\p{L}[\p{L}\p{M}' .-]*$/u;

export function validateGmail(value) {
  const v = (value ?? '').trim();
  if (!v) return 'v.gmailRequired';
  if (v.length > 254 || !GMAIL_RE.test(v)) return 'v.gmailInvalid';
  return '';
}

export function validatePersonName(value) {
  const v = (value ?? '').trim();
  if (!v) return 'v.nameRequired';
  if (v.length > 60 || !NAME_RE.test(v)) return 'v.nameInvalid';
  return '';
}

/** The rules shown as a live checklist under the password field. */
export function passwordChecks(pw = '') {
  return [
    { key: 'length', ok: pw.length >= 8 },
    { key: 'letter', ok: /\p{L}/u.test(pw) },
    { key: 'digit', ok: /\d/.test(pw) },
  ];
}

export function validatePassword(pw = '') {
  if (!pw) return 'v.passwordRequired';
  // bcrypt only reads the first 72 BYTES, so the API refuses anything longer.
  if (new TextEncoder().encode(pw).length > 72) return 'v.passwordLong';
  const [length, letter, digit] = passwordChecks(pw);
  if (!length.ok) return 'v.passwordShort';
  if (!letter.ok || !digit.ok) return 'v.passwordNeeds';
  return '';
}

/** level: -1 empty, 0 weak, 1 fair, 2 good, 3 strong. */
export function passwordStrength(pw = '') {
  if (!pw) return { level: -1 };
  let points = 0;
  if (pw.length >= 8) points++;
  if (pw.length >= 12) points++;
  if (/\p{Ll}/u.test(pw) && /\p{Lu}/u.test(pw)) points++;
  if (/\d/.test(pw)) points++;
  if (/[^\p{L}\d]/u.test(pw)) points++;
  let level = points <= 2 ? 0 : points - 2; // 3 -> 1, 4 -> 2, 5 -> 3
  if (validatePassword(pw)) level = 0; // anything the API would reject counts as weak
  return { level };
}

export const validateLoginPassword = (pw = '') => (pw ? '' : 'v.passwordRequired');

const pad = (n) => String(n).padStart(2, '0');
/** Local calendar date as YYYY-MM-DD. */
export const localDateString = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** YYYY-MM-DD that is a real calendar date (no 31 Feb). */
export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateBirthDate(value, today = localDateString()) {
  if (!value) return 'v.birthRequired';
  if (!isCalendarDate(value) || value < '1900-01-01') return 'v.birthInvalid';
  if (value > today) return 'v.birthFuture';
  return '';
}

export function validateNationalId(value) {
  const v = (value ?? '').trim();
  if (!v) return 'v.nationalIdRequired';
  if (!/^\d{13}$/.test(v)) return 'v.nationalIdInvalid';
  return '';
}
