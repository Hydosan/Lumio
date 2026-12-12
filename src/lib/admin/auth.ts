import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const ADMIN_COOKIE_NAME = 'rapmap_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET?.trim() ?? '';
}

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() ?? '';
}

function getAdminUsername(): string {
  return process.env.ADMIN_USERNAME?.trim() ?? '';
}

/** Whether the login form must ask for a username (ADMIN_USERNAME is set). */
export function isAdminUsernameRequired(): boolean {
  return getAdminUsername().length > 0;
}

/** Constant-time string equality that does not leak length via early exit. */
function safeEqual(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b) && candidate.length === expected.length;
}

export function isAdminConfigured(): boolean {
  return getSessionSecret().length >= 16 && getAdminPassword().length > 0;
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  if (!expected || !candidate) return false;
  return safeEqual(candidate, expected);
}

/**
 * Checks username + password. When ADMIN_USERNAME is not configured the
 * username is ignored (password-only, as before). Both comparisons always
 * run so a wrong username and a wrong password take the same time.
 */
export function verifyAdminCredentials(username: string, password: string): boolean {
  const expectedUser = getAdminUsername();
  const userOk = expectedUser ? safeEqual(username.trim(), expectedUser) : true;
  const passOk = verifyAdminPassword(password);
  return userOk && passOk;
}

export function createAdminSessionToken(nowMs: number = Date.now()): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('ADMIN_SESSION_SECRET is not configured');
  }
  const expiresAt = nowMs + SESSION_TTL_MS;
  const payload = `admin.${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
  nowMs: number = Date.now(),
): boolean {
  const secret = getSessionSecret();
  if (!secret || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'admin') return false;

  const expiresAt = Number(parts[1]);
  if (!Number.isFinite(expiresAt) || expiresAt < nowMs) return false;

  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const providedSig = parts[2];

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}

export async function requireAdmin(): Promise<NextResponse | null> {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  return null;
}
