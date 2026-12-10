import { reactive } from 'vue';
import { isExpired } from '../utils/jwt';

/*
  Token storage.
  - Default: sessionStorage, so the token dies with the tab (right for a shared shop tablet).
  - "Keep me signed in": localStorage, still capped by the token's own expiry (12 h by default).
  - Falls back to memory when storage is blocked (private mode, tests).
  Trade-off: any JS-readable storage can be read by an XSS payload. The CSP shipped in frontend/nginx.conf
  (script-src 'self') is the main mitigation; httpOnly cookies would need a backend change.
*/
const KEY = 'barbershop.session';
const memory = {};

function area(kind) {
  try {
    const s = kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
    if (!s) return null;
    s.setItem('__probe', '1');
    s.removeItem('__probe');
    return s;
  } catch {
    return null;
  }
}

function readFrom(kind) {
  try {
    const s = area(kind);
    const raw = s ? s.getItem(KEY) : memory[kind];
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeTo(kind, value) {
  const raw = JSON.stringify(value);
  const s = area(kind);
  if (s) s.setItem(KEY, raw);
  else memory[kind] = raw;
}

function erase() {
  for (const kind of ['local', 'session']) {
    try { area(kind)?.removeItem(KEY); } catch { /* ignore */ }
    delete memory[kind];
  }
}

export const session = reactive({ token: null, user: null, keep: false });

/** keep = true persists across browser restarts; otherwise the session ends with the tab. */
export function setSession(token, user, keep = session.keep) {
  session.token = token;
  session.user = user;
  session.keep = !!keep;
  erase();
  writeTo(keep ? 'local' : 'session', { token, user });
}

export function clearSession() {
  session.token = null;
  session.user = null;
  session.keep = false;
  erase();
}

export const hasValidSession = () => !!session.token && !isExpired(session.token);

export function restoreSession() {
  for (const kind of ['session', 'local']) {
    const saved = readFrom(kind);
    if (saved?.token && !isExpired(saved.token)) {
      session.token = saved.token;
      session.user = saved.user ?? null;
      session.keep = kind === 'local';
      return;
    }
  }
  erase();
}

restoreSession();
