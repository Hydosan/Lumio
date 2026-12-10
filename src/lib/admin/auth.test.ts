import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from './auth';

describe('admin auth', () => {
  const origPassword = process.env.ADMIN_PASSWORD;
  const origSecret = process.env.ADMIN_SESSION_SECRET;

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'super-secret-password';
    process.env.ADMIN_SESSION_SECRET = '0123456789abcdef0123456789abcdef';
  });

  afterEach(() => {
    process.env.ADMIN_PASSWORD = origPassword;
    process.env.ADMIN_SESSION_SECRET = origSecret;
  });

  it('verifies passwords with timing-safe comparison', () => {
    expect(verifyAdminPassword('super-secret-password')).toBe(true);
    expect(verifyAdminPassword('wrong')).toBe(false);
    expect(verifyAdminPassword('')).toBe(false);
  });

  it('creates and verifies HMAC-signed session tokens and rejects tampering/expiry', () => {
    const now = 1_700_000_000_000;
    const token = createAdminSessionToken(now);
    expect(verifyAdminSessionToken(token, now + 1000)).toBe(true);

    const tampered = `${token.slice(0, -1)}0`;
    expect(verifyAdminSessionToken(tampered, now + 1000)).toBe(false);

    // Expired after 8 days
    expect(verifyAdminSessionToken(token, now + 8 * 24 * 60 * 60 * 1000)).toBe(false);
  });
});
