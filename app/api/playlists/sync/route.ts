import { NextRequest, NextResponse } from 'next/server';
import { pickCoverForSeed } from '@/lib/audio-utils';
import { detectExternalPlaylistProvider, parseExternalTracklistText } from '@/lib/lyrics-engine';
import { fetchSpotifyPublicPlaylist, searchRealMusicBackend } from '@/lib/music-backend';
import type { AudioCodec, ExternalPlaylistProvider, Playlist, Track, TrackSource } from '@/lib/types';

export const runtime = 'nodejs';

interface PlaylistSyncBody {
  urlOrText?: string;
  customName?: string;
  targetCodec?: AudioCodec;
}

interface ExtractedTrackQuery {
  title: string;
  artist?: string;
  query: string;
}

const PROVIDER_LABELS: Record<ExternalPlaylistProvider, string> = {
  spotify: 'Spotify',
  youtube: 'YouTube Music',
  apple_music: 'Apple Music',
  tidal: 'TIDAL HiFi',
  soundcloud: 'SoundCloud',
  m3u: 'M3U8 Import',
};

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\\u0026/g, '&')
    .replace(/\\u0027/g, "'")
    .replace(/\\u003c/g, '<')
    .replace(/\\u003e/g, '>');
}

function cleanTrackTitle(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/\s*\((?:official|lyric|lyrics|audio|music|hq|hd|4k|remaster(?:ed)?|visualizer)[^)]*\)/gi, '')
    .replace(/\s*\[(?:official|lyric|lyrics|audio|music|hq|hd|4k|remaster(?:ed)?|visualizer)[^\]]*\]/gi, '')
    .replace(/\s*[-|–—]\s*(?:topic|vevo)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanArtistName(raw?: string): string {
  if (!raw) return '';
  return decodeHtmlEntities(raw)
    .replace(/\s*-\s*Topic\s*$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Brace-matches a JSON object assigned in inline HTML scripts (e.g. `var ytInitialData = {...};`).
 */
function extractAssignedJsonObject(html: string, markers: string[]): unknown | null {
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx < 0) continue;
    const start = html.indexOf('{', idx + marker.length);
    if (start < 0) continue;
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escape) {
          escape = false;
        } else if (ch === '\\') {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function walkCollect(node: unknown, visitor: (obj: Record<string, unknown>) => void, maxDepth = 40): void {
  if (!node || maxDepth <= 0 || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkCollect(item, visitor, maxDepth - 1);
    return;
  }
  const obj = node as Record<string, unknown>;
  visitor(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      walkCollect(val, visitor, maxDepth - 1);
    }
  }
}

function readRunsText(val: unknown): string {
  if (!val || typeof val !== 'object') return '';
  const obj = val as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as { text?: unknown }).text === 'string' ? (r as { text: string }).text : ''))
      .join('')
      .trim();
  }
  return '';
}

