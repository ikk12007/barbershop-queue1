import axios from 'axios';
import { session, clearSession, hasValidSession } from '../stores/session';
import { toast } from '../composables/useToast';
import { t } from '../i18n';

/** Normalised error every caller receives, whatever went wrong. */
export class ApiError extends Error {
  constructor({ status = 0, code = 'ERROR', message = 'Something went wrong', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Message in the current UI language: translated by error code, else the server's own text. */
export function errorText(error) {
  const key = `err.${error?.code}`;
  const translated = t(key);
  if (translated !== key) return translated;
  if (error?.code === 'VALIDATION_ERROR' && error.details?.[0]) {
    const d = error.details[0];
    return d.path ? `${d.path}: ${d.message}` : d.message;
  }
  return error?.status >= 500 || !error?.message ? t('err.generic') : error.message;
}

const hooks = { onUnauthorized: null };
/** The router registers a callback here so this module never imports it (no cycles). */
export const setUnauthorizedHandler = (fn) => { hooks.onUnauthorized = fn; };

export const http = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || '/api',
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

/*
  Per-request options (all optional):
    silent: true            -> no toast; the caller shows the error inline (all background polling uses this)
    skipAuth: true          -> do not attach the bearer token
    skipAuthRedirect: true  -> a 401 is an answer (wrong password), not an expired session
*/

function endSession(message, config) {
  clearSession();
  if (!config?.silent) toast.warning(message);
  hooks.onUnauthorized?.();
}

// ---- request: attach the bearer token (refuses an expired one up front) ----
http.interceptors.request.use(async (config) => {
  if (config.skipAuth || !session.token) return config;
  if (!hasValidSession()) {
    const error = new ApiError({ status: 401, code: 'SESSION_EXPIRED' });
    endSession(errorText(error), config);
    throw error;
  }
  config.headers.Authorization = `Bearer ${session.token}`;
  return config;
});

function toApiError(error) {
  if (error.response) {
    const { status, data } = error.response;
    const body = data?.error;
    return new ApiError({
      status, code: body?.code || `HTTP_${status}`, message: body?.message || `Request failed (${status})`, details: body?.details,
    });
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return new ApiError({ code: 'TIMEOUT' });
  return new ApiError({ code: 'NETWORK_ERROR' });
}

// ---- response: one place that turns every failure into an ApiError + a toast ----
http.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error instanceof ApiError || axios.isCancel(error)) throw error; // already handled / aborted
    const apiError = toApiError(error);
    const config = error.config ?? {};

    if (apiError.status === 401 && !config.skipAuthRedirect) {
      endSession(session.token ? t('err.SESSION_EXPIRED') : t('err.UNAUTHENTICATED'), config);
    } else if (!config.silent) {
      const text = errorText(apiError);
      if (apiError.status === 409 || apiError.status === 429 || apiError.status === 403) toast.warning(text);
      else toast.error(text);
    }
    throw apiError;
  },
);
