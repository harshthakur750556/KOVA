import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessAdmin,
  computeAdminAnalytics,
  isCreatorAccount,
  type ActivityLogRecord,
  type ChosenMemberRecord,
  type OnlineDirectoryRecord,
  type PresenceRecord,
  type RoleRecord,
  type VipInviteRecord,
} from '@/lib/rbac';
import type { VercelAnalyticsEventRecord } from '@/lib/vercel-analytics-bridge';
import {
  getCloudflareBeaconMeta,
  getCloudflareDailySummaries,
  getUtcDayKey,
} from '@/lib/cloudflare-analytics';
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
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return NextResponse.json(
      { error: 'Forbidden — Creator access only' },
      { status: 403, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }

  const [presence, logs, roles, invites, users, feedback, chosenCircle, onlineDirectory, analyticsEvents] =
    await Promise.all([
      firestoreListCollection<PresenceRecord>('presence', session.idToken, 300),
      firestoreListCollection<ActivityLogRecord>('activityLogs', session.idToken, 800),
      firestoreListCollection<RoleRecord>('roles', session.idToken, 250),
      firestoreListCollection<VipInviteRecord>('vipInvites', session.idToken, 250),
      firestoreListCollection<UserSummaryRecord>('users', session.idToken, 300),
      firestoreListCollection<FeedbackSummaryRecord>('feedback', session.idToken, 100),
      firestoreListCollection<ChosenMemberRecord>('chosenCircle', session.idToken, 120),
      firestoreListCollection<OnlineDirectoryRecord>('onlineDirectory', session.idToken, 300),
      firestoreListCollection<VercelAnalyticsEventRecord>('analyticsEvents', session.idToken, 1200),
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

  const sortedChosen = [...chosenCircle].sort(
    (a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''),
  );

  const sortedDirectory = [...onlineDirectory].sort(
    (a, b) => Date.parse(b.lastSeenAt || '') - Date.parse(a.lastSeenAt || ''),
  );

  const sortedAnalyticsEvents = [...analyticsEvents].sort(
    (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''),
  );

  const cfDaily = getCloudflareDailySummaries(366);
  const cfMeta = getCloudflareBeaconMeta();
  const cfTodayKey = getUtcDayKey();
  const cfToday = cfDaily.find((d) => d.day === cfTodayKey) || {
    day: cfTodayKey,
    uniqueVisitors: 0,
    pageviews: 0,
    countries: {},
    routes: {},
  };
  const visitLogs = logs.filter((l) => l && l.type === 'visit').slice(0, 800);
  const hostedSince =
    process.env.KOVA_HOSTED_SINCE ||
    process.env.NEXT_PUBLIC_KOVA_HOSTED_SINCE ||
    cfMeta.firstSeenDay ||
    null;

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
      chosenCircle: sortedChosen,
      onlineDirectory: sortedDirectory,
      analyticsEvents: sortedAnalyticsEvents,
      activityLogs: visitLogs,
      cloudflareAnalytics: {
        today: cfToday,
        daily: cfDaily,
        hostedSince,
      },
      generatedAt: new Date().toISOString(),
    },
    { status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } },
  );
}
