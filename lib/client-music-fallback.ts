import type {
  ArtistPageData,
  ArtistProfile,
  AudioSourceId,
  DiscoverGenreTab,
  LiveAlbumCard,
  RankedArtistEntry,
  Track,
} from './types';
import { resolveApiUrl } from './api-url';
import { isFullLengthDuration, isKnownPreviewClipUrl } from './sources-config';
import { parseLrc, parsePlainLyrics } from './lyrics-engine';
import { scoreTrackMatch, stripTrackTitleMetadataNoise } from './track-matcher';
import {
  artistNamesMatchForLookup,
  isNoiseTributeTrack,
  stripArtistChannelSuffix,
  trackMatchesArtist,
} from './artist-parser';
import { rankSearchTracks, type SearchMode } from './search-engine';

const AUDIUS_NODES = [
  'https://api.audius.co',
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.reallyaweso.me',
  'https://pipedapi.tokhmi.xyz',
];

const SAAVN_MIRROR_HOSTS = [
  'https://jiosavan-api-with-playlist.vercel.app',
  'https://saavn.sumit.co',
];

const ARCHIVE_ORG_BASE = 'https://archive.org';
const LRCLIB_BASE = 'https://lrclib.net/api';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/harshthakur750556/KOVA/releases/latest';

export interface ClientDirectAudioCandidate {
  url: string;
  sourceId: AudioSourceId;
  sourceLabel: string;
  durationSec: number | null;
}

export interface SourceHealthSummary {
  jamendoConfigured: boolean;
  saavnMirrors: number;
  audiusReady: boolean;
  archiveOrgReady: boolean;
  soundcloudReady: boolean;
  invidiousMirrors: number;
  pipedMirrors: number;
}

const SOURCE_HEALTH_CACHE_TTL_MS = 60_000;
const SOURCE_HEALTH_FAILURE_TTL_MS = 15_000;
const SOURCE_HEALTH_TIMEOUT_MS = 4_000;

let cachedSourceHealth: { summary: SourceHealthSummary | null; expiresAt: number } | null = null;
let inFlightSourceHealth: Promise<SourceHealthSummary | null> | null = null;

const clientHostCooldowns = new Map<string, number>();

function isHostCoolingDown(host: string): boolean {
  const until = clientHostCooldowns.get(host);
  if (!until) return false;
  if (until <= Date.now()) {
    clientHostCooldowns.delete(host);
    return false;
  }
  return true;
}

function markHostCooldown(host: string, cooldownMs = 120_000): void {
  clientHostCooldowns.set(host, Date.now() + cooldownMs);
}

export function decodeHtmlEntitiesBasic(input: string): string {
  if (!input || !input.includes('&')) return input;
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&#x0*27;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _m;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _m;
    });
}

function normalizeSourceHealthPayload(raw: unknown): SourceHealthSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const sources = (raw as { sources?: unknown }).sources;
  if (!sources || typeof sources !== 'object') return null;
  const s = sources as Record<string, unknown>;
  return {
    jamendoConfigured: Boolean(s.jamendoConfigured),
    saavnMirrors:
      typeof s.saavnMirrors === 'number' && Number.isFinite(s.saavnMirrors)
        ? Math.max(0, Math.floor(s.saavnMirrors))
        : 0,
    audiusReady: Boolean(s.audiusReady),
    archiveOrgReady: Boolean(s.archiveOrgReady),
    soundcloudReady: Boolean(s.soundcloudReady),
    invidiousMirrors:
      typeof s.invidiousMirrors === 'number' && Number.isFinite(s.invidiousMirrors)
        ? Math.max(0, Math.floor(s.invidiousMirrors))
        : 0,
    pipedMirrors:
      typeof s.pipedMirrors === 'number' && Number.isFinite(s.pipedMirrors)
        ? Math.max(0, Math.floor(s.pipedMirrors))
        : 0,
  };
}

export async function fetchSourceHealthSummary(
  options?: { forceRefresh?: boolean; fetchImpl?: typeof fetch },
): Promise<SourceHealthSummary | null> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const fetchFn = options?.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
  if (!fetchFn) return null;

  if (!forceRefresh && cachedSourceHealth && cachedSourceHealth.expiresAt > Date.now()) {
    return cachedSourceHealth.summary;
  }
  if (!forceRefresh && inFlightSourceHealth) {
    return inFlightSourceHealth;
  }

  const reqPromise = (async (): Promise<SourceHealthSummary | null> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), SOURCE_HEALTH_TIMEOUT_MS) : null;
    try {
      const res = await fetchFn(resolveApiUrl('/api/health'), {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (!res.ok) {
        cachedSourceHealth = { summary: null, expiresAt: Date.now() + SOURCE_HEALTH_FAILURE_TTL_MS };
        return null;
      }
      const data = await res.json().catch(() => null);
      const summary = normalizeSourceHealthPayload(data);
      cachedSourceHealth = {
        summary,
        expiresAt: Date.now() + (summary ? SOURCE_HEALTH_CACHE_TTL_MS : SOURCE_HEALTH_FAILURE_TTL_MS),
      };
      return summary;
    } catch {
      cachedSourceHealth = { summary: null, expiresAt: Date.now() + SOURCE_HEALTH_FAILURE_TTL_MS };
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  })().finally(() => {
    if (inFlightSourceHealth === reqPromise) {
      inFlightSourceHealth = null;
    }
  });

  if (!forceRefresh) {
    inFlightSourceHealth = reqPromise;
  }
  return reqPromise;
}

export function resetSourceHealthSummaryCache(): void {
  cachedSourceHealth = null;
  inFlightSourceHealth = null;
}

