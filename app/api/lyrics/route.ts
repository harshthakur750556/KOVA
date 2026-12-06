import { NextRequest, NextResponse } from 'next/server';
import { getFallbackLrcForTrack, parseLrc } from '@/lib/lyrics-engine';

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 140);
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 120);
  const durationSec = Math.max(30, Math.min(3600, Number(req.nextUrl.searchParams.get('duration') || 220)));

  if (!title) {
    return NextResponse.json({ error: 'Track title is required.' }, { status: 400 });
  }

  // Try real public synced lyrics from LRCLIB first (no API key required)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const params = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'KOVA-Audio-Vault/1.0 (by xeno)' },
    });
    if (res.ok) {
      const data = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
      if (data.syncedLyrics && data.syncedLyrics.trim()) {
        const parsed = parseLrc(data.syncedLyrics);
        if (parsed.length > 0) {
          return NextResponse.json({
            source: 'lrclib',
            synced: true,
            lrcText: data.syncedLyrics,
            lines: parsed,
          });
        }
      }
      if (data.plainLyrics && data.plainLyrics.trim()) {
        const rawLines = data.plainLyrics
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 60);
        const step = Math.max(3, Math.floor(durationSec / Math.max(1, rawLines.length)));
        const lines = rawLines.map((text, idx) => ({ timeSec: idx * step, text }));
        return NextResponse.json({
          source: 'lrclib_plain',
          synced: false,
          lrcText: data.plainLyrics,
          lines,
        });
      }
    }
  } catch {
    // Fallback cleanly to studio LRC
  } finally {
    clearTimeout(timer);
  }

  const fallbackLrc = getFallbackLrcForTrack(title, artist || 'Unknown Artist', durationSec);
  return NextResponse.json({
    source: 'kova_studio',
    synced: true,
    lrcText: fallbackLrc,
    lines: parseLrc(fallbackLrc),
  });
}
