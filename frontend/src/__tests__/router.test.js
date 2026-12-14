import { describe, it, expect, beforeEach } from 'vitest';
import { authGuard } from '../router';
import { setSession, clearSession } from '../stores/session';

function makeToken(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...payload })}.sig`;
}

describe('router authGuard', () => {
  beforeEach(() => clearSession());

  it('redirects unauthenticated users to login with redirect query', () => {
    const res = authGuard({ fullPath: '/radar', meta: { requiresAuth: true, roles: ['customer'] } });
    expect(res).toEqual({ name: 'login', query: { redirect: '/radar' } });
  });

  it('blocks customers from opening /barber and sends them to /radar', () => {
    setSession(makeToken({ sub: 1, role: 'customer' }), { id: 1, role: 'customer' }, false);
    const res = authGuard({ fullPath: '/barber', meta: { requiresAuth: true, roles: ['barber'] } });
    expect(res).toBe('/radar');
  });

  it('redirects signed-in users away from guestOnly /login to their home', () => {
    setSession(makeToken({ sub: 2, role: 'barber' }), { id: 2, role: 'barber' }, false);
    const res = authGuard({ fullPath: '/login', meta: { guestOnly: true } });
    expect(res).toBe('/barber');
  });

  it('allows matching role to proceed', () => {
    setSession(makeToken({ sub: 3, role: 'admin' }), { id: 3, role: 'admin' }, false);
    const res = authGuard({ fullPath: '/admin', meta: { requiresAuth: true, roles: ['admin'] } });
    expect(res).toBe(true);
  });

  it('allows unauthenticated access to public /display TV queue board', () => {
    const res = authGuard({ fullPath: '/display', meta: { fullscreen: true } });
    expect(res).toBe(true);
  });
});