export function toFeatureRegistrySourceHealth(summary: SourceHealthSummary | null | undefined):
  | Partial<
      Record<
        | 'jiosaavn'
        | 'saavn_mirror'
        | 'audius'
        | 'archive_org'
        | 'soundcloud'
        | 'invidious'
        | 'piped'
        | 'invidious_piped'
        | 'jamendo'
        | 'youtube_music',
        { status: 'active' | 'degraded' | 'unavailable'; detail?: string }
      >
    >
  | undefined {
  if (!summary) return undefined;
  const invPipedTotal = summary.invidiousMirrors + summary.pipedMirrors;
  return {
    saavn_mirror: {
      status: summary.saavnMirrors > 0 ? 'active' : 'degraded',
      detail:
        summary.saavnMirrors > 0
          ? `${summary.saavnMirrors} Saavn mirror${summary.saavnMirrors === 1 ? '' : 's'} active`
          : 'Saavn mirrors unavailable / rate-limited',
    },
    audius: {
      status: summary.audiusReady ? 'active' : 'degraded',
      detail: summary.audiusReady ? 'Open MP3 API reachable' : 'Audius node unavailable',
    },
    archive_org: {
      status: summary.archiveOrgReady ? 'active' : 'degraded',
      detail: summary.archiveOrgReady ? 'Open MP3 catalog reachable' : 'Archive.org unreachable',
    },
    soundcloud: {
      status: summary.soundcloudReady ? 'active' : 'degraded',
      detail: summary.soundcloudReady
        ? 'Unencrypted HLS resolver ready (Android / Safari)'
        : 'SoundCloud resolver degraded / unavailable',
    },
    jamendo: {
      status: summary.jamendoConfigured ? 'active' : 'degraded',
      detail: summary.jamendoConfigured
        ? 'Configured via JAMENDO_CLIENT_ID'
        : 'Requires JAMENDO_CLIENT_ID',
    },
    invidious: {
      status: summary.invidiousMirrors > 0 ? 'active' : 'degraded',
      detail:
        summary.invidiousMirrors > 0
          ? `${summary.invidiousMirrors} mirror${summary.invidiousMirrors === 1 ? '' : 's'} reachable`
          : 'Community mirrors rate-limited',
    },
    piped: {
      status: summary.pipedMirrors > 0 ? 'active' : 'degraded',
      detail:
        summary.pipedMirrors > 0
          ? `${summary.pipedMirrors} mirror${summary.pipedMirrors === 1 ? '' : 's'} reachable`
          : 'Community mirrors rate-limited',
    },
    invidious_piped: {
      status: invPipedTotal > 0 ? 'active' : 'degraded',
      detail:
        invPipedTotal > 0
          ? `${summary.invidiousMirrors} Invidious / ${summary.pipedMirrors} Piped mirror${invPipedTotal === 1 ? '' : 's'} reachable`
          : 'Community mirrors rate-limited',
    },
  };
}

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function buildCuratedStudioFallbackTracks(): Track[] {
  const nowIso = new Date().toISOString();
  const baseCover = '/pwa-512x512.png';
  return [
    {
      id: 'audius_fallback_1',
      title: 'Midnight Horizon (Studio Session)',
      artist: 'KOVA Ensemble',
      album: 'Nocturne Sessions',
      year: 2026,
      durationSec: 214,
      codec: 'FLAC',
      bitDepth: 24,
      sampleRateKhz: 96,
      bitrateKbps: 1411,
      fileSizeBytes: 0,
      coverUrl: baseCover,
      source: 'vault',
      genre: 'Electronic',
      synthPreset: 'solstice',
      addedAt: nowIso,
    },
    {
      id: 'audius_fallback_2',
      title: 'Amber Skylight',
      artist: 'Sora & KOVA',
      album: 'Daybreak',
      year: 2026,
      durationSec: 196,
      codec: 'FLAC',
      bitDepth: 24,
      sampleRateKhz: 96,
      bitrateKbps: 1411,
      fileSizeBytes: 0,
      coverUrl: baseCover,
      source: 'vault',
      genre: 'Chill',
      synthPreset: 'velvet',
      addedAt: nowIso,
    },
    {
      id: 'audius_fallback_3',
      title: 'Velvet Overdrive',
      artist: 'Niko Pulse',
      album: 'Tokyo Drift Tape',
      year: 2025,
      durationSec: 208,
      codec: 'AAC',
      bitDepth: 16,
      sampleRateKhz: 48,
      bitrateKbps: 320,
      fileSizeBytes: 0,
      coverUrl: baseCover,
      source: 'vault',
      genre: 'Pop',
      synthPreset: 'chrome',
      addedAt: nowIso,
    },
    {
      id: 'audius_fallback_4',
      title: 'Glass Rain',
      artist: 'Haruto',
      album: 'Quiet Rain',
      year: 2025,
      durationSec: 184,
      codec: 'FLAC',
      bitDepth: 24,
      sampleRateKhz: 48,
      bitrateKbps: 1411,
      fileSizeBytes: 0,
      coverUrl: baseCover,
      source: 'vault',
      genre: 'Lo-Fi',
      synthPreset: 'mineral',
      addedAt: nowIso,
    },
  ];
}

function buildFallbackGenres(): DiscoverGenreTab[] {
  return [
    { id: 'all', label: 'All Genres' },
    { id: 'electronic', label: 'Electronic' },
    { id: 'hip-hop', label: 'Hip-Hop / Rap' },
    { id: 'pop', label: 'Pop' },
    { id: 'chill', label: 'Chill & Lo-Fi' },
    { id: 'rock', label: 'Rock' },
    { id: 'indie', label: 'Indie' },
    { id: 'ambient', label: 'Ambient' },
  ];
}

interface AudiusRawTrack {
  id?: string;
  title?: string;
  genre?: string;
  duration?: number;
  play_count?: number;
  orig_filename?: string;
  is_delete?: boolean;
  is_available?: boolean;
  is_streamable?: boolean;
  streamable?: boolean;
  release_date?: string;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
  user?: {
    id?: string;
    name?: string;
    handle?: string;
    is_verified?: boolean;
    profile_picture?: { '480x480'?: string };
  };
  stream?: { url?: string };
}

function mapAudiusTrack(raw: AudiusRawTrack): Track | null {
  const id = (raw.id || '').trim();
  const title = (raw.title || '').trim();
  const artist = (raw.user?.name || raw.user?.handle || 'Independent Artist').trim();
  if (!id || !title) return null;
  const coverUrl =
    raw.artwork?.['480x480'] ||
    raw.artwork?.['1000x1000'] ||
    raw.artwork?.['150x150'] ||
    raw.user?.profile_picture?.['480x480'] ||
    '/pwa-512x512.png';
  const directStream =
    raw.stream?.url || `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=KOVA`;
  const yearMatch = (raw.release_date || '').match(/\d{4}/);
  const year = yearMatch ? Number(yearMatch[0]) : new Date().getFullYear();

  return {
    id: `audius_${id}`,
    title,
    artist,
    album: raw.genre ? `${raw.genre} Singles` : 'Audius Studio',
    year,
    durationSec: Math.max(30, Math.round(raw.duration || 180)),
    codec: 'MP3',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    bitrateKbps: 320,
    fileSizeBytes: 0,
    coverUrl,
    source: 'external',
    streamUrl: directStream,
    directFullAudioUrl: directStream,
    genre: raw.genre || 'Electronic',
    synthPreset: 'solstice',
    addedAt: new Date().toISOString(),
  };
}

