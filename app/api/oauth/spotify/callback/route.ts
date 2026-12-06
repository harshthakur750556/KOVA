import { NextRequest, NextResponse } from 'next/server';

function escapeJsString(value: string): string {
  return JSON.stringify(value);
}

function renderPopupClosePage(payload: Record<string, unknown>): NextResponse {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>KOVA · Spotify Link</title></head>
<body style="background:#050505;color:#eeede6;font-family:monospace;display:grid;place-items:center;height:100vh;margin:0;">
  <p>Synchronizing Spotify session with KOVA...</p>
  <script>
    (function () {
      var data = ${escapeJsString(JSON.stringify(payload))};
      try {
        if (window.opener) {
          window.opener.postMessage(JSON.parse(data), window.location.origin);
        }
      } catch (e) {}
      window.close();
    })();
  </script>
</body>
</html>`;
  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const error = req.nextUrl.searchParams.get('error');
  const storedState = req.cookies.get('kova_spotify_state')?.value;

  if (error || !code || !state || !storedState || state !== storedState) {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'spotify',
      error: error || 'Invalid or expired OAuth state.',
    });
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const origin = process.env.APP_URL?.replace(/\/$/, '') || req.nextUrl.origin;
  const redirectUri = `${origin}/api/oauth/spotify/callback`;

  if (!clientId || !clientSecret) {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'spotify',
      error: 'Spotify client credentials are not configured on the server.',
    });
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return renderPopupClosePage({
        type: 'KOVA_OAUTH_ERROR',
        provider: 'spotify',
        error: 'Spotify token exchange failed.',
      });
    }

    const tokens = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    let accountName = 'Spotify Hi-Fi Account';
    if (tokens.access_token) {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (meRes.ok) {
        const profile = (await meRes.json()) as { display_name?: string; id?: string };
        accountName = profile.display_name || profile.id || accountName;
      }
    }

    const res = renderPopupClosePage({
      type: 'KOVA_OAUTH_SUCCESS',
      provider: 'spotify',
      accountName,
    });
    if (tokens.access_token) {
      res.cookies.set('kova_spotify_token', tokens.access_token, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/',
        maxAge: tokens.expires_in || 3600,
      });
    }
    res.cookies.delete('kova_spotify_state');
    return res;
  } catch {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'spotify',
      error: 'Network error communicating with Spotify.',
    });
  }
}
