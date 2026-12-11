import type { ExternalPlaylistProvider, LyricLine } from './types';

export function cleanTrackTitleForSearch(title: string): string {
  return title
    .replace(/\((?:feat\.?|ft\.?|with|from|official|remastered|live|acoustic|deluxe|version|bonus|radio edit)[^)]*\)/gi, '')
    .replace(/\[(?:feat\.?|ft\.?|with|from|official|remastered|live|acoustic|deluxe|version|bonus)[^\]]*\]/gi, '')
    .replace(/\s[-–—]\s(?:from|remastered|live|acoustic|radio edit|single version|album version).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPrimaryArtist(artist: string): string {
  return artist
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseLrc(lrc: string): LyricLine[] {
  if (!lrc || !lrc.trim()) return [];
  const lines = lrc.split(/\r?\n/);
  const result: LyricLine[] = [];
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const matches = Array.from(rawLine.matchAll(tagRegex));
    const text = rawLine.replace(tagRegex, '').trim();
    if (matches.length === 0 || !text) continue;
    for (const m of matches) {
      const min = Number(m[1] || 0);
      const sec = Number(m[2] || 0);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw.padEnd(3, '0')) / 1000;
      result.push({ timeSec: Math.max(0, min * 60 + sec + frac), text });
    }
  }
  return result.sort((a, b) => a.timeSec - b.timeSec);
}

export function parsePlainLyrics(plain: string, durationSec = 210): LyricLine[] {
  if (!plain || !plain.trim()) return [];
  const rawLines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return [];
  const usableDur = Math.max(30, durationSec - 12);
  const step = usableDur / rawLines.length;
  return rawLines.map((text, idx) => ({
    timeSec: Math.round(idx * step * 10) / 10,
    text,
  }));
}

export function getActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (currentTimeSec + 0.15 >= lines[i].timeSec) active = i;
    else break;
  }
  return active;
}

export interface LiveLyricStageSnapshot {
  hasLyrics: boolean;
  activeIndex: number;
  currentLine: LyricLine | null;
  nextLine: LyricLine | null;
  phase: 'empty' | 'intro' | 'active';
}

export function getLiveLyricStageSnapshot(
  lines: LyricLine[],
  currentTimeSec: number,
): LiveLyricStageSnapshot {
  if (lines.length === 0) {
    return {
      hasLyrics: false,
      activeIndex: -1,
      currentLine: null,
      nextLine: null,
      phase: 'empty',
    };
  }

  const activeIndex = getActiveLyricIndex(lines, currentTimeSec);
  if (activeIndex < 0) {
    return {
      hasLyrics: true,
      activeIndex: -1,
      currentLine: null,
      nextLine: lines[0] || null,
      phase: 'intro',
    };
  }

  return {
    hasLyrics: true,
    activeIndex,
    currentLine: lines[activeIndex] || null,
    nextLine: lines[activeIndex + 1] || null,
    phase: 'active',
  };
}

export function detectExternalPlaylistProvider(input: string): ExternalPlaylistProvider {
  const lower = input.trim().toLowerCase();
  if (lower.includes('open.spotify.com') || lower.startsWith('spotify:')) return 'spotify';
  if (lower.includes('music.youtube.com') || lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('music.apple.com')) return 'apple_music';
  if (lower.includes('tidal.com')) return 'tidal';
  if (lower.includes('soundcloud.com')) return 'soundcloud';
  return 'm3u';
}

export function parseExternalTracklistText(raw: string): Array<{ artist: string; title: string }> {
  const rows = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        Boolean(l) &&
        !l.startsWith('#EXTM3U') &&
        !l.startsWith('http') &&
        !l.startsWith('/') &&
        !/^[a-zA-Z]:\\/.test(l),
    );

  const out: Array<{ artist: string; title: string }> = [];
  for (const row of rows) {
    let cleaned = row;
    if (cleaned.startsWith('#EXTINF:')) {
      const commaIdx = cleaned.indexOf(',');
      if (commaIdx === -1) continue;
      cleaned = cleaned.slice(commaIdx + 1).trim();
    } else if (cleaned.startsWith('#')) {
      continue;
    }
    cleaned = cleaned.replace(/^\d+[\s.)_-]+/, '').trim();
    if (!cleaned) continue;
    const parts = cleaned.split(/\s[-–—]\s/);
    if (parts.length >= 2) {
      out.push({ artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() });
    } else {
      out.push({ artist: 'External Sync', title: cleaned });
    }
  }
  return out.slice(0, 40);
}
