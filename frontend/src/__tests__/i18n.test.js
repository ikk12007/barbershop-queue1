import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { messages } from '../i18n/messages';
import { setLang, tp } from '../i18n';

const EXPECTED_ERROR_CODES = [
  'FORBIDDEN', 'UNAUTHENTICATED', 'INVALID_TOKEN', 'TOKEN_EXPIRED', 'VALIDATION_ERROR',
  'INVALID_INPUT', 'INVALID_JSON', 'MISSING_FIELD', 'PAYLOAD_TOO_LARGE', 'ROUTE_NOT_FOUND',
  'RATE_LIMITED', 'INTERNAL_ERROR', 'INVALID_CREDENTIALS', 'GMAIL_TAKEN', 'BARBER_NOT_FOUND',
  'BOOKING_NOT_FOUND', 'HAIRCUT_NOT_FOUND', 'SKILL_NOT_FOUND', 'SKILL_MISMATCH', 'OUT_OF_RANGE',
  'BARBER_LOCATION_UNKNOWN', 'BARBER_DAY_OFF', 'ALREADY_IN_QUEUE', 'CHAIR_BUSY',
  'CANNOT_CANCEL_NOW', 'INVALID_STATUS_TRANSITION', 'CONCURRENT_UPDATE', 'QUEUE_NOT_EMPTY',
  'DATE_IN_PAST', 'NOT_A_BARBER', 'NO_FIELDS', 'HAIRCUT_EXISTS', 'RESOURCE_IN_USE',
  'INVALID_REFERENCE', 'DUPLICATE_RESOURCE', 'CONSTRAINT_VIOLATION',
  'SESSION_EXPIRED', 'NETWORK_ERROR', 'TIMEOUT', 'generic',
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name !== '__tests__') walk(full, out);
    } else if (/\.(vue|js)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('i18n completeness', () => {
  it('has identical key sets in th and en', () => {
    const thKeys = Object.keys(messages.th).sort();
    const enKeys = Object.keys(messages.en).sort();
    expect(thKeys).toEqual(enKeys);
  });

  it('covers every backend and client error code', () => {
    for (const code of EXPECTED_ERROR_CODES) {
      const key = `err.${code}`;
      expect(messages.th[key], `missing th:${key}`).toBeTruthy();
      expect(messages.en[key], `missing en:${key}`).toBeTruthy();
    }
  });

  it('has translations for every literal t() and tp() call in src/', () => {
    const srcDir = resolve(import.meta.dirname, '..');
    const files = walk(srcDir);
    const missing = [];
    const tRe = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
    const tpRe = /\btp\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;

    for (const file of files) {
      const content = stripComments(readFileSync(file, 'utf8'));
      for (const m of content.matchAll(tRe)) {
        const key = m[1];
        if (messages.th[key] === undefined || messages.en[key] === undefined) {
          missing.push(`${file}: t('${key}')`);
        }
      }
      for (const m of content.matchAll(tpRe)) {
        const base = m[1];
        for (const form of ['one', 'other']) {
          const key = `${base}.${form}`;
          if (messages.th[key] === undefined || messages.en[key] === undefined) {
            missing.push(`${file}: tp('${base}') -> ${key}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('selects .one when n === 1 in English and .other otherwise', () => {
    setLang('en');
    expect(tp('radar.metersAway', 1)).toBe('1 meter away');
    expect(tp('radar.metersAway', 12)).toBe('12 meters away');
    expect(tp('radar.queuesAhead', 1)).toBe('1 queue ahead');
    expect(tp('radar.queuesAhead', 3)).toBe('3 queues ahead');
    setLang('th');
    expect(tp('radar.metersAway', 1)).toBe('ห่าง 1 เมตร');
    expect(tp('radar.metersAway', 12)).toBe('ห่าง 12 เมตร');
  });
});
