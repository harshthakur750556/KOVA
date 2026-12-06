import { NextRequest, NextResponse } from 'next/server';

function escapeJsString(value: string): string {
  return JSON.stringify(value);
}

function renderPopupClosePage(payload: Record<string, unknown>): NextResponse {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>KOVA · YouTube Music Link</title></head>
<body style="background:#050505;color:#eeede6;font-family:monospace;display:grid;place-items:center;height:100vh;margin:0;">
  <p>Synchronizing YouTube Music session with KOVA...</p>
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
  const storedState = req.cookies.get('kova_youtube_state')?.value;

  if (error || !code || !state || !storedState || state !== storedState) {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'youtube',
      error: error || 'Invalid or expired OAuth state.',
    });
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const origin = process.env.APP_URL?.replace(/\/$/, '') || req.nextUrl.origin;
  const redirectUri = `${origin}/api/oauth/youtube/callback`;

  if (!clientId || !clientSecret) {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'youtube',
      error: 'YouTube Music client credentials are not configured on the server.',
    });
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return renderPopupClosePage({
        type: 'KOVA_OAUTH_ERROR',
        provider: 'youtube',
        error: 'YouTube Music token exchange failed.',
      });
    }

    const tokens = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    let accountName = 'YouTube Music Library';
    if (tokens.access_token) {
      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as { name?: string; email?: string };
        accountName = profile.name || profile.email || accountName;
      }
    }

    const res = renderPopupClosePage({
      type: 'KOVA_OAUTH_SUCCESS',
      provider: 'youtube',
      accountName,
    });
    if (tokens.access_token) {
      res.cookies.set('kova_youtube_token', tokens.access_token, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/',
        maxAge: tokens.expires_in || 3600,
      });
    }
    res.cookies.delete('kova_youtube_state');
    return res;
  } catch {
    return renderPopupClosePage({
      type: 'KOVA_OAUTH_ERROR',
      provider: 'youtube',
      error: 'Network error communicating with Google OAuth.',
    });
  }
}