async function fetchJsonDirect(url: string, nativeFetch: typeof fetch, timeoutMs = 4200): Promise<unknown | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await nativeFetch(url, {
      method: 'GET',
      mode: 'cors',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchAudiusTrending(limit: number, genre: string | undefined, nativeFetch: typeof fetch): Promise<Track[]> {
  const params = new URLSearchParams({
    app_name: 'KOVA',
    limit: String(Math.min(40, Math.max(10, limit))),
  });
  if (genre && genre !== 'all' && genre !== 'All Genres') {
    params.set('genre', genre);
  }
  for (const base of AUDIUS_NODES) {
    const json = (await fetchJsonDirect(`${base}/v1/tracks/trending?${params.toString()}`, nativeFetch)) as {
      data?: AudiusRawTrack[];
    } | null;
    const rows = Array.isArray(json?.data) ? json.data : [];
    const mapped = rows.map(mapAudiusTrack).filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) return mapped;
  }
  return [];
}

async function fetchAudiusSearch(query: string, limit: number, nativeFetch: typeof fetch): Promise<Track[]> {
  const params = new URLSearchParams({
    app_name: 'KOVA',
    query,
    limit: String(Math.min(30, Math.max(8, limit))),
  });
  for (const base of AUDIUS_NODES) {
    const json = (await fetchJsonDirect(`${base}/v1/tracks/search?${params.toString()}`, nativeFetch)) as {
      data?: AudiusRawTrack[];
    } | null;
    const rows = Array.isArray(json?.data) ? json.data : [];
    const mapped = rows.map(mapAudiusTrack).filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) return mapped;
  }
  return [];
}

async function fetchItunesJsonp(
  term: string,
  limit = 15,
  attribute?: 'songTerm' | 'artistTerm' | 'albumTerm',
): Promise<Track[]> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return [];
  return new Promise((resolve) => {
    const cbName = `__kovaItunesCb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    let settled = false;
    const cleanup = (script?: HTMLScriptElement) => {
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        (window as unknown as Record<string, unknown>)[cbName] = undefined;
      }
      if (script && script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup(scriptEl);
      resolve([]);
    }, 3800);

    (window as unknown as Record<string, (data: unknown) => void>)[cbName] = (payload: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup(scriptEl);
      const results = Array.isArray((payload as { results?: unknown[] })?.results)
        ? ((payload as { results: Array<Record<string, unknown>> }).results)
        : [];
      const tracks: Track[] = [];
      for (const item of results) {
        if (item.wrapperType !== 'track' || !item.trackName || !item.artistName) continue;
        const art = String(item.artworkUrl100 || '').replace('100x100bb', '600x600bb');
        const year = item.releaseDate ? Number(String(item.releaseDate).slice(0, 4)) || 2024 : 2024;
        tracks.push({
          id: `itunes_${String(item.trackId || Math.random())}`,
          title: String(item.trackName),
          artist: String(item.artistName),
          album: String(item.collectionName || 'Single'),
          year,
          durationSec: Math.max(30, Math.round(Number(item.trackTimeMillis || 180_000) / 1000)),
          codec: 'AAC',
          bitDepth: 16,
          sampleRateKhz: 44.1,
          bitrateKbps: 256,
          fileSizeBytes: 0,
          coverUrl: art || '/pwa-512x512.png',
          source: 'external',
          genre: String(item.primaryGenreName || 'Pop'),
          synthPreset: 'solstice',
          addedAt: new Date().toISOString(),
        });
      }
      resolve(tracks);
    };

    const attrParam = attribute ? `&attribute=${attribute}` : '';
    const scriptEl = document.createElement('script');
    scriptEl.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song${attrParam}&limit=${limit}&callback=${cbName}`;
    scriptEl.async = true;
    scriptEl.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup(scriptEl);
      resolve([]);
    };
    document.head.appendChild(scriptEl);
  });
}

