import { NextRequest, NextResponse } from 'next/server';
import { canAccessAdmin, canAccessVipLounge } from '@/lib/rbac';
import { verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ allowed: false, error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessVipLounge(session.role)) {
    return NextResponse.json({ allowed: false, error: 'Invite-only VIP access required' }, { status: 403 });
  }

  return NextResponse.json(
    {
      allowed: true,
      uid: session.uid,
      email: session.email,
      displayName: session.displayName,
      avatarUrl: session.avatarUrl || null,
      role: session.role,
      isAdmin: canAccessAdmin(session.role),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
