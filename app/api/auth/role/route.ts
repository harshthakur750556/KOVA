import { NextRequest, NextResponse } from 'next/server';
import { canAccessAdmin, canAccessChosenSpace } from '@/lib/rbac';
import { verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, role: 'user', isAdmin: false, isVip: false },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      uid: session.uid,
      email: session.email,
      displayName: session.displayName,
      avatarUrl: session.avatarUrl || null,
      role: session.role,
      isAdmin: canAccessAdmin(session.role),
      isVip: canAccessChosenSpace(session.role),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
