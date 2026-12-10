import { describe, it, expect } from 'vitest';
import {
  validateGmail,
  validatePersonName,
  validatePassword,
  validateBirthDate,
  passwordStrength,
} from '../utils/validators';

describe('validators', () => {
  it('accepts valid Gmail addresses case-insensitively and rejects non-Gmail', () => {
    expect(validateGmail('Name@Gmail.COM')).toBe('');
    expect(validateGmail('somchai.barber@gmail.com')).toBe('');
    expect(validateGmail('x@yahoo.com')).toBe('v.gmailInvalid');
    expect(validateGmail('')).toBe('v.gmailRequired');
  });

  it('accepts Thai and Latin names and rejects invalid characters', () => {
    expect(validatePersonName('สมหญิง')).toBe('');
    expect(validatePersonName('นิรันดร์')).toBe('');
    expect(validatePersonName("O'Connor-Smith")).toBe('');
    expect(validatePersonName('')).toBe('v.nameRequired');
    expect(validatePersonName('12345')).toBe('v.nameInvalid');
  });

  it('validates password length, character mix, and 72-byte bcrypt limit', () => {
    expect(validatePassword('Barber12')).toBe('');
    expect(validatePassword('')).toBe('v.passwordRequired');
    expect(validatePassword('abc123')).toBe('v.passwordShort');
    expect(validatePassword('abcdefgh')).toBe('v.passwordNeeds');
    expect(validatePassword('12345678')).toBe('v.passwordNeeds');
    expect(validatePassword(`${'ก'.repeat(25)}1`)).toBe('v.passwordLong'); // 25 * 3 + 1 = 76 bytes
    expect(passwordStrength('Barber12!@#Strong').level).toBe(3);
  });

  it('rejects impossible calendar dates and future dates', () => {
    expect(validateBirthDate('1995-06-15', '2026-12-05')).toBe('');
    expect(validateBirthDate('2000-02-31', '2026-12-05')).toBe('v.birthInvalid');
    expect(validateBirthDate('2027-01-01', '2026-12-05')).toBe('v.birthFuture');
    expect(validateBirthDate('', '2026-12-05')).toBe('v.birthRequired');
  });
});
