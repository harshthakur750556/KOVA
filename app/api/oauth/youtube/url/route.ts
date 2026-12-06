import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const origin = process.env.APP_URL?.replace(/\/$/, '') || req.nextUrl.origin;
  const redirectUri = `${origin}/api/oauth/youtube/callback`;

  if (!clientId) {
    return NextResponse.json(
      {
        configured: false,
        provider: 'youtube',
        redirectUri,
        message: 'YOUTUBE_CLIENT_ID is not configured in environment secrets. Bridge mode remains active.',
      },
      { status: 200 },
    );
  }

  const state = crypto.randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: 'https://www.googleapis.com/auth/youtube.readonly openid profile',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  const res = NextResponse.json({ configured: true, url, redirectUri });
  res.cookies.set('kova_youtube_state', state, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: 600,
  });
  return res;
}