function dedupeQueries(items: ExtractedTrackQuery[], max = 100): ExtractedTrackQuery[] {
  const seen = new Set<string>();
  const out: ExtractedTrackQuery[] = [];
  for (const item of items) {
    const t = cleanTrackTitle(item.title);
    const a = cleanArtistName(item.artist);
    if (t.length < 2) continue;
    const key = `${a.toLowerCase()}::${t.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: t,
      artist: a || undefined,
      query: a ? `${a} ${t}` : t,
    });
    if (out.length >= max) break;
  }
  return out;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const count = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: count }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) break;
        results[idx] = await worker(items[idx], idx);
      }
    }),
  );
  return results;
}

function extractJsonLdScripts(html: string): unknown[] {
  const docs: unknown[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(re)) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      docs.push(JSON.parse(raw));
    } catch {
      // Skip invalid JSON-LD block
    }
  }
  return docs;
}

function extractPageTitle(html: string): string {
  const og = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
  if (og?.[1]) return decodeHtmlEntities(og[1]).trim();
  const t = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return t?.[1] ? decodeHtmlEntities(t[1]).trim() : '';
}

async function extractYouTubePlaylist(rawUrl: string): Promise<{ name: string; queries: ExtractedTrackQuery[] }> {
  const listMatch = rawUrl.match(/[?&]list=([A-Za-z0-9_-]+)/);
  const playlistUrl = listMatch
    ? `https://www.youtube.com/playlist?list=${listMatch[1]}`
    : rawUrl;
  const res = await fetch(playlistUrl, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!res.ok) return { name: '', queries: [] };
  const html = await res.text();

  const rawTitle = extractPageTitle(html).replace(/\s*-\s*YouTube(?:\s*Music)?\s*$/i, '').trim();
  const name = rawTitle && rawTitle.toLowerCase() !== 'youtube' ? rawTitle : '';

  const collected: ExtractedTrackQuery[] = [];
  const initialData = extractAssignedJsonObject(html, [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ]);

  if (initialData) {
    walkCollect(initialData, (obj) => {
      if (obj.playlistVideoRenderer && typeof obj.playlistVideoRenderer === 'object') {
        const vr = obj.playlistVideoRenderer as Record<string, unknown>;
        const title = readRunsText(vr.title);
        const artist = readRunsText(vr.shortBylineText) || readRunsText(vr.longBylineText);
        if (title) {
          collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
        }
      } else if (obj.playlistPanelVideoRenderer && typeof obj.playlistPanelVideoRenderer === 'object') {
        const vr = obj.playlistPanelVideoRenderer as Record<string, unknown>;
        const title = readRunsText(vr.title);
        const artist = readRunsText(vr.shortBylineText) || readRunsText(vr.longBylineText);
        if (title) {
          collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
        }
      } else if (obj.lockupMetadataViewModel && typeof obj.lockupMetadataViewModel === 'object') {
        const lm = obj.lockupMetadataViewModel as {
          title?: { content?: unknown };
          metadata?: {
            contentMetadataViewModel?: {
              metadataRows?: Array<{ metadataParts?: Array<{ text?: { content?: unknown } }> }>;
            };
          };
        };
        const title = typeof lm.title?.content === 'string' ? lm.title.content.trim() : '';
        const rawArtist = lm.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content;
        const artist = typeof rawArtist === 'string' ? rawArtist.trim() : '';
        if (title) {
          const cleanT = cleanTrackTitle(title);
          const hasArtistInTitle = cleanT.includes(' - ') || (artist && cleanT.toLowerCase().includes(artist.toLowerCase()));
          collected.push({
            title,
            artist: hasArtistInTitle ? undefined : artist,
            query: hasArtistInTitle || !artist ? cleanT : `${artist} ${cleanT}`,
          });
        }
      } else if (obj.musicResponsiveListItemRenderer && typeof obj.musicResponsiveListItemRenderer === 'object') {
        const mr = obj.musicResponsiveListItemRenderer as Record<string, unknown>;
        const flexCols = Array.isArray(mr.flexColumns) ? mr.flexColumns : [];
        const col0 = flexCols[0] as { musicResponsiveListItemFlexColumnRenderer?: { text?: unknown } } | undefined;
        const col1 = flexCols[1] as { musicResponsiveListItemFlexColumnRenderer?: { text?: unknown } } | undefined;
        const title = readRunsText(col0?.musicResponsiveListItemFlexColumnRenderer?.text);
        const rawArtist = readRunsText(col1?.musicResponsiveListItemFlexColumnRenderer?.text);
        const artist = rawArtist.split('•')[0]?.trim() || '';
        if (title) {
          collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
        }
      }
    });
  }

  // Fallback regex sweep if JSON parsing skipped anything
  if (collected.length < 5) {
    for (const m of html.matchAll(/"playlistVideoRenderer":\{"videoId":"[^"]+"[\s\S]{0,600}?"title":\{"runs":\[\{"text":"([^"]+)"\}/g)) {
      if (m[1]) collected.push({ title: m[1], query: m[1] });
    }
  }

  return { name, queries: dedupeQueries(collected, 100) };
}

async function extractAppleMusicPlaylist(rawUrl: string): Promise<{ name: string; queries: ExtractedTrackQuery[] }> {
  const res = await fetch(rawUrl, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!res.ok) return { name: '', queries: [] };
  const html = await res.text();

  const rawTitle = extractPageTitle(html)
    .replace(/\s*[-–]\s*Apple\s*Music\s*$/i, '')
    .replace(/\s*on\s*Apple\s*Music\s*$/i, '')
    .trim();
  let name = rawTitle;
  const collected: ExtractedTrackQuery[] = [];

  // 1. JSON-LD MusicPlaylist / MusicAlbum blocks
  for (const doc of extractJsonLdScripts(html)) {
    walkCollect(doc, (obj) => {
      const t = String(obj['@type'] || '');
      if (t === 'MusicPlaylist' || t === 'MusicAlbum') {
        if (!name && typeof obj.name === 'string') name = obj.name;
        const tracks = Array.isArray(obj.track)
          ? obj.track
          : obj.track && typeof obj.track === 'object' && Array.isArray((obj.track as { itemListElement?: unknown[] }).itemListElement)
            ? (obj.track as { itemListElement: unknown[] }).itemListElement
            : [];
        for (const tr of tracks) {
          const itemObj = (tr && typeof tr === 'object' && 'item' in (tr as Record<string, unknown>)
            ? (tr as { item?: unknown }).item
            : tr) as Record<string, unknown> | undefined;
          if (!itemObj) continue;
          const title = typeof itemObj.name === 'string' ? itemObj.name : '';
          let artist = '';
          if (typeof itemObj.byArtist === 'string') artist = itemObj.byArtist;
          else if (itemObj.byArtist && typeof itemObj.byArtist === 'object') {
            const ba = itemObj.byArtist as Record<string, unknown>;
            if (typeof ba.name === 'string') artist = ba.name;
            else if (Array.isArray(itemObj.byArtist) && typeof (itemObj.byArtist[0] as { name?: unknown })?.name === 'string') {
              artist = String((itemObj.byArtist[0] as { name: string }).name);
            }
          }
          if (title) collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
        }
      }
    });
  }

  // 2. Apple serialized-server-data JSON script (richest source for public Apple Music playlists!)
  const serializedMatch = html.match(
    /<script[^>]*id=["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script>/i,
  );
  if (serializedMatch?.[1]) {
    try {
      const parsed = JSON.parse(serializedMatch[1]);
      walkCollect(parsed, (obj) => {
        if (
          typeof obj.title === 'string' &&
          (typeof obj.artistName === 'string' || Array.isArray(obj.subtitleLinks)) &&
          (obj.contentDescriptor || obj.trackNumber !== undefined || obj.duration !== undefined)
        ) {
          const artist =
            typeof obj.artistName === 'string'
              ? obj.artistName
              : Array.isArray(obj.subtitleLinks)
                ? String((obj.subtitleLinks[0] as { title?: unknown })?.title || '')
                : '';
          if (obj.title && artist) {
            collected.push({ title: obj.title, artist, query: `${artist} ${obj.title}` });
          }
        }
      });
    } catch {
      // Ignore malformed embedded JSON
    }
  }

  return { name, queries: dedupeQueries(collected, 100) };
}

async function extractSoundCloudPlaylist(rawUrl: string): Promise<{ name: string; queries: ExtractedTrackQuery[] }> {
  const res = await fetch(rawUrl, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!res.ok) return { name: '', queries: [] };
  const html = await res.text();

  let name = extractPageTitle(html)
    .replace(/\s*by\s+.+?\s*\|\s*Listen online.*$/i, '')
    .replace(/\s*\|\s*SoundCloud\s*$/i, '')
    .trim();
  const collected: ExtractedTrackQuery[] = [];

  const hydrationIdx = html.indexOf('window.__sc_hydration = ');
  if (hydrationIdx >= 0) {
    const start = html.indexOf('[', hydrationIdx);
    const end = html.indexOf(';</script>', start);
    if (start >= 0 && end > start) {
      try {
        const hydration = JSON.parse(html.slice(start, end)) as unknown[];
        walkCollect(hydration, (obj) => {
          if (obj.kind === 'playlist' && Array.isArray(obj.tracks)) {
            if (!name && typeof obj.title === 'string') name = obj.title;
            for (const tr of obj.tracks) {
              if (!tr || typeof tr !== 'object') continue;
              const rec = tr as Record<string, unknown>;
              const title = typeof rec.title === 'string' ? rec.title : '';
              const user = rec.user as { username?: unknown } | undefined;
              const artist = typeof user?.username === 'string' ? user.username : '';
              if (title) collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
            }
          }
        });
      } catch {
        // Ignore hydration parse error
      }
    }
  }

  // Fallback <meta itemprop="name"> list inside <noscript>
  if (collected.length === 0) {
    for (const m of html.matchAll(/<a[^>]*itemprop=["']url["'][^>]*>([^<]+)<\/a>/gi)) {
      const txt = decodeHtmlEntities(m[1] || '').trim();
      if (txt.length >= 3) collected.push({ title: txt, query: txt });
    }
  }

  return { name, queries: dedupeQueries(collected, 60) };
}

async function extractTidalPlaylist(rawUrl: string): Promise<{ name: string; queries: ExtractedTrackQuery[] }> {
  const res = await fetch(rawUrl, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!res.ok) return { name: '', queries: [] };
  const html = await res.text();

  let name = extractPageTitle(html).replace(/\s*[-–|]\s*TIDAL\s*$/i, '').trim();
  const collected: ExtractedTrackQuery[] = [];

  for (const doc of extractJsonLdScripts(html)) {
    walkCollect(doc, (obj) => {
      const t = String(obj['@type'] || '');
      if (t === 'MusicPlaylist' || t === 'MusicAlbum') {
        if (!name && typeof obj.name === 'string') name = obj.name;
        const tracks = Array.isArray(obj.track) ? obj.track : [];
        for (const tr of tracks) {
          if (!tr || typeof tr !== 'object') continue;
          const rec = tr as Record<string, unknown>;
          const title = typeof rec.name === 'string' ? rec.name : '';
          const byArtist = rec.byArtist as { name?: unknown } | undefined;
          const artist = typeof byArtist?.name === 'string' ? byArtist.name : '';
          if (title) collected.push({ title, artist, query: artist ? `${artist} ${title}` : title });
        }
      }
    });
  }

  return { name, queries: dedupeQueries(collected, 100) };
}

async function extractSpotifySingleOrAlbum(rawUrl: string): Promise<{ name: string; queries: ExtractedTrackQuery[] }> {
  const oembedRes = await fetch(
    `https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`,
    { signal: AbortSignal.timeout(6000), cache: 'no-store' },
  );
  if (!oembedRes.ok) return { name: '', queries: [] };
  const data = (await oembedRes.json()) as { title?: string };
  const title = data.title?.trim() || '';
  if (!title) return { name: '', queries: [] };
  return { name: title, queries: [{ title, query: title }] };
}

export async function POST(req: NextRequest) {
  let body: PlaylistSyncBody;
  try {
    body = (await req.json()) as PlaylistSyncBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const raw = typeof body.urlOrText === 'string' ? body.urlOrText.trim() : '';
  if (!raw || raw.length > 24_000) {
    return NextResponse.json(
      { error: 'Provide a Spotify, YouTube Music, Apple Music, Tidal, SoundCloud URL or M3U8 tracklist.' },
      { status: 400 },
    );
  }

  const isUrl = /^https?:\/\//i.test(raw) || raw.startsWith('spotify:');
  const provider: ExternalPlaylistProvider = detectExternalPlaylistProvider(raw);
  const codec: AudioCodec = body.targetCodec || 'FLAC';

  // 1. Live real Spotify public playlist extraction (up to 100 tracks)
  if (isUrl && provider === 'spotify') {
    const liveSpotify = await fetchSpotifyPublicPlaylist(raw, {
      codec,
      enrichTopArtwork: 12,
    });
    if (liveSpotify && liveSpotify.tracks.length > 0) {
      const playlist: Playlist = {
        ...liveSpotify.playlist,
        name: body.customName?.trim() || liveSpotify.playlist.name,
      };
      return NextResponse.json({
        ok: true,
        provider: 'spotify',
        providerLabel: 'Spotify',
        playlist,
        tracks: liveSpotify.tracks,
      });
    }
  }

  const now = new Date().toISOString();
  const trackSource: TrackSource = provider === 'spotify' ? 'spotify' : provider === 'youtube' ? 'youtube' : 'external';
  let playlistName = body.customName?.trim() || `${PROVIDER_LABELS[provider]} Imported Playlist`;
  let tracks: Track[] = [];

  if (!isUrl) {
    // Raw M3U / plain-text tracklist (up to 100 real tracks)
    const parsed = parseExternalTracklistText(raw);
    if (parsed.length === 0) {
      return NextResponse.json({ error: 'No tracks could be parsed from that tracklist.' }, { status: 400 });
    }
    const entries = parsed.slice(0, 100);
    const resolved = await mapWithConcurrency(entries, 6, async (entry, idx) => {
      const hits = await searchRealMusicBackend(`${entry.artist} ${entry.title}`, 1);
      if (hits[0]) {
        return {
          ...hits[0],
          codec,
          source: trackSource,
          addedAt: now,
        };
      }
      const seed = `${entry.artist}::${entry.title}::${provider}`;
      const { coverUrl, preset } = pickCoverForSeed(seed);
      return {
        id: `kova-ext-${provider}-${Date.now().toString(36)}-${idx}`,
        title: entry.title,
        artist: entry.artist,
        album: playlistName,
        year: new Date().getFullYear(),
        durationSec: 214,
        codec,
        bitDepth: codec === 'DSD64' ? 1 : 24,
        sampleRateKhz: codec === 'DSD64' ? 2822.4 : 96,
        bitrateKbps: 2880,
        fileSizeBytes: 62_000_000,
        coverUrl,
        source: trackSource,
        synthPreset: preset,
        liked: false,
        offlineCached: false,
        addedAt: now,
      } satisfies Track;
    });
    const seenIds = new Set<string>();
    tracks = resolved.filter((t) => {
      if (seenIds.has(t.id)) return false;
      seenIds.add(t.id);
      return true;
    });
    if (!body.customName?.trim()) playlistName = 'Imported External Playlist';
  } else {
    let extracted: { name: string; queries: ExtractedTrackQuery[] } = { name: '', queries: [] };

    try {
      if (provider === 'youtube') {
        extracted = await extractYouTubePlaylist(raw);
      } else if (provider === 'apple_music') {
        extracted = await extractAppleMusicPlaylist(raw);
      } else if (provider === 'soundcloud') {
        extracted = await extractSoundCloudPlaylist(raw);
      } else if (provider === 'tidal') {
        extracted = await extractTidalPlaylist(raw);
      } else if (provider === 'spotify') {
        extracted = await extractSpotifySingleOrAlbum(raw);
      }
    } catch {
      extracted = { name: '', queries: [] };
    }

    if (extracted.name && !body.customName?.trim()) {
      playlistName = extracted.name;
    }

    if (extracted.queries.length === 0) {
      const hint =
        provider === 'apple_music'
          ? 'Could not read tracks from that Apple Music link (it may be private or region-locked). Paste the song list as "Artist - Title" lines instead.'
          : provider === 'tidal'
            ? 'Could not read tracks from that TIDAL link directly because TIDAL blocks public scraping. Paste the song list as "Artist - Title" lines instead.'
            : provider === 'soundcloud'
              ? 'Could not read tracks from that SoundCloud link. Confirm it is a public set/playlist or paste the tracklist lines.'
              : provider === 'youtube'
                ? 'Could not read tracks from that YouTube / YouTube Music link. Confirm the playlist is set to Public or Unlisted (not Private).'
                : 'Could not read tracks from that Spotify link. Confirm the playlist is Public and try again.';
      return NextResponse.json({ error: hint }, { status: 422 });
    }

    const resolved = await mapWithConcurrency(extracted.queries, 6, async (item) => {
      const hits = await searchRealMusicBackend(item.query, 1);
      return hits[0] || null;
    });

    const seenIds = new Set<string>();
    tracks = resolved
      .filter((t): t is Track => Boolean(t))
      .filter((t) => {
        if (seenIds.has(t.id)) return false;
        seenIds.add(t.id);
        return true;
      })
      .map((t) => ({
        ...t,
        codec,
        source: trackSource,
        externalUrl: raw,
      }));
  }

  if (tracks.length === 0) {
    return NextResponse.json(
      { error: 'Found the playlist link, but no matching playable songs could be resolved.' },
      { status: 422 },
    );
  }

  const playlist: Playlist = {
    id: `pl-ext-${provider}-${Date.now().toString(36)}`,
    name: playlistName.slice(0, 80),
    description: `Synced from ${PROVIDER_LABELS[provider]} · ${tracks.length} playable tracks`,
    coverUrl: tracks[0]?.coverUrl,
    trackIds: tracks.map((t) => t.id),
    createdAt: now,
    updatedAt: now,
    sourceProvider: provider,
    externalUrl: isUrl ? raw : undefined,
    autoSync: true,
    lastSyncedAt: now,
  };

  return NextResponse.json({
    ok: true,
    provider,
    providerLabel: PROVIDER_LABELS[provider],
    playlist,
    tracks,
  });
}
