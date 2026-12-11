import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessAdmin,
  computeAdminAnalytics,
  isCreatorAccount,
  type ActivityLogRecord,
  type LoungeMessageRecord,
  type LoungeProfileRecord,
  type PresenceRecord,
  type RoleRecord,
  type VipInviteRecord,
} from '@/lib/rbac';
import { firestoreListCollection, verifyFirebaseRequest } from '@/lib/server-auth';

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
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return NextResponse.json({ error: 'Forbidden — Creator access only' }, { status: 403 });
  }

  const [presence, logs, roles, invites, users, feedback, loungeProfiles, loungeMessages] =
    await Promise.all([
      firestoreListCollection<PresenceRecord>('presence', session.idToken, 200),
      firestoreListCollection<ActivityLogRecord>('activityLogs', session.idToken, 400),
      firestoreListCollection<RoleRecord>('roles', session.idToken, 200),
      firestoreListCollection<VipInviteRecord>('vipInvites', session.idToken, 200),
      firestoreListCollection<UserSummaryRecord>('users', session.idToken, 200),
      firestoreListCollection<FeedbackSummaryRecord>('feedback', session.idToken, 50),
      firestoreListCollection<LoungeProfileRecord>('loungeProfiles', session.idToken, 100),
      firestoreListCollection<LoungeMessageRecord>('loungeMessages', session.idToken, 100),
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

  const sortedProfiles = [...loungeProfiles].sort(
    (a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''),
  );

  const sortedMessages = [...loungeMessages]
    .sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || ''))
    .slice(-100);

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
      loungeProfiles: sortedProfiles,
      loungeMessages: sortedMessages,
      generatedAt: new Date().toISOString(),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
