import { http } from './http';

// Every success body is { data }, so callers get the payload directly.
const unwrap = (promise) => promise.then((r) => r.data?.data);
const credentials = { silent: true, skipAuth: true, skipAuthRedirect: true };

export const authApi = {
  register: (body) => unwrap(http.post('/auth/register', body, credentials)),
  login: (body) => unwrap(http.post('/auth/login', body, credentials)),
  me: (opts) => unwrap(http.get('/auth/me', opts)),
};

export const shopApi = {
  settings: (opts) => unwrap(http.get('/shop-settings', opts)),
  queueBoard: (opts) => unwrap(http.get('/queue-board', { skipAuth: true, skipAuthRedirect: true, ...opts })),
};

export const chatApi = {
  list: (bookingId, opts) => unwrap(http.get(`/bookings/${bookingId}/messages`, opts)),
  send: (bookingId, body, opts) => unwrap(http.post(`/bookings/${bookingId}/messages`, body, opts)),
};

export const customerApi = {
  haircuts: (opts) => unwrap(http.get('/haircuts', opts)),
  nearby: ({ lat, lng }, opts) => unwrap(http.get('/barbers/nearby', { params: { lat, lng }, ...opts })),
  join: (body, opts) => unwrap(http.post('/bookings', body, opts)),
  active: (opts) => unwrap(http.get('/bookings/active', opts)),
  history: (opts) => unwrap(http.get('/bookings/history', opts)),
  get: (id, opts) => unwrap(http.get(`/bookings/${id}`, opts)),
  cancel: (id, opts) => unwrap(http.post(`/bookings/${id}/cancel`, {}, opts)),
  review: (id, body, opts) => unwrap(http.post(`/bookings/${id}/review`, body, opts)),
  barberReviews: (barberId, opts) => unwrap(http.get(`/barbers/${barberId}/reviews`, opts)),
  createReport: (body, opts) => unwrap(http.post('/reports', body, opts)),
  myReports: (opts) => unwrap(http.get('/reports', opts)),
};

export const barberApi = {
  queue: (opts) => unwrap(http.get('/barber/queue', opts)),
  addWalkIn: (body, opts) => unwrap(http.post('/barber/walk-in', body, opts)),
  setStatus: (id, status, opts) => unwrap(http.patch(`/barber/bookings/${id}/status`, { status }, opts)),
  getLocation: (opts) => unwrap(http.get('/barber/location', opts)),
  setLocation: ({ lat, lng }, opts) => unwrap(http.put('/barber/location', { lat, lng }, opts)),
  clearLocation: (opts) => http.delete('/barber/location', opts).then(() => null),
  setBreak: (is_on_break, opts) => unwrap(http.patch('/barber/break', { is_on_break }, opts)),
  setAvatar: (avatar_url, opts) => unwrap(http.patch('/barber/avatar', { avatar_url }, opts)),
  skills: (opts) => unwrap(http.get('/barber/skills', opts)),
  saveSkill: (haircutId, portfolio_image_url, opts) =>
    unwrap(http.put(`/barber/skills/${haircutId}`, { portfolio_image_url }, opts)),
  deleteSkill: (haircutId, opts) => http.delete(`/barber/skills/${haircutId}`, opts).then(() => null),
  schedule: (params, opts) => unwrap(http.get('/barber/schedule', { params, ...opts })),
  saveSchedule: (days, opts) => unwrap(http.put('/barber/schedule', { days }, opts)),
  earnings: (date, opts) => unwrap(http.get('/barber/earnings', { params: date ? { date } : {}, ...opts })),
  /** Returns { rows, hasMore } so the table can offer "load more". */
  transactions: (params, opts) =>
    http.get('/barber/transactions', { params, ...opts }).then((r) => ({ rows: r.data.data, hasMore: !!r.data.meta?.has_more })),
};

export const adminApi = {
  barbers: (opts) => unwrap(http.get('/admin/barbers', opts)),
  createBarber: (body, opts) => unwrap(http.post('/admin/barbers', body, opts)),
  updateBarberShop: (id, body, opts) => unwrap(http.put(`/admin/barbers/${id}/shop`, body, opts)),
  haircuts: (opts) => unwrap(http.get('/haircuts', opts)),
  createHaircut: (body, opts) => unwrap(http.post('/admin/haircuts', body, opts)),
  updateHaircut: (id, body, opts) => unwrap(http.put(`/admin/haircuts/${id}`, body, opts)),
  deleteHaircut: (id, opts) => http.delete(`/admin/haircuts/${id}`, opts).then(() => null),
  analytics: (opts) => unwrap(http.get('/admin/analytics', opts)),
  updateSettings: (body, opts) => unwrap(http.put('/admin/settings', body, opts)),
  reports: (opts) => unwrap(http.get('/admin/reports', opts)),
  updateReport: (id, body, opts) => unwrap(http.patch(`/admin/reports/${id}`, body, opts)),
};
