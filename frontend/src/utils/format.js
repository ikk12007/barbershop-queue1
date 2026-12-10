import { locale, t, tp } from '../i18n';

/** ฿250 (no decimals when the amount is whole, two when it is not). */
export function formatMoney(amount) {
  const n = Number(amount) || 0;
  return new Intl.NumberFormat(locale(), {
    style: 'currency', currency: 'THB', currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2,
  }).format(n);
}

export const formatNumber = (n) => new Intl.NumberFormat(locale()).format(Number(n) || 0);

/** "500 meters away" or "2.5 km away"; below 1 m reads as "right here". */
export function formatDistance(meters) {
  const m = Math.round(Number(meters) || 0);
  if (m < 1) return t('radar.rightHere');
  if (m >= 1000) {
    const km = (m / 1000).toFixed(1).replace(/\.0$/, '');
    return t('radar.kmAway', { n: km });
  }
  return tp('radar.metersAway', m);
}

/** "45 min", "1 h 30 min". */
export function formatMinutes(total) {
  const m = Math.max(0, Math.round(Number(total) || 0));
  if (m < 60) return t('common.minutes', { n: m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? t('common.hoursMinutes', { h, m: rest }) : t('common.hours', { h });
}

/** Clock time such as 14:05, in the shop's time zone when given. */
export function formatTime(iso, timeZone) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(iso));
}

/** "Wed 25 Nov" for an ISO timestamp or a YYYY-MM-DD calendar date. */
export function formatDay(value, timeZone) {
  if (!value) return '';
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const d = isDateOnly ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: isDateOnly ? 'UTC' : timeZone,
  }).format(d);
}

/** "Wed" for a YYYY-MM-DD date (chart axis). */
export const formatWeekday = (dateStr) =>
  new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${dateStr}T12:00:00Z`));

/** "23 Nov – 29 Nov" */
export function formatRange(start, end) {
  const f = (s) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${s}T12:00:00Z`));
  return `${f(start)} – ${f(end)}`;
}

/** Month heading for the calendar: "November 2026". `month` is 0-based. */
export const formatMonth = (year, month) =>
  new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month, 15)));
