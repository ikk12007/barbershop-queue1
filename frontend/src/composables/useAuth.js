import { computed } from 'vue';
import { session, setSession, clearSession, hasValidSession } from '../stores/session';
import { decodeJwt } from '../utils/jwt';
import { authApi } from '../api';

/** Where each role lands after signing in. */
export const homeFor = (role) => ({ customer: '/radar', barber: '/barber', admin: '/admin' })[role] ?? '/login';

/** Role comes from the signed token, not from editable storage. (The server still enforces it.) */
export const currentRole = () => (session.token ? decodeJwt(session.token)?.role ?? null : null);

/** Only follow same-site paths from ?redirect= (blocks open redirects like //evil.com). */
export function safeRedirect(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null;
}

export function useAuth() {
  const user = computed(() => session.user);
  const role = computed(() => (hasValidSession() ? decodeJwt(session.token)?.role ?? null : null));
  const isAuthenticated = computed(() => hasValidSession());

  async function login({ gmail, password, keep = false }) {
    const { user: u, token } = await authApi.login({ gmail: gmail.trim().toLowerCase(), password });
    setSession(token, u, keep);
    return u;
  }

  async function register({ gmail, password, first_name, last_name, birth_date }) {
    const { user: u, token } = await authApi.register({
      gmail: gmail.trim().toLowerCase(),
      password,
      first_name: first_name.trim(),
      last_name: last_name.trim(),
      birth_date,
    });
    setSession(token, u, false);
    return u;
  }

  const logout = () => clearSession();

  return { user, role, isAuthenticated, login, register, logout, currentRole, homeFor };
}
