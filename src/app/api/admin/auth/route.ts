import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  clearAdminSession,
  createAdminSession,
  hasAdminCredentials,
  isAdminRequest,
  unauthorizedAdminResponse,
  verifyAdminCredentials,
} from '@/lib/admin-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!hasAdminCredentials()) {
    return NextResponse.json(
      { authenticated: false, configured: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    { authenticated: isAdminRequest(request), configured: true },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  if (!hasAdminCredentials()) {
    return NextResponse.json(
      { error: 'Admin authentication is not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const body = await request.json();
    if (!verifyAdminCredentials(body.username, body.password)) {
      return unauthorizedAdminResponse();
    }

    const session = createAdminSession();
    if (!session) return unauthorizedAdminResponse();

    const response = NextResponse.json(
      { authenticated: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    response.cookies.set(ADMIN_SESSION_COOKIE, session.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: session.expires - Math.floor(Date.now() / 1000),
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Invalid login request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json(
    { authenticated: false },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  clearAdminSession(response);
  return response;
}
