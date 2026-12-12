import { NextRequest, NextResponse } from 'next/server';
import { canAccessAdmin, isCreatorAccount } from '@/lib/rbac';
import { verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return NextResponse.json({ error: 'Forbidden — Creator access only' }, { status: 403 });
  }

  const token = (process.env.VERCEL_API_TOKEN || '').trim();
  const projectId = (process.env.VERCEL_PROJECT_ID || '').trim();
  const teamId = (process.env.VERCEL_TEAM_ID || '').trim();

  let vercelApiDeploymentInfo: {
    projectName?: string;
    framework?: string;
    latestDeploymentUrl?: string;
    latestDeploymentState?: string;
    analyticsEnabled?: boolean;
  } | null = null;

  if (token && projectId) {
    try {
      const qs = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (res.ok) {
        const proj = (await res.json()) as {
          name?: string;
          framework?: string;
          analytics?: { id?: string; enabledAt?: number };
          latestDeployments?: Array<{ url?: string; readyState?: string }>;
        };
        vercelApiDeploymentInfo = {
          projectName: proj.name,
          framework: proj.framework,
          latestDeploymentUrl: proj.latestDeployments?.[0]?.url,
          latestDeploymentState: proj.latestDeployments?.[0]?.readyState,
          analyticsEnabled: Boolean(proj.analytics?.id || proj.analytics?.enabledAt),
        };
      }
    } catch {
      /* Optional Vercel REST API enrichment — live SDK stream still works seamlessly */
    }
  }

  return NextResponse.json(
    {
      sdkInstalled: true,
      sdkPackage: '@vercel/analytics',
      sdkVersion: '2.0.1',
      deploymentEnv: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      region: process.env.VERCEL_REGION || 'local',
      liveSyncMode: 'vercel_sdk_beforeSend_plus_first_party_collect_and_realtime_firestore',
      vercelApiConnected: Boolean(vercelApiDeploymentInfo),
      deployment: vercelApiDeploymentInfo,
      projectInfo: vercelApiDeploymentInfo
        ? {
            name: vercelApiDeploymentInfo.projectName,
            framework: vercelApiDeploymentInfo.framework,
            latestDeploymentState: vercelApiDeploymentInfo.latestDeploymentState,
          }
        : null,
      checkedAt: new Date().toISOString(),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
