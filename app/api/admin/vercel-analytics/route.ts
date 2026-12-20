import { NextRequest, NextResponse } from 'next/server';
import { canAccessAdmin, isCreatorAccount } from '@/lib/rbac';
import { verifyFirebaseRequest } from '@/lib/server-auth';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const session = await verifyFirebaseRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401, headers: CORS_HEADERS });
  }
  if (!canAccessAdmin(session.role) || !isCreatorAccount(session.email, session.emailVerified)) {
    return NextResponse.json({ error: 'Forbidden — Creator access only' }, { status: 403, headers: CORS_HEADERS });
  }

  const token = (process.env.VERCEL_API_TOKEN || '').trim();
  const projectId = (process.env.VERCEL_PROJECT_ID || '').trim();
  const teamId = (process.env.VERCEL_TEAM_ID || '').trim();
  const hasToken = Boolean(token);
  const hasProjectId = Boolean(projectId);
  const hasTeamId = Boolean(teamId);
  const missingEnvVars: string[] = [];
  if (!hasToken) missingEnvVars.push('VERCEL_API_TOKEN');
  if (!hasProjectId) missingEnvVars.push('VERCEL_PROJECT_ID');

  let vercelApiDeploymentInfo: {
    projectName?: string;
    framework?: string;
    latestDeploymentUrl?: string;
    latestDeploymentState?: string;
    analyticsEnabled?: boolean;
  } | null = null;
  let apiError: string | null = null;

  if (hasToken && hasProjectId) {
    try {
      const qs = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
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
      } else {
        apiError = `Vercel API returned HTTP ${res.status}. Verify VERCEL_API_TOKEN, VERCEL_PROJECT_ID, and VERCEL_TEAM_ID.`;
      }
    } catch (err) {
      apiError = err instanceof Error && err.name === 'AbortError'
        ? 'Vercel API request timed out.'
        : 'Unable to reach Vercel REST API from this environment.';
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
      hasToken,
      hasProjectId,
      hasTeamId,
      missingEnvVars,
      apiError,
      deployment: vercelApiDeploymentInfo,
      projectInfo: vercelApiDeploymentInfo
        ? {
            name: vercelApiDeploymentInfo.projectName,
            framework: vercelApiDeploymentInfo.framework,
            latestDeploymentState: vercelApiDeploymentInfo.latestDeploymentState,
            analyticsEnabled: vercelApiDeploymentInfo.analyticsEnabled,
          }
        : null,
      checkedAt: new Date().toISOString(),
    },
    { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } },
  );
}
