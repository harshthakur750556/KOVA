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

function buildSuccessResponse(record: LrcLibRecord, durationSec: number) {
  if (record.syncedLyrics && record.syncedLyrics.trim()) {
    const parsed = parseLrc(record.syncedLyrics);
    if (parsed.length > 0) {
      return NextResponse.json({
        found: true,
        source: 'lrclib',
        synced: true,
        lrcText: record.syncedLyrics,
        lines: parsed,
        matchedTrack: record.trackName || null,
        matchedArtist: record.artistName || null,
      });
    }
  }
  if (record.plainLyrics && record.plainLyrics.trim()) {
    const lines = parsePlainLyrics(record.plainLyrics, record.duration || durationSec);
    return NextResponse.json({
      found: true,
      source: 'lrclib_plain',
      synced: false,
      lrcText: record.plainLyrics,
      lines,
      matchedTrack: record.trackName || null,
      matchedArtist: record.artistName || null,
    });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const rawTitle = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 160);
  const rawArtist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 140);
  const durationSec = Math.max(30, Math.min(3600, Number(req.nextUrl.searchParams.get('duration') || 210)));

  if (!rawTitle) {
    return NextResponse.json({ error: 'Track title is required.' }, { status: 400 });
  }

  const cleanTitle = cleanTrackTitleForSearch(rawTitle) || rawTitle;
  const primaryArtist = extractPrimaryArtist(rawArtist);
  const cleanTitleLower = cleanTitle.toLowerCase();
  const primaryArtistLower = primaryArtist.toLowerCase();

  // Stage 1: Exact LRCLIB match + fuzzy LRCLIB search in parallel for fast accurate results
  const exactParams = new URLSearchParams({
    track_name: cleanTitle,
    artist_name: primaryArtist || rawArtist,
  });
  const searchQuery = [cleanTitle, primaryArtist].filter(Boolean).join(' ');

  const [exactHit, searchHits] = await Promise.all([
    primaryArtist
      ? fetchJsonSafe<LrcLibRecord>(`https://lrclib.net/api/get?${exactParams.toString()}`, 3500)
      : Promise.resolve(null),
    fetchJsonSafe<LrcLibRecord[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(searchQuery)}`,
      4200,
    ),
  ]);

  if (exactHit && exactHit.syncedLyrics?.trim()) {
    const resp = buildSuccessResponse(exactHit, durationSec);
    if (resp) return resp;
  }

  const pool: LrcLibRecord[] = [];
  if (exactHit) pool.push(exactHit);
  if (Array.isArray(searchHits)) pool.push(...searchHits);

  // Stage 2: If no hits yet (e.g. Hindi/collab tracks where artist tags differ), search by clean title alone
  if (pool.filter((r) => r.syncedLyrics || r.plainLyrics).length === 0) {
    const titleOnlyHits = await fetchJsonSafe<LrcLibRecord[]>(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}`,
      3800,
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
      const resp = buildSuccessResponse(ranked[0].cand, durationSec);
      if (resp) return resp;
    }
  }

  // Stage 3: Fallback to real lyrics from lyrics.ovh (never fake/proxy lyrics)
  if (primaryArtist) {
    const ovh = await fetchJsonSafe<{ lyrics?: string }>(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(cleanTitle)}`,
      3500,
    );
    if (ovh?.lyrics && ovh.lyrics.trim()) {
      const cleaned = ovh.lyrics.replace(/^Paroles de la chanson.*?\n/i, '').trim();
      const lines = parsePlainLyrics(cleaned, durationSec);
      if (lines.length > 0) {
        return NextResponse.json({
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
  }

  // Honest unavailable state — ZERO fake or proxy lyrics!
  return NextResponse.json({
    found: false,
    source: 'unavailable',
    synced: false,
    lrcText: '',
    lines: [],
  });
}
