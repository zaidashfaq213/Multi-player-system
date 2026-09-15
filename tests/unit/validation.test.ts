import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema, updateProfileSchema } from '@/shared/validation';

const valid = {
  email: 'amara@example.com',
  username: 'amara_a',
  password: 'Str0ngPassword',
  dateOfBirth: '1998-04-12',
};

describe('registerSchema (R02.1)', () => {
  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });
  it.each([
    ['short password', { password: 'Ab1' }],
    ['no uppercase', { password: 'longpassword1' }],
    ['no number', { password: 'LongPassword' }],
    ['bad username', { username: '1abc' }],
    ['username too long', { username: 'a'.repeat(21) }],
    ['bad email', { email: 'nope' }],
    ['underage', { dateOfBirth: `${new Date().getUTCFullYear() - 10}-01-01` }],
    ['bad date', { dateOfBirth: '1998-13-40' }],
  ])('rejects %s', (_label, patch) => {
    expect(registerSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
  it('trims and keeps email case for display but comparison is case-insensitive at the DB', () => {
    const r = registerSchema.parse({ ...valid, email: '  Amara@Example.com ' });
    expect(r.email).toBe('Amara@Example.com');
  });
});

describe('loginSchema', () => {
  it('requires a password', () => {
    expect(loginSchema.safeParse({ email: valid.email, password: '' }).success).toBe(false);
  });
});

describe('updateProfileSchema (R02.7)', () => {
  it('rejects an empty patch', () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });
  it('upper-cases country codes and caps bio at 200', () => {
    expect(updateProfileSchema.parse({ country: 'ng' }).country).toBe('NG');
    expect(updateProfileSchema.safeParse({ bio: 'x'.repeat(201) }).success).toBe(false);
  });
});
