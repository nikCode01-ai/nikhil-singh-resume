import { createHmac, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

export const ADMIN_SESSION_COOKIE = 'portfolio_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12;

function signature(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function hasAdminCredentials() {
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  return Boolean(
    process.env.ADMIN_USERNAME &&
      password &&
      password.length >= 12 &&
      sessionSecret &&
      sessionSecret.length >= 32
  );
}

export function verifyAdminCredentials(username: unknown, password: unknown) {
  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (
    !expectedUsername ||
    !expectedPassword ||
    typeof username !== 'string' ||
    typeof password !== 'string'
  ) {
    return false;
  }
  return safeEqual(username, expectedUsername) && safeEqual(password, expectedPassword);
}

export function createAdminSession() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) return null;
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ expires })).toString('base64url');
  return { value: `${payload}.${signature(payload, secret)}`, expires };
}

export function isAdminRequest(request: Request) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) return false;

  const cookieHeader = request.headers.get('cookie') || '';
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_SESSION_COOKIE}=`));
  const value = cookie?.slice(ADMIN_SESSION_COOKIE.length + 1);
  if (!value) return false;

  const [payload, suppliedSignature, extra] = value.split('.');
  if (!payload || !suppliedSignature || extra) return false;
  if (!safeEqual(suppliedSignature, signature(payload, secret))) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return Number.isInteger(parsed.expires) && parsed.expires > Date.now() / 1000;
  } catch {
    return false;
  }
}

export function unauthorizedAdminResponse() {
  return NextResponse.json(
    { error: 'Unauthorized' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

export function clearAdminSession(response: NextResponse) {
  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
}
