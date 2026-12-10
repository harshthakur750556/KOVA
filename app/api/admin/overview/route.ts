import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessAdmin,
  computeAdminAnalytics,
  type ActivityLogRecord,
  type PresenceRecord,
  type RoleRecord,
  type VipInviteRecord,
} from '@/lib/rbac';
import { firestoreListCollection, verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

interface UserSummaryRecord {
  uid: string;
  displayName?: string;
  email?: string;
  theme?: string;
  qualityMode?: string;
  updatedAt?: string;
}

interface FeedbackSummaryRecord {
  id: string;
  rating: number;
  category: string;
  message: string;
  senderAlias: string;
  createdAt: string;
}

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [presence, logs, roles, invites, users, feedback] = await Promise.all([
    firestoreListCollection<PresenceRecord>('presence', session.idToken, 200),
    firestoreListCollection<ActivityLogRecord>('activityLogs', session.idToken, 400),
    firestoreListCollection<RoleRecord>('roles', session.idToken, 200),
    firestoreListCollection<VipInviteRecord>('vipInvites', session.idToken, 200),
    firestoreListCollection<UserSummaryRecord>('users', session.idToken, 200),
    firestoreListCollection<FeedbackSummaryRecord>('feedback', session.idToken, 50),
  ]);

  const analytics = computeAdminAnalytics({ presence, logs });

  const sortedFeedback = [...feedback]
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, 20);

  const sortedInvites = [...invites].sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt || '') - Date.parse(a.updatedAt || a.createdAt || ''),
  );

  const sortedRoles = [...roles].sort(
    (a, b) => Date.parse(b.updatedAt || b.grantedAt || '') - Date.parse(a.updatedAt || a.grantedAt || ''),
  );

  return NextResponse.json(
    {
      admin: {
        uid: session.uid,
        email: session.email,
        displayName: session.displayName,
      },
      analytics,
      roles: sortedRoles,
      invites: sortedInvites,
      users: users.map((u) => ({
        uid: u.uid || u._docId,
        displayName: u.displayName || 'KOVA Listener',
        email: u.email || '',
        updatedAt: u.updatedAt || '',
      })),
      feedback: sortedFeedback,
      generatedAt: new Date().toISOString(),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
