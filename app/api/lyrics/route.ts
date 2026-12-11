import { NextRequest, NextResponse } from 'next/server';
import {
  cleanTrackTitleForSearch,
  extractPrimaryArtist,
  parseLrc,
  parsePlainLyrics,
} from '@/lib/lyrics-engine';

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const HEADERS = {
  'User-Agent': 'KOVA-Music-Studio/2.0 (https://github.com/xeno/kova)',
  Accept: 'application/json',
};

async function fetchJsonSafe<T>(url: string, timeoutMs = 4200): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: HEADERS, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function scoreLrcCandidate(
  cand: LrcLibRecord,
  cleanTitleLower: string,
  primaryArtistLower: string,
  targetDurationSec: number,
): number {
  let score = 0;
  const candTitle = (cand.trackName || '').toLowerCase();
  const candArtist = (cand.artistName || '').toLowerCase();

  if (cand.syncedLyrics && cand.syncedLyrics.trim()) score += 60;
  else if (cand.plainLyrics && cand.plainLyrics.trim()) score += 25;
  else return -100;

  if (candTitle === cleanTitleLower) score += 40;
  else if (candTitle.includes(cleanTitleLower) || cleanTitleLower.includes(candTitle)) score += 22;

  if (primaryArtistLower && (candArtist.includes(primaryArtistLower) || primaryArtistLower.includes(candArtist))) {
    score += 35;
  }

  if (cand.duration && targetDurationSec > 0) {
    const diff = Math.abs(cand.duration - targetDurationSec);
    if (diff <= 5) score += 20;
    else if (diff <= 15) score += 10;
    else if (diff > 60) score -= 15;
  }

  return score;
}

interface LyricsPayload {
  found: boolean;
  source: string;
  synced: boolean;
  lrcText: string;
  lines: ReturnType<typeof parseLrc>;
  matchedTrack?: string | null;
  matchedArtist?: string | null;
}

const lyricsCache = new Map<string, { expiresAt: number; payload: LyricsPayload }>();

function buildSuccessPayload(record: LrcLibRecord, durationSec: number): LyricsPayload | null {
  if (record.syncedLyrics && record.syncedLyrics.trim()) {
    const parsed = parseLrc(record.syncedLyrics);
    if (parsed.length > 0) {
      return {
        found: true,
        source: 'lrclib',
        synced: true,
        lrcText: record.syncedLyrics,
        lines: parsed,
        matchedTrack: record.trackName || null,
        matchedArtist: record.artistName || null,
      };
    }
  }
  if (record.plainLyrics && record.plainLyrics.trim()) {
    const lines = parsePlainLyrics(record.plainLyrics, record.duration || durationSec);
    if (lines.length > 0) {
      return {
        found: true,
        source: 'lrclib_plain',
        synced: false,
        lrcText: record.plainLyrics,
        lines,
        matchedTrack: record.trackName || null,
        matchedArtist: record.artistName || null,
      };
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const rawTitle = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 160);
  const rawArtist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 140);
  const durationSec = Math.max(30, Math.min(3600, Number(req.nextUrl.searchParams.get('duration') || 210)));
  const bypassCache = req.nextUrl.searchParams.get('refresh') === '1';

  if (!rawTitle) {
    return NextResponse.json({ error: 'Track title is required.' }, { status: 400 });
  }

  const cleanTitle = cleanTrackTitleForSearch(rawTitle) || rawTitle;
  const primaryArtist = extractPrimaryArtist(rawArtist);
  const cleanTitleLower = cleanTitle.toLowerCase();
  const primaryArtistLower = primaryArtist.toLowerCase();
  const cacheKey = `${primaryArtistLower}::${cleanTitleLower}`;

  if (!bypassCache) {
    const cached = lyricsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.payload, { headers: { 'Cache-Control': 'no-store' } });
    }
  }

  const cacheAndReturn = (payload: LyricsPayload, ttlMs = 1000 * 60 * 20) => {
    if (lyricsCache.size > 300) {
      const oldestKey = lyricsCache.keys().next().value;
      if (oldestKey) lyricsCache.delete(oldestKey);
    }
    lyricsCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, payload });
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  };

  // Stage 1: Exact LRCLIB match + fuzzy LRCLIB search + lyrics.ovh fallback in parallel for fast response
  const exactParams = new URLSearchParams({
    track_name: cleanTitle,
    artist_name: primaryArtist || rawArtist,
  });
  const searchQuery = [cleanTitle, primaryArtist].filter(Boolean).join(' ');

  const [exactHit, searchHits, ovhEarly] = await Promise.all([
    primaryArtist
      ? fetchJsonSafe<LrcLibRecord>(`https://lrclib.net/api/get?${exactParams.toString()}`, 3200)
      : Promise.resolve(null),
    fetchJsonSafe<LrcLibRecord[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(searchQuery)}`,
      3800,
    ),
    primaryArtist
      ? fetchJsonSafe<{ lyrics?: string }>(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(cleanTitle)}`,
          3200,
        )
      : Promise.resolve(null),
  ]);

  if (exactHit && exactHit.syncedLyrics?.trim()) {
    const payload = buildSuccessPayload(exactHit, durationSec);
    if (payload) return cacheAndReturn(payload);
  }

  const pool: LrcLibRecord[] = [];
  if (exactHit) pool.push(exactHit);
  if (Array.isArray(searchHits)) pool.push(...searchHits);

  // Stage 2: If no LRCLIB hits yet (e.g. Hindi/collab tracks where artist tags differ), search by clean title alone
  if (pool.filter((r) => r.syncedLyrics || r.plainLyrics).length === 0) {
    const titleOnlyHits = await fetchJsonSafe<LrcLibRecord[]>(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}`,
      3200,
    );
    if (Array.isArray(titleOnlyHits)) pool.push(...titleOnlyHits);
  }

  if (pool.length > 0) {
    const ranked = pool
      .map((cand) => ({
        cand,
        score: scoreLrcCandidate(cand, cleanTitleLower, primaryArtistLower, durationSec),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    if (ranked[0]) {
      const payload = buildSuccessPayload(ranked[0].cand, durationSec);
      if (payload) return cacheAndReturn(payload);
    }
  }

  // Stage 3: Use parallel lyrics.ovh fallback if available
  if (ovhEarly?.lyrics && ovhEarly.lyrics.trim()) {
    const cleaned = ovhEarly.lyrics.replace(/^Paroles de la chanson.*?\n/i, '').trim();
    const lines = parsePlainLyrics(cleaned, durationSec);
    if (lines.length > 0) {
      return cacheAndReturn({
        found: true,
        source: 'lyrics_ovh',
        synced: false,
        lrcText: cleaned,
        lines,
        matchedTrack: cleanTitle,
        matchedArtist: primaryArtist,
      });
    }
  }

  // Honest unavailable state — short negative cache (60s) so retry can pick up transient outages
  return cacheAndReturn(
    {
      found: false,
      source: 'unavailable',
      synced: false,
      lrcText: '',
      lines: [],
    },
    1000 * 60,
  );
}
