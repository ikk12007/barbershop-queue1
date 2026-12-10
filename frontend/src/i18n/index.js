import { ref } from 'vue';
import { messages } from './messages';

/*
  Tiny i18n: Thai and English, no dependency.
  - Thai is the default for Thai browsers, English otherwise; the choice is remembered.
  - t() reads the reactive `lang`, so anything that calls it in a template or computed re-renders on switch.
  - Plurals: tp('key', n) looks up `key.one` (English, n === 1) or `key.other`.
*/
const KEY = 'barbershop.lang';
export const LANGS = ['th', 'en'];

function detect() {
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* storage blocked: fall through */ }
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'en';
  return /^th\b/i.test(nav) ? 'th' : 'en';
}

export const lang = ref(detect());
if (typeof document !== 'undefined') document.documentElement.lang = lang.value;

export function setLang(next) {
  if (!LANGS.includes(next)) return;
  lang.value = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  try { globalThis.localStorage?.setItem(KEY, next); } catch { /* not persisted, still applied */ }
}

const fill = (text, params) => (params ? text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? '')) : text);

/** Translate `key`; falls back to English, then to the key itself so a gap is visible rather than blank. */
export function t(key, params) {
  return fill(messages[lang.value]?.[key] ?? messages.en[key] ?? key, params);
}

/** Plural-aware translate: {n} is filled in automatically. */
export function tp(key, n, params) {
  const form = lang.value === 'en' && n === 1 ? 'one' : 'other';
  const k = messages[lang.value]?.[`${key}.${form}`] !== undefined || messages.en[`${key}.${form}`] !== undefined ? `${key}.${form}` : `${key}.other`;
  return t(k, { n, ...params });
}

/** BCP-47 locale for Intl, following the UI language. */
export const locale = () => (lang.value === 'th' ? 'th-TH' : 'en-GB');

export function useI18n() {
  return { t, tp, lang, setLang, locale };
}
