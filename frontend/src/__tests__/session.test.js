import { describe, it, expect, beforeEach } from 'vitest';
import { session, setSession, clearSession, restoreSession, hasValidSession } from '../stores/session';

function makeToken(expOffsetSec) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expOffsetSec;
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 1, role: 'customer', exp })}.sig`;
}

describe('session store', () => {
  beforeEach(() => {
    clearSession();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('stores token in sessionStorage when keep is false', () => {
    const token = makeToken(3600);
    setSession(token, { id: 1, role: 'customer' }, false);
    expect(sessionStorage.getItem('barbershop.session')).toContain(token);
    expect(localStorage.getItem('barbershop.session')).toBeNull();
    expect(hasValidSession()).toBe(true);
  });

  it('stores token in localStorage when keep is true', () => {
    const token = makeToken(3600);
    setSession(token, { id: 1, role: 'customer' }, true);
    expect(localStorage.getItem('barbershop.session')).toContain(token);
    expect(sessionStorage.getItem('barbershop.session')).toBeNull();
  });

  it('does not restore an expired token', () => {
    const expired = makeToken(-60);
    localStorage.setItem('barbershop.session', JSON.stringify({ token: expired, user: { id: 1 } }));
    session.token = null;
    session.user = null;
    restoreSession();
    expect(session.token).toBeNull();
    expect(localStorage.getItem('barbershop.session')).toBeNull();
  });
});