function summarizeArtistsAndAlbums(tracks: Track[]): {
  topArtists: ArtistProfile[];
  featuredAlbums: LiveAlbumCard[];
} {
  const artistMap = new Map<string, ArtistProfile>();
  const artistCounts = new Map<string, number>();
  const albumMap = new Map<string, LiveAlbumCard>();

  for (const t of tracks) {
    const rawArtist = (t.artist || '').split(/,|&|\bfeat\.|\bft\./i)[0]?.trim() || t.artist?.trim() || '';
    const aKey = rawArtist.toLowerCase();
    const hasCover = Boolean(t.coverUrl && /^https?:\/\//i.test(t.coverUrl.trim()));
    if (aKey) {
      artistCounts.set(aKey, (artistCounts.get(aKey) || 0) + 1);
      if (!artistMap.has(aKey) && hasCover) {
        artistMap.set(aKey, {
          id: `artist_${artistMap.size + 1}`,
          name: rawArtist,
          imageUrl: t.coverUrl,
          genre: t.genre || 'Trending',
          monthlyLabel: t.genre || 'Featured',
          source: 'itunes',
        });
      }
    }
    const alKey = `${(t.album || '').trim().toLowerCase()}__${aKey}`;
    if (t.album && hasCover && !albumMap.has(alKey)) {
      albumMap.set(alKey, {
        id: `album_${albumMap.size + 1}`,
        title: t.album,
        artist: rawArtist || t.artist,
        year: t.year || new Date().getFullYear(),
        coverUrl: t.coverUrl,
        trackCount: tracks.filter((x) => x.album === t.album && x.artist === t.artist).length || 1,
        source: 'itunes',
      });
    }
  }

  for (const [key, prof] of artistMap.entries()) {
    const count = artistCounts.get(key) || 1;
    if (count > 1) {
      prof.monthlyLabel = `${count} top tracks`;
    }
  }

  return {
    topArtists: Array.from(artistMap.values()).slice(0, 14),
    featuredAlbums: Array.from(albumMap.values()).slice(0, 14),
  };
}

const ARCHIVE_NOISE_RE =
  /\b(?:voa|voice of america|radio|podcast|1\s*hour|10\s*hours?|hours?\s+loop|nonstop|non-stop|megamix|dj\s+mix|dj\s+set|continuous\s+mix|loop(?:ed)?|interview|news|broadcast|episode|audiobook|lecture|sermon|speeches?|commentary|reaction|tutorial|karaoke|instrumental|cover|nightcore|slowed|reverb|sped\s*up|8d\s+audio|ringtone|teaser|trailer|snippet|preview)\b/i;

const AUDIUS_VARIANT_RE =
  /\b(?:cover|remix|flip|bootleg|rework|refix|mashup|slowed|reverb|sped\s*up|nightcore|karaoke|instrumental|8d\s+audio|1\s*hour|loop|snippet|preview|teaser|trailer|podcast|radio|edit\s+audio|vip\s+mix|club\s+mix|extended\s+mix|dj\s+mix|lofi|lo-fi|acoustic|unplugged|live)\b/i;

const YT_ID_TAG_RE = /\[[a-zA-Z0-9_-]{11}\]/;

function normalizeSimpleTokens(text: string): string[] {
  return decodeHtmlEntitiesBasic(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function parseArchiveLengthSec(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const text = String(raw || '').trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const val = Number(text);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const parts = text.split(':').map((p) => Number(p));
  if (parts.length >= 2 && parts.length <= 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }
  return null;
}

function isBlockedNoiseForTarget(candidateText: string, targetTitle: string, pattern: RegExp): boolean {
  const match = candidateText.match(pattern);
  if (!match) return false;
  const lowTarget = (targetTitle || '').toLowerCase();
  const matchedWord = match[0].toLowerCase().trim();
  return !lowTarget.includes(matchedWord);
}

function isHostAllowedAfterFetch(res: Response | null, host: string): boolean {
  if (!res) {
    markHostCooldown(host, 60_000);
    return false;
  }
  if (res.status === 402 || res.status === 403 || res.status === 404 || res.status === 410 || res.status === 429 || res.status >= 500) {
    markHostCooldown(host, res.status === 429 ? 180_000 : 120_000);
    return false;
  }
  return res.ok;
}

async function fetchJsonWithCooldown(
  host: string,
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<unknown | null> {
  if (isHostCoolingDown(host)) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      mode: 'cors',
      signal: controller?.signal,
    });
    if (!isHostAllowedAfterFetch(res, host)) return null;
    const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
    if (ct && !ct.includes('json') && !ct.includes('text/plain')) {
      markHostCooldown(host, 120_000);
      return null;
    }
    return await res.json();
  } catch {
    markHostCooldown(host, 60_000);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function resolveSaavnMirrorDirectClient(params: {
  title: string;
  artist: string;
  durationSec?: number;
  quality?: string;
  asSourceId?: AudioSourceId;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ClientDirectAudioCandidate[]> {
  const fetchFn = params.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
  if (!fetchFn) return [];
  const cleanTitle = stripTrackTitleMetadataNoise(params.title) || params.title.trim();
  const primaryArtist = (params.artist.split(',')[0] || params.artist || '').trim();
  if (!cleanTitle) return [];
  const q = encodeURIComponent(`${cleanTitle} ${primaryArtist}`.trim());
  const timeoutMs = params.timeoutMs ?? 3600;
  const targetSourceId: AudioSourceId = params.asSourceId || 'saavn_mirror';

  for (const host of SAAVN_MIRROR_HOSTS) {
    const json = (await fetchJsonWithCooldown(
      host,
      `${host}/api/search/songs?query=${q}&limit=10`,
      fetchFn,
      timeoutMs,
    )) as {
      data?: {
        results?: Array<{
          name?: string;
          title?: string;
          duration?: number | string;
          language?: string;
          label?: string;
          album?: { name?: string };
          primaryArtists?: string;
          artists?: { primary?: Array<{ name?: string }> };
          downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
        }>;
      };
    } | null;
    const list = Array.isArray(json?.data?.results) ? json!.data!.results! : [];
    const ranked: Array<{ score: number; link: string; dur: number; bitrateTag: string }> = [];

    for (const item of list) {
      const dur = Number(item?.duration || 0);
      if (!isFullLengthDuration(dur, params.durationSec)) continue;
      const rawTitle = decodeHtmlEntitiesBasic((item.name || item.title || '').trim());
      const rawArtists =
        Array.isArray(item.artists?.primary) && item.artists.primary.length > 0
          ? item.artists.primary
              .map((a) => decodeHtmlEntitiesBasic(a.name || ''))
              .filter(Boolean)
              .join(', ')
          : decodeHtmlEntitiesBasic(item.primaryArtists || '');
      const albumName = decodeHtmlEntitiesBasic(item.album?.name || '');
      const labelName = decodeHtmlEntitiesBasic(item.label || '');

      const match = scoreTrackMatch(
        { title: cleanTitle, artist: primaryArtist, durationSec: params.durationSec },
        {
          title: rawTitle,
          channelOrArtist: rawArtists,
          durationSec: dur,
          isLive: false,
          language: item.language,
          albumOrLabel: `${albumName} ${labelName}`.trim(),
        },
      );
      if (!match.accepted || match.score < 62) continue;

      const dl = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
      const findBitrate = (re: RegExp) => dl.find((d) => re.test(String(d?.quality || '')));
      const best =
        params.quality === 'data_saver'
          ? findBitrate(/96/) || findBitrate(/128/) || dl[0]
          : findBitrate(/320/) || findBitrate(/160/) || dl[dl.length - 1];
      const link = (best?.url || best?.link || '').trim().replace(/^http:\/\//i, 'https://');
      if (!link.startsWith('https://') || isKnownPreviewClipUrl(link)) continue;
      const bitrateTag = /_320\b/.test(link)
        ? '320K'
        : /_160\b/.test(link)
          ? '160K'
          : /_96\b/.test(link)
            ? '96K'
            : 'HD';
      ranked.push({ score: match.score, link, dur, bitrateTag });
    }

    ranked.sort((a, b) => b.score - a.score);
    const pick = ranked[0];
    if (pick) {
      const label =
        targetSourceId === 'jiosaavn'
          ? `JioSaavn HD ${pick.bitrateTag}`
          : `Saavn Edge Mirror ${pick.bitrateTag}`;
      return [
        {
          url: pick.link,
          sourceId: targetSourceId,
          sourceLabel: label,
          durationSec: Math.round(pick.dur) || params.durationSec || null,
        },
      ];
    }
  }
  return [];
}

export async function resolveAudiusDirectClient(params: {
  title: string;
  artist: string;
  durationSec?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ClientDirectAudioCandidate[]> {
  const fetchFn = params.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
  if (!fetchFn) return [];
  const cleanTitle = stripTrackTitleMetadataNoise(params.title) || params.title.trim();
  const primaryArtist = (params.artist.split(',')[0] || params.artist || '').trim();
  if (!cleanTitle) return [];

  const titleTokens = normalizeSimpleTokens(cleanTitle);
  const artistTokens = normalizeSimpleTokens(primaryArtist);
  const query = encodeURIComponent(`${cleanTitle} ${primaryArtist}`.trim());
  const timeoutMs = params.timeoutMs ?? 3400;

  for (const node of AUDIUS_NODES) {
    const json = (await fetchJsonWithCooldown(
      node,
      `${node}/v1/tracks/search?query=${query}&limit=12&app_name=KOVA`,
      fetchFn,
      timeoutMs,
    )) as { data?: AudiusRawTrack[] } | null;
    const rows = Array.isArray(json?.data) ? json!.data! : [];
    if (rows.length === 0) continue;

    const tier1: Array<{ score: number; candidate: ClientDirectAudioCandidate }> = [];
    const tier2: Array<{ score: number; candidate: ClientDirectAudioCandidate }> = [];

    for (const item of rows) {
      if (!item?.id || !item?.title) continue;
      if (item.is_delete || item.is_available === false) continue;
      if (item.is_streamable === false || item.streamable === false) continue;
      const dur = Number(item.duration || 0);
      if (dur < 65 || !isFullLengthDuration(dur, params.durationSec)) continue;

      const rawTitle = decodeHtmlEntitiesBasic(item.title.trim());
      const origFilename = String(item.orig_filename || '');
      const uploader = decodeHtmlEntitiesBasic((item.user?.name || item.user?.handle || '').trim());
      const handle = (item.user?.handle || '').toLowerCase();

      if (isBlockedNoiseForTarget(rawTitle, params.title, AUDIUS_VARIANT_RE)) continue;

      const streamUrl =
        item.stream?.url ||
        `${node}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=KOVA`;
      if (!streamUrl.startsWith('https://') || isKnownPreviewClipUrl(streamUrl)) continue;

      const hasYtIdTag = YT_ID_TAG_RE.test(origFilename) || YT_ID_TAG_RE.test(rawTitle);
      const strippedCandTitle = rawTitle.replace(YT_ID_TAG_RE, ' ').replace(/\s+/g, ' ').trim();
      const candTitleLower = strippedCandTitle.toLowerCase();
      const uploaderLower = `${uploader} ${handle}`.toLowerCase();
      const primaryArtistLower = primaryArtist.toLowerCase();
      const artistDashMatch = strippedCandTitle.match(/^(.+?)\s*[-–—]\s*(.+)$/);
      const titleForScoring =
        artistDashMatch &&
        primaryArtistLower &&
        artistDashMatch[1].toLowerCase().includes(primaryArtistLower)
          ? artistDashMatch[2].trim()
          : strippedCandTitle;
      const exactUploaderMatch =
        Boolean(primaryArtistLower) &&
        (uploaderLower.includes(primaryArtistLower) ||
          (artistTokens.length > 0 && artistTokens.every((t) => uploaderLower.includes(t))));
      const isTrustedTier1 = Boolean(item.user?.is_verified || (item.play_count || 0) >= 500);

      // Tier 1: Verified / high-play official uploader match (strictly no [yt-id] rip tags)
      if (!hasYtIdTag && exactUploaderMatch && isTrustedTier1) {
        const match = scoreTrackMatch(
          { title: cleanTitle, artist: primaryArtist, durationSec: params.durationSec },
          { title: titleForScoring, channelOrArtist: uploader, durationSec: dur, isLive: false },
        );
        if (match.accepted && match.score >= 60) {
          tier1.push({
            score: match.score + 20,
            candidate: {
              url: streamUrl,
              sourceId: 'audius',
              sourceLabel: 'Audius 320K Verified',
              durationSec: Math.round(dur),
            },
          });
          continue;
        }
      }

      // Tier 2: Safe community fallback — allows [11-char] tag ONLY here, requires clean title + artist + duration match
      const candTitleTokenSet = new Set(normalizeSimpleTokens(strippedCandTitle));
      const matchedTitleTokens = titleTokens.filter((t) => candTitleTokenSet.has(t));
      const titleCoverage =
        titleTokens.length === 0 ? 0 : matchedTitleTokens.length / titleTokens.length;
      const hasAllTitle =
        titleTokens.length <= 2 ? titleCoverage === 1 : titleCoverage >= 0.75;
      const hasArtistInTitle =
        artistTokens.length > 0 &&
        (candTitleLower.includes(primaryArtistLower) ||
          artistTokens.every((t) => candTitleTokenSet.has(t)));
      const durationClose =
        typeof params.durationSec === 'number' && params.durationSec >= 65
          ? Math.abs(dur - params.durationSec) <= 12
          : false;

      if (hasAllTitle && (hasArtistInTitle || exactUploaderMatch)) {
        const match = scoreTrackMatch(
          { title: cleanTitle, artist: primaryArtist, durationSec: params.durationSec },
          {
            title: titleForScoring,
            channelOrArtist: hasArtistInTitle ? primaryArtist : uploader,
            durationSec: dur,
            isLive: false,
          },
        );
        if (match.accepted && (durationClose || match.score >= 82)) {
          tier2.push({
            score: match.score,
            candidate: {
              url: streamUrl,
              sourceId: 'audius',
              sourceLabel: 'Audius Open MP3',
              durationSec: Math.round(dur),
            },
          });
        }
      }
    }

    tier1.sort((a, b) => b.score - a.score);
    tier2.sort((a, b) => b.score - a.score);
    if (tier1.length > 0) return [tier1[0].candidate];
    if (tier2.length > 0) return [tier2[0].candidate];
    return [];
  }
  return [];
}

export async function resolveArchiveOrgDirectClient(params: {
  title: string;
  artist: string;
  durationSec?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ClientDirectAudioCandidate[]> {
  const fetchFn = params.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
  if (!fetchFn) return [];
  const cleanTitle = stripTrackTitleMetadataNoise(params.title) || params.title.trim();
  const primaryArtist = (params.artist.split(',')[0] || params.artist || '').trim();
  if (!cleanTitle) return [];

  const timeoutMs = params.timeoutMs ?? 3600;
  const rawQuery = `${cleanTitle} ${primaryArtist}`.replace(/["()]/g, ' ').trim();
  const searchUrl =
    `${ARCHIVE_ORG_BASE}/advancedsearch.php?q=${encodeURIComponent(`(${rawQuery}) AND mediatype:audio`)}` +
    `&fl[]=identifier&fl[]=title&fl[]=creator&rows=8&output=json`;

  const searchJson = (await fetchJsonWithCooldown(
    ARCHIVE_ORG_BASE,
    searchUrl,
    fetchFn,
    timeoutMs,
  )) as {
    response?: {
      docs?: Array<{ identifier?: string; title?: string | string[]; creator?: string | string[] }>;
    };
  } | null;

  const docs = Array.isArray(searchJson?.response?.docs) ? searchJson!.response!.docs! : [];
  if (docs.length === 0) return [];

  const titleTokens = normalizeSimpleTokens(cleanTitle);
  const artistTokens = normalizeSimpleTokens(primaryArtist);

  const candidateDocs = docs
    .map((doc) => {
      const identifier = String(doc.identifier || '').trim();
      const titleText = Array.isArray(doc.title) ? doc.title.join(' ') : String(doc.title || '');
      const creatorText = Array.isArray(doc.creator) ? doc.creator.join(' ') : String(doc.creator || '');
      const combined = `${identifier.replace(/[-_]+/g, ' ')} ${titleText} ${creatorText}`.trim();
      return { identifier, titleText, creatorText, combined };
    })
    .filter((d) => {
      if (!d.identifier) return false;
      if (isBlockedNoiseForTarget(d.combined, params.title, ARCHIVE_NOISE_RE)) return false;
      const tokens = new Set(normalizeSimpleTokens(d.combined));
      const titleHits = titleTokens.filter((t) => tokens.has(t)).length;
      if (titleTokens.length > 0 && titleHits / titleTokens.length < 0.65) return false;
      return true;
    })
    .slice(0, 4);

  let best: { score: number; candidate: ClientDirectAudioCandidate } | null = null;

  for (const doc of candidateDocs) {
    const metaJson = (await fetchJsonWithCooldown(
      ARCHIVE_ORG_BASE,
      `${ARCHIVE_ORG_BASE}/metadata/${encodeURIComponent(doc.identifier)}`,
      fetchFn,
      Math.min(timeoutMs, 3200),
    )) as {
      files?: Array<{
        name?: string;
        size?: string | number;
        length?: string | number;
        title?: string;
        artist?: string;
        creator?: string;
      }>;
    } | null;
    const files = Array.isArray(metaJson?.files) ? metaJson!.files! : [];
    for (const file of files) {
      const fileName = String(file.name || '').trim();
      if (!fileName || !/\.(?:mp3|m4a|ogg)$/i.test(fileName)) continue;
      if (isBlockedNoiseForTarget(fileName, params.title, ARCHIVE_NOISE_RE)) continue;

      const sizeBytes = file.size !== undefined ? Number(file.size) : null;
      if (sizeBytes !== null && Number.isFinite(sizeBytes) && sizeBytes < 650_000) continue;

      const durSec = parseArchiveLengthSec(file.length);
      if (durSec !== null) {
        if (durSec < 65 || durSec > 960) continue;
        if (typeof params.durationSec === 'number' && params.durationSec >= 65) {
          if (Math.abs(durSec - params.durationSec) > 18) continue;
        }
      } else if (typeof params.durationSec === 'number' && params.durationSec >= 65) {
        // Without duration metadata, require substantial file size (>= 1.5 MB) to skip clips
        if (sizeBytes === null || !Number.isFinite(sizeBytes) || sizeBytes < 1_500_000) continue;
      }

      const fileTitle = decodeHtmlEntitiesBasic(
        String(file.title || fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ')),
      );
      const fileArtist = decodeHtmlEntitiesBasic(
        String(file.artist || file.creator || doc.creatorText || ''),
      );
      const tokenSet = new Set(normalizeSimpleTokens(`${fileTitle} ${fileArtist} ${doc.combined}`));
      const titleHits = titleTokens.filter((t) => tokenSet.has(t)).length;
      const artistHits = artistTokens.filter((t) => tokenSet.has(t)).length;
      const titleCov = titleTokens.length > 0 ? titleHits / titleTokens.length : 0;
      const artistCov = artistTokens.length > 0 ? artistHits / artistTokens.length : 0;
      if (titleCov < 0.7 || (artistTokens.length > 0 && artistCov < 0.5)) continue;

      const durScore =
        durSec !== null && typeof params.durationSec === 'number' && params.durationSec >= 65
          ? Math.max(0, 20 - Math.abs(durSec - params.durationSec))
          : 0;
      const extBonus = /\.mp3$/i.test(fileName) ? 8 : /\.m4a$/i.test(fileName) ? 5 : 2;
      const score = titleCov * 60 + artistCov * 25 + durScore + extBonus;
      const encodedPath = fileName.split('/').map(encodeURIComponent).join('/');
      const url = `${ARCHIVE_ORG_BASE}/download/${encodeURIComponent(doc.identifier)}/${encodedPath}`;
      if (isKnownPreviewClipUrl(url)) continue;

      const extLabel = /\.m4a$/i.test(fileName) ? 'M4A' : /\.ogg$/i.test(fileName) ? 'OGG' : 'MP3';
      if (!best || score > best.score) {
        best = {
          score,
          candidate: {
            url,
            sourceId: 'archive_org',
            sourceLabel: `Archive.org ${extLabel}`,
            durationSec: durSec ? Math.round(durSec) : params.durationSec || null,
          },
        };
      }
    }
    if (best && best.score >= 95) break;
  }

  return best ? [best.candidate] : [];
}

async function resolveDirectFullAudioClient(
  title: string,
  artist: string,
  nativeFetch: typeof fetch,
): Promise<{
  directUrl: string | null;
  directCandidates: Array<{ url: string; sourceId: string; sourceLabel: string }>;
  videoIds: string[];
  audioIds: string[];
}> {
  const directCandidates: Array<{ url: string; sourceId: string; sourceLabel: string }> = [];
  const videoIds: string[] = [];
  const audioIds: string[] = [];

  const [saavnHits, audiusHits, archiveHits] = await Promise.all([
    resolveSaavnMirrorDirectClient({ title, artist, fetchImpl: nativeFetch }).catch(() => []),
    resolveAudiusDirectClient({ title, artist, fetchImpl: nativeFetch }).catch(() => []),
    resolveArchiveOrgDirectClient({ title, artist, fetchImpl: nativeFetch }).catch(() => []),
  ]);

  for (const hit of [...saavnHits, ...audiusHits, ...archiveHits]) {
    directCandidates.push({
      url: hit.url,
      sourceId: hit.sourceId,
      sourceLabel: hit.sourceLabel,
    });
  }

  for (const base of PIPED_INSTANCES) {
    if (isHostCoolingDown(base)) continue;
    const searchJson = (await fetchJsonWithCooldown(
      base,
      `${base}/search?q=${encodeURIComponent(`${title} ${artist} audio`)}&filter=music_songs`,
      nativeFetch,
      2400,
    )) as { items?: Array<{ url?: string; title?: string; duration?: number }> } | null;
    const items = Array.isArray(searchJson?.items) ? searchJson.items : [];
    for (const item of items.slice(0, 3)) {
      const m = (item.url || '').match(/(?:v=|\/watch\?v=)([a-zA-Z0-9_-]{11})(?:[^a-zA-Z0-9_-]|$)/);
      const vid = m?.[1];
      if (vid && !videoIds.includes(vid)) {
        videoIds.push(vid);
        audioIds.push(vid);
      }
    }
    if (videoIds.length > 0) {
      const firstId = videoIds[0];
      const streamJson = (await fetchJsonWithCooldown(
        base,
        `${base}/streams/${encodeURIComponent(firstId)}`,
        nativeFetch,
        2400,
      )) as {
        audioStreams?: Array<{ url?: string; bitrate?: number; mimeType?: string }>;
      } | null;
      const bestAudio = (Array.isArray(streamJson?.audioStreams) ? streamJson.audioStreams : [])
        .filter((s) => Boolean(s.url))
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
      if (bestAudio?.url) {
        directCandidates.unshift({
          url: bestAudio.url,
          sourceId: 'piped',
          sourceLabel: 'Piped Direct Stream',
        });
      }
      break;
    }
  }

  return {
    directUrl: directCandidates[0]?.url || null,
    directCandidates,
    videoIds,
    audioIds,
  };
}

export async function handleClientIndependentApiFallback(
  pathWithQuery: string,
  init: RequestInit | undefined,
  nativeFetch: typeof fetch,
): Promise<Response | null> {
  if (!pathWithQuery.startsWith('/api/')) return null;

  const parsed = new URL(pathWithQuery, 'https://kova.local');
  const pathname = parsed.pathname;

  if (pathname === '/api/audio-proxy') {
    return null;
  }

  if (pathname === '/api/health') {
    return makeJsonResponse({
      ok: true,
      mode: 'client_independent',
      message: 'Running seamlessly via client-side direct audio & metadata.',
    });
  }

  if (pathname === '/api/analytics/collect') {
    return makeJsonResponse({ ok: true, skipped: true });
  }

  if (pathname === '/api/catalog') {
    const category = (parsed.searchParams.get('category') || 'all').trim().toLowerCase();

    if (category === 'discover_genres') {
      return makeJsonResponse({ ok: true, genres: buildFallbackGenres() });
    }

    if (category === 'discover_rankings') {
      const limit = Math.min(12, Math.max(4, Number(parsed.searchParams.get('limit') || '10') || 10));
      const feed = await fetchAudiusTrending(20, undefined, nativeFetch);
      const pool = feed.length > 0 ? feed : buildCuratedStudioFallbackTracks();
      const seen = new Set<string>();
      const rankings: RankedArtistEntry[] = [];
      for (const t of pool) {
        const key = t.artist.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const artistTracks = pool.filter((p) => p.artist.toLowerCase() === key).slice(0, 5);
        rankings.push({
          rank: rankings.length + 1,
          year: new Date().getFullYear(),
          artist: {
            id: `rank-${rankings.length + 1}`,
            name: t.artist,
            imageUrl: t.coverUrl,
            genre: t.genre || 'Music',
            source: 'itunes',
          },
          topSongs: artistTracks.length > 0 ? artistTracks : [t],
          sourceLabel: 'Client Independent Catalog',
        });
        if (rankings.length >= limit) break;
      }
      return makeJsonResponse({
        ok: true,
        category: 'discover_rankings',
        year: new Date().getFullYear(),
        rankings,
      });
    }

    if (category === 'home') {
      const [trendingDirect, newElectronic] = await Promise.all([
        fetchAudiusTrending(20, undefined, nativeFetch),
        fetchAudiusTrending(12, 'Electronic', nativeFetch),
      ]);
      const basePool = trendingDirect.length > 0 ? trendingDirect : buildCuratedStudioFallbackTracks();
      const latestReleases = (newElectronic.length > 0 ? newElectronic : basePool).slice(0, 12);
      const { topArtists, featuredAlbums } = summarizeArtistsAndAlbums([...basePool, ...latestReleases]);
      return makeJsonResponse({
        ok: true,
        category: 'home',
        source: 'client_independent',
        latestReleases,
        trending: basePool.slice(0, 14),
        topArtists,
        featuredAlbums,
      });
    }

    if (category === 'discover') {
      const genre = parsed.searchParams.get('genre') || undefined;
      const limit = Math.min(30, Math.max(10, Number(parsed.searchParams.get('limit') || '24') || 24));
      const direct = await fetchAudiusTrending(limit, genre, nativeFetch);
      const songs = direct.length > 0 ? direct : buildCuratedStudioFallbackTracks();
      const { topArtists, featuredAlbums } = summarizeArtistsAndAlbums(songs);
      return makeJsonResponse({
        ok: true,
        category: 'discover',
        songs,
        artists: topArtists,
        albums: featuredAlbums,
        hasMore: false,
      });
    }

    const defaultFeed = await fetchAudiusTrending(24, undefined, nativeFetch);
    const tracks = defaultFeed.length > 0 ? defaultFeed : buildCuratedStudioFallbackTracks();
    const { topArtists, featuredAlbums } = summarizeArtistsAndAlbums(tracks);
    return makeJsonResponse({
      ok: true,
      tracks,
      playlists: [],
      artists: topArtists,
      albums: featuredAlbums,
      source: 'client_independent',
    });
  }

  if (pathname === '/api/search') {
    const q = (parsed.searchParams.get('q') || '').trim();
    const rawMode = (parsed.searchParams.get('mode') || 'all').trim();
    const mode: SearchMode =
      rawMode === 'songs' || rawMode === 'artists' || rawMode === 'albums' ? rawMode : 'all';
    if (!q) {
      return makeJsonResponse({ ok: true, songs: [], artists: [], albums: [], tracks: [] });
    }
    const itunesAttr = mode === 'artists' ? 'artistTerm' : mode === 'songs' ? 'songTerm' : undefined;
    const [audiusSongs, itunesSongs] = await Promise.all([
      fetchAudiusSearch(q, 16, nativeFetch),
      fetchItunesJsonp(q, 18, itunesAttr),
    ]);
    const combined = [...itunesSongs, ...audiusSongs];
    const strictFiltered =
      mode === 'artists'
        ? combined.filter(
            (t) => trackMatchesArtist(t.artist, q) && !isNoiseTributeTrack(t.title, t.artist, q),
          )
        : combined;
    const ranked = rankSearchTracks(strictFiltered, q, mode, 28);
    const { topArtists, featuredAlbums } = summarizeArtistsAndAlbums(
      mode === 'artists' && strictFiltered.length > 0 ? strictFiltered : combined,
    );
    return makeJsonResponse({
      ok: true,
      songs: ranked,
      tracks: ranked,
      artists: topArtists,
      albums: featuredAlbums,
      source: 'client_independent',
    });
  }

  if (pathname === '/api/full-audio') {
    let title = (parsed.searchParams.get('title') || '').trim();
    let artist = (parsed.searchParams.get('artist') || '').trim();
    if ((!title || !artist) && typeof init?.body === 'string') {
      try {
        const body = JSON.parse(init.body) as { title?: string; artist?: string };
        title = title || body.title || '';
        artist = artist || body.artist || '';
      } catch {
        /* ignore */
      }
    }
    if (!title) {
      return makeJsonResponse({ ok: false, error: 'Missing track title' }, 400);
    }
    const resolved = await resolveDirectFullAudioClient(title, artist, nativeFetch);
    return makeJsonResponse({
      ok: Boolean(resolved.directUrl || resolved.videoIds.length > 0),
      ...resolved,
      source: 'client_independent',
    });
  }

  if (pathname === '/api/lyrics') {
    const title = (parsed.searchParams.get('title') || '').trim();
    const artist = (parsed.searchParams.get('artist') || '').trim();
    if (!title) {
      return makeJsonResponse({ found: false, source: 'none', synced: false, lrcText: '', lines: [] });
    }
    const lrcJson = (await fetchJsonDirect(
      `${LRCLIB_BASE}/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`,
      nativeFetch,
      3500,
    )) as { syncedLyrics?: string; plainLyrics?: string; trackName?: string; artistName?: string; duration?: number } | null;

    const syncedLyrics = lrcJson?.syncedLyrics || '';
    const plainLyrics = lrcJson?.plainLyrics || '';
    if (syncedLyrics) {
      const lines = parseLrc(syncedLyrics);
      if (lines.length > 0) {
        return makeJsonResponse({
          found: true,
          source: 'lrclib',
          synced: true,
          lrcText: syncedLyrics,
          lines,
          matchedTrack: lrcJson?.trackName || title,
          matchedArtist: lrcJson?.artistName || artist,
        });
      }
    }
    if (plainLyrics) {
      const lines = parsePlainLyrics(plainLyrics, lrcJson?.duration || 180);
      return makeJsonResponse({
        found: true,
        source: 'lrclib',
        synced: false,
        lrcText: plainLyrics,
        lines,
        matchedTrack: lrcJson?.trackName || title,
        matchedArtist: lrcJson?.artistName || artist,
      });
    }
    return makeJsonResponse({ found: false, source: 'none', synced: false, lrcText: '', lines: [] });
  }

  if (pathname === '/api/recommendations') {
    let queryTerm = 'electronic pop';
    if (typeof init?.body === 'string') {
      try {
        const body = JSON.parse(init.body) as { artist?: string; genre?: string; title?: string };
        queryTerm = body.artist || body.genre || body.title || queryTerm;
      } catch {
        /* ignore */
      }
    }
    const recs = await fetchAudiusSearch(queryTerm, 12, nativeFetch);
    const tracks = recs.length > 0 ? recs : buildCuratedStudioFallbackTracks();
    return makeJsonResponse({ ok: true, tracks, source: 'client_independent' });
  }

  if (pathname === '/api/artist') {
    const rawName = (parsed.searchParams.get('name') || 'Independent Artist').trim();
    const name = stripArtistChannelSuffix(rawName) || rawName;
    const isByArtist = (t: Track) =>
      (trackMatchesArtist(t.artist, name) || artistNamesMatchForLookup(t.artist, name)) &&
      !isNoiseTributeTrack(t.title, t.artist, name);
    const [rawItunes, rawAudius] = await Promise.all([
      fetchItunesJsonp(name, 32, 'artistTerm'),
      fetchAudiusSearch(name, 20, nativeFetch),
    ]);
    const strictItunes = rawItunes.filter(isByArtist);
    const strictAudius = rawAudius.filter(isByArtist);
    const seenIds = new Set<string>();
    const topTracks: Track[] = [];
    for (const t of [...strictItunes, ...strictAudius]) {
      const dedupeKey = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);
      topTracks.push(t);
    }
    const { featuredAlbums } = summarizeArtistsAndAlbums(topTracks);
    const filteredAlbums = featuredAlbums.filter(
      (al) => trackMatchesArtist(al.artist, name) || artistNamesMatchForLookup(al.artist, name),
    );
    const sources: string[] = [];
    if (strictItunes.length > 0) sources.push('Apple / iTunes Direct');
    if (strictAudius.length > 0) sources.push('Audius Indie Direct');
    if (sources.length === 0) sources.push('Client Direct');
    const page: ArtistPageData = {
      artist: {
        id: `artist_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name,
        imageUrl: topTracks[0]?.coverUrl || '/pwa-512x512.png',
        genre: topTracks[0]?.genre || 'Music',
        source: strictAudius.length > 0 && strictItunes.length === 0 ? 'youtube_music' : 'itunes',
        topTracks,
      },
      latestReleases: [...topTracks].sort((a, b) => (b.year || 0) - (a.year || 0)).slice(0, 12),
      topTracks,
      albums: filteredAlbums,
      relatedArtists: [],
      sources,
      syncedAt: new Date().toISOString(),
    };
    return makeJsonResponse({ ok: true, ...page });
  }

  if (pathname === '/api/album') {
    const title = (parsed.searchParams.get('title') || '').trim();
    const artist = (parsed.searchParams.get('artist') || '').trim();
    const songs = await fetchItunesJsonp(`${title} ${artist}`.trim(), 16);
    return makeJsonResponse({
      ok: true,
      title,
      artist,
      coverUrl: songs[0]?.coverUrl || '/pwa-512x512.png',
      tracks: songs,
    });
  }

  if (pathname === '/api/github-release') {
    const fallbackPage = 'https://github.com/harshthakur750556/KOVA/releases';
    const gh = await fetchJsonDirect(GITHUB_RELEASES_API, nativeFetch, 3500);
    if (gh && typeof gh === 'object') {
      const rec = gh as { tag_name?: string; html_url?: string; assets?: Array<{ name?: string; browser_download_url?: string; size?: number; download_count?: number }> };
      const assets = Array.isArray(rec.assets) ? rec.assets : [];
      const firstDownload = assets.find((a) => typeof a.browser_download_url === 'string')?.browser_download_url || fallbackPage;
      return makeJsonResponse({
        ok: true,
        repo: 'harshthakur750556/KOVA',
        tagName: rec.tag_name || 'latest',
        releasesPageUrl: rec.html_url || fallbackPage,
        downloadUrl: firstDownload,
        releaseUrl: rec.html_url || fallbackPage,
        targets: {},
        assets,
      });
    }
    return makeJsonResponse({
      ok: true,
      repo: 'harshthakur750556/KOVA',
      tagName: 'latest',
      releasesPageUrl: fallbackPage,
      downloadUrl: fallbackPage,
      releaseUrl: fallbackPage,
      targets: {},
      assets: [],
    });
  }

  return makeJsonResponse(
    { ok: false, offlineFallback: true, error: 'Web host offline and route requires live server.' },
    503,
  );
}
