import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const origin = process.env.APP_URL?.replace(/\/$/, '') || req.nextUrl.origin;
  const redirectUri = `${origin}/api/oauth/spotify/callback`;

  if (!clientId) {
    return NextResponse.json(
      {
        configured: false,
        provider: 'spotify',
        redirectUri,
        message: 'SPOTIFY_CLIENT_ID is not configured in environment secrets. Bridge mode remains active.',
      },
      { status: 200 },
    );
  }

  const state = crypto.randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: 'user-library-read playlist-read-private user-read-private',
    state,
    show_dialog: 'true',
  });

  const url = `https://accounts.spotify.com/authorize?${params.toString()}`;
  const res = NextResponse.json({ configured: true, url, redirectUri });
  res.cookies.set('kova_spotify_state', state, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: 600,
  });
  return res;
}
