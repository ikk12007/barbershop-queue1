import { describe, it, expect, vi, beforeEach } from 'vitest';
import { http, ApiError, setUnauthorizedHandler } from '../api/http';
import { setSession, clearSession, session } from '../stores/session';
import { toast, useToast } from '../composables/useToast';

function makeToken(expOffsetSec = 3600) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expOffsetSec;
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 1, role: 'customer', exp })}.sig`;
}

describe('http client interceptors', () => {
  beforeEach(() => {
    clearSession();
    toast.clear();
    setUnauthorizedHandler(null);
  });

  it('attaches Bearer token on authenticated requests', async () => {
    const token = makeToken();
    setSession(token, { id: 1, role: 'customer' }, false);

    let capturedAuth = '';
    const adapter = vi.fn(async (config) => {
      capturedAuth = config.headers?.Authorization || '';
      return { data: { data: { ok: true } }, status: 200, statusText: 'OK', headers: {}, config };
    });

    await http.get('/auth/me', { adapter });
    expect(capturedAuth).toBe(`Bearer ${token}`);
  });

  it('clears session and calls unauthorized handler on 401', async () => {
    setSession(makeToken(), { id: 1, role: 'customer' }, false);
    const onUnauth = vi.fn();
    setUnauthorizedHandler(onUnauth);

    const adapter = vi.fn(async (config) => {
      const err = new Error('Unauthorized');
      err.config = config;
      err.response = { status: 401, data: { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } } };
      throw err;
    });

    await expect(http.get('/bookings/active', { adapter })).rejects.toBeInstanceOf(ApiError);
    expect(session.token).toBeNull();
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });

  it('suppresses toast when silent: true and shows warning toast on 409 otherwise', async () => {
    const { toasts } = useToast();
    const adapter = vi.fn(async (config) => {
      const err = new Error('Conflict');
      err.config = config;
      err.response = { status: 409, data: { error: { code: 'CHAIR_BUSY', message: 'Busy' } } };
      throw err;
    });

    await expect(http.get('/barber/queue', { adapter, silent: true })).rejects.toBeInstanceOf(ApiError);
    expect(toasts.items.length).toBe(0);

    await expect(http.get('/barber/queue', { adapter })).rejects.toBeInstanceOf(ApiError);
    expect(toasts.items.length).toBe(1);
    expect(toasts.items[0].kind).toBe('warning');
  });
});
