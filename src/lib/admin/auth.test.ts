import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAdminSessionToken,
  verifyAdminCredentials,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from './auth';

describe('admin auth', () => {
  const origPassword = process.env.ADMIN_PASSWORD;
  const origSecret = process.env.ADMIN_SESSION_SECRET;
  const origUsername = process.env.ADMIN_USERNAME;

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'super-secret-password';
    process.env.ADMIN_SESSION_SECRET = '0123456789abcdef0123456789abcdef';
  });

  afterEach(() => {
    process.env.ADMIN_PASSWORD = origPassword;
    process.env.ADMIN_SESSION_SECRET = origSecret;
    if (origUsername === undefined) delete process.env.ADMIN_USERNAME;
    else process.env.ADMIN_USERNAME = origUsername;
  });

  it('requires the configured username alongside the password', () => {
    process.env.ADMIN_USERNAME = 'boss';
    expect(verifyAdminCredentials('boss', 'super-secret-password')).toBe(true);
    expect(verifyAdminCredentials(' boss ', 'super-secret-password')).toBe(true);
    expect(verifyAdminCredentials('someone', 'super-secret-password')).toBe(false);
    expect(verifyAdminCredentials('', 'super-secret-password')).toBe(false);
    expect(verifyAdminCredentials('boss', 'wrong')).toBe(false);
  });

  it('falls back to password-only when no username is configured', () => {
    delete process.env.ADMIN_USERNAME;
    expect(verifyAdminCredentials('', 'super-secret-password')).toBe(true);
    expect(verifyAdminCredentials('anything', 'super-secret-password')).toBe(true);
    expect(verifyAdminCredentials('', 'wrong')).toBe(false);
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
