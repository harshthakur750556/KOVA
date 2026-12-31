import { pickCoverForSeed } from './audio-utils';
import { buildYearArtistRankings } from './discover-rankings';
import {
  isFullLengthByteSize,
  isFullLengthDuration,
  isKnownPreviewClipUrl,
  sanitizeAddonUrl,
} from './sources-config';
import { fetchJioSaavnArtistPage, fetchJioSaavnDirectSearch } from './jiosaavn-direct';
import { fetchYouTubeMusicArtistPage } from './ytmusic-artist';
export { isKnownPreviewClipUrl };
import {
  extractStructuredYouTubeVideos,
  normalizeTrackMatchText,
  scoreTrackMatch,
  selectVerifiedYouTubeCandidates,
  stripTrackTitleMetadataNoise,
} from './track-matcher';
import {
  rankSearchAlbums,
  rankSearchArtists,
  rankSearchTracks,
  type SearchMode,
} from './search-engine';
import type {
  ArtistPageData,
  ArtistProfile,
  AudioCodec,
  AudioSourceId,
  DiscoverGenreTab,
  LiveAlbumCard,
  Playlist,
  RankedArtistEntry,
  Track,
} from './types';
import {
  artistNamesMatchForLookup,
  isNoiseTributeTrack,
  normalizeArtistKey,
  normalizeArtistLookupKey,
  splitArtistNames,
  stripArtistChannelSuffix,
  trackMatchesArtist,
} from './artist-parser';

export const DEFAULT_SPOTIFY_PLAYLIST_ID = '6YVn50ZF1VGzCdFD6T98eJ';
export const DEFAULT_SPOTIFY_PLAYLIST_URL = `https://open.spotify.com/playlist/${DEFAULT_SPOTIFY_PLAYLIST_ID}`;

interface DeezerTrackRaw {
  id: number;
  title: string;
  duration?: number;
  preview?: string;
  explicit_lyrics?: boolean;
  link?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_xl?: string; cover_big?: string; cover_medium?: string };
}

interface ItunesTrackRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
  primaryGenreName?: string;
  trackExplicitness?: string;
  trackViewUrl?: string;
}

interface SpotifyEmbedTrackRaw {
  uri?: string;
  uid?: string;
  title?: string;
  subtitle?: string;
  duration?: number;
  isExplicit?: boolean;
  audioPreview?: { url?: string };
}

interface SpotifyEmbedEntity {
  name?: string;
  subtitle?: string;
  coverArt?: { sources?: Array<{ url?: string; width?: number }> };
  trackList?: SpotifyEmbedTrackRaw[];
}

export interface VideoResolution {
  youtubeVideoId: string | null;
  youtubeVideoIds: string[];
  youtubeEmbedUrl: string | null;
  youtubeWatchUrl: string | null;
  videoStreamUrl: string | null;
  videoThumbnailUrl: string | null;
  artworkUrl: string | null;
  provider: 'youtube_music' | 'itunes_mv' | 'none';
}

const CODEC_POOL: Array<{ codec: AudioCodec; bitDepth: number; sampleRateKhz: number; bitrateKbps: number }> = [
  { codec: 'FLAC', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 2920 },
  { codec: 'FLAC', bitDepth: 24, sampleRateKhz: 192, bitrateKbps: 4680 },
  { codec: 'ALAC', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 2840 },
  { codec: 'FLAC', bitDepth: 24, sampleRateKhz: 88.2, bitrateKbps: 2680 },
  { codec: 'FLAC', bitDepth: 16, sampleRateKhz: 44.1, bitrateKbps: 1020 },
];

function deterministicHash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}

function cleanSpaces(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeItunesTrack(raw: ItunesTrackRaw, genreOverride?: string): Track | null {
  if (!raw.trackId || !raw.trackName || !raw.artistName) return null;
  const seed = `itunes:${raw.trackId}:${raw.artistName}:${raw.trackName}`;
  const hash = deterministicHash(seed);
  const spec = CODEC_POOL[hash % CODEC_POOL.length];
  const fallback = pickCoverForSeed(seed);
  const highResCover = raw.artworkUrl100
    ? raw.artworkUrl100.replace(/100x100bb/i, '600x600bb')
    : fallback.coverUrl;
  const durationSec = raw.trackTimeMillis ? Math.max(30, Math.round(raw.trackTimeMillis / 1000)) : 210;
  const year = raw.releaseDate ? Number(raw.releaseDate.slice(0, 4)) || 2024 : 2024;
  const fileSizeBytes = Math.round(((spec.bitrateKbps * 1000) / 8) * durationSec);

  return {
    id: `bk-it-${raw.trackId}`,
    title: cleanSpaces(raw.trackName),
    artist: cleanSpaces(raw.artistName),
    album: cleanSpaces(raw.collectionName || raw.trackName),
    year,
    durationSec,
    codec: spec.codec,
    bitDepth: spec.bitDepth,
    sampleRateKhz: spec.sampleRateKhz,
    bitrateKbps: spec.bitrateKbps,
    fileSizeBytes,
    coverUrl: highResCover,
    source: 'backend',
    streamUrl: undefined,
    genre: genreOverride || raw.primaryGenreName || 'Music',
    bpm: 84 + (hash % 54),
    explicit: raw.trackExplicitness === 'explicit',
    externalUrl: raw.trackViewUrl || undefined,
    synthPreset: fallback.preset,
    liked: false,
    offlineCached: false,
    addedAt: new Date().toISOString(),
  };
}

function normalizeDeezerTrack(raw: DeezerTrackRaw, genreOverride?: string): Track | null {
  if (!raw.id || !raw.title || !raw.artist?.name) return null;
  const seed = `deezer:${raw.id}:${raw.artist.name}:${raw.title}`;
  const hash = deterministicHash(seed);
  const spec = CODEC_POOL[hash % CODEC_POOL.length];
  const fallback = pickCoverForSeed(seed);
  const coverUrl = raw.album?.cover_xl || raw.album?.cover_big || raw.album?.cover_medium || fallback.coverUrl;
  const durationSec = Math.max(30, Math.round(raw.duration || 210));
  const fileSizeBytes = Math.round(((spec.bitrateKbps * 1000) / 8) * durationSec);

  return {
    id: `bk-dz-${raw.id}`,
    title: cleanSpaces(raw.title),
    artist: cleanSpaces(raw.artist.name),
    album: cleanSpaces(raw.album?.title || raw.title),
    year: 2025,
    durationSec,
    codec: spec.codec,
    bitDepth: spec.bitDepth,
    sampleRateKhz: spec.sampleRateKhz,
    bitrateKbps: spec.bitrateKbps,
    fileSizeBytes,
    coverUrl,
    source: 'backend',
    streamUrl: undefined,
    genre: genreOverride || 'Global Chart',
    bpm: 88 + (hash % 52),
    explicit: Boolean(raw.explicit_lyrics),
    externalUrl: raw.link || undefined,
    synthPreset: fallback.preset,
    liked: false,
    offlineCached: false,
    addedAt: new Date().toISOString(),
  };
}

export interface FullAudioUpstreamStatus {
  source: string;
  outcome:
    | 'hit'
    | 'no_match'
    | 'http_error'
    | 'timeout'
    | 'network_error'
    | 'circuit_open'
    | 'deduped_same_host'
    | 'unverified';
  status?: number;
  error?: string;
  host?: string;
}

export interface FullAudioDiagnostics {
  directAttempted: number;
  directFailed: number;
  directEmpty: number;
  directCircuitOpen: number;
  upstreams: FullAudioUpstreamStatus[];
}

const UPSTREAM_HOST_COOLDOWN_MS = 1000 * 60 * 5;
const UPSTREAM_HOST_FORBIDDEN_COOLDOWN_MS = 1000 * 60 * 10;
const upstreamHostCooldowns = new Map<string, { until: number; reason: string; status?: number }>();

function getHostFromUrl(url: string): string {
  try {
    return new URL(url).host.toLowerCase() || 'invalid_url';
  } catch {
    return 'invalid_url';
  }
}

function isUpstreamHostCoolingDown(hostOrUrl: string): boolean {
  const host = getHostFromUrl(hostOrUrl);
  const entry = upstreamHostCooldowns.get(host);
  if (!entry) return false;
  if (entry.until <= Date.now()) {
    upstreamHostCooldowns.delete(host);
    return false;
  }
  return true;
}

function recordUpstreamHostFailure(hostOrUrl: string, status: number | null, error?: string): void {
  const host = getHostFromUrl(hostOrUrl);
  const ttl =
    status === 401 || status === 403
      ? UPSTREAM_HOST_FORBIDDEN_COOLDOWN_MS
      : UPSTREAM_HOST_COOLDOWN_MS;
  upstreamHostCooldowns.set(host, {
    until: Date.now() + ttl,
    reason: error || (status !== null ? `http_${status}` : 'network_error'),
    ...(status !== null ? { status } : {}),
  });
}

function recordUpstreamHostSuccess(hostOrUrl: string): void {
  upstreamHostCooldowns.delete(getHostFromUrl(hostOrUrl));
}

async function fetchJsonWithStatus<T>(
  url: string,
  timeoutMs = 4500,
  opts?: { noStore?: boolean },
): Promise<{
  data: T | null;
  status: number | null;
  outcome: 'ok' | 'http_error' | 'timeout' | 'network_error';
  error?: string;
  host: string;
}> {
  const host = getHostFromUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      ...(opts?.noStore ? { cache: 'no-store' as const } : { next: { revalidate: 300 } }),
    });
    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      return {
        data: null,
        status: res.status,
        outcome: 'http_error',
        error: `HTTP ${res.status}`,
        host,
      };
    }
    return {
      data: (await res.json()) as T,
      status: res.status,
      outcome: 'ok',
      host,
    };
  } catch (err) {
    const isAbort =
      (err instanceof Error && err.name === 'AbortError') || controller.signal.aborted;
    return {
      data: null,
      status: null,
      outcome: isAbort ? 'timeout' : 'network_error',
      error: isAbort ? `timeout_${timeoutMs}ms` : err instanceof Error ? err.name : 'fetch_error',
      host,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  return (await fetchJsonWithStatus<T>(url, timeoutMs)).data;
}

async function fetchTextWithTimeout(url: string, timeoutMs = 5500, noStore = false): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      ...(noStore ? { cache: 'no-store' as const } : { next: { revalidate: 120 } }),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface PathfinderPlaylistItem {
  addedAt?: { isoString?: string };
  itemV2?: {
    data?: {
      __typename?: string;
      uri?: string;
      name?: string;
      trackDuration?: { totalMilliseconds?: number };
      contentRating?: { label?: string };
      albumOfTrack?: {
        name?: string;
        coverArt?: { sources?: Array<{ url?: string; width?: number }> };
      };
      artists?: { items?: Array<{ profile?: { name?: string } }> };
    };
  };
}

interface PathfinderPlaylistResponse {
  data?: {
    playlistV2?: {
      name?: string;
      description?: string;
      ownerV2?: { data?: { name?: string } };
      images?: { items?: Array<{ sources?: Array<{ url?: string }> }> };
      content?: {
        totalCount?: number;
        items?: PathfinderPlaylistItem[];
      };
    };
  };
}

const SPOTIFY_PATHFINDER_HASH = 'b39f62e9b566aa849b1780927de1450f47e02c54abf1e66e513f96e849591e41';

// In-memory Stale-While-Revalidate cache + in-flight dedup so XenoSong loads instantaneously
const playlistCache = new Map<
  string,
  { freshUntil: number; staleUntil: number; data: { playlist: Playlist; tracks: Track[] } }
>();
const inFlightPlaylistFetches = new Map<string, Promise<{ playlist: Playlist; tracks: Track[] } | null>>();
const videoCache = new Map<string, { expiresAt: number; data: VideoResolution }>();
const streamCache = new Map<string, { expiresAt: number; url: string | null }>();
interface FullAudioResolution {
  directAudioUrl: string | null;
  directAudioCandidates: Array<{
    url: string;
    sourceId: string;
    sourceLabel: string;
    durationSec: number | null;
    isHls?: boolean;
    codec?: string;
    mime?: string;
  }>;
  sourceId: string | null;
  sourceLabel: string | null;
  videoIds: string[];
  durationSec: number | null;
  diagnostics?: FullAudioDiagnostics;
}

const fullAudioCache = new Map<string, { expiresAt: number } & FullAudioResolution>();
const discoverFeedCache = new Map<
  string,
  {
    expiresAt: number;
    data: { tracks: Track[]; artists: ArtistProfile[]; albums: LiveAlbumCard[]; hasMore: boolean };
  }
>();

export function extractSpotifyPlaylistId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9]{16,32}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/playlist[/:]([a-zA-Z0-9]+)/i);
  return match ? match[1] : null;
}

async function fetchPathfinderPlaylistPage(
  playlistId: string,
  token: string,
  offset: number,
  limit = 100,
): Promise<PathfinderPlaylistResponse | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4200);
  try {
    const url =
      `https://api-partner.spotify.com/pathfinder/v1/query?operationName=fetchPlaylist` +
      `&variables=${encodeURIComponent(JSON.stringify({ uri: `spotify:playlist:${playlistId}`, offset, limit }))}` +
      `&extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: SPOTIFY_PATHFINDER_HASH } }))}`;
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as PathfinderPlaylistResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveTrackStreamUrl(title: string, artist: string): Promise<string | null> {
  const cleanTitle = cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const key = `${primaryArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
  const cached = streamCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const [dz, it] = await Promise.all([
    fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}&limit=5`,
      3000,
    ),
    fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}&media=music&entity=song&limit=5`,
      3000,
    ),
  ]);

  let bestUrl: string | null = null;
  let bestScore = -Infinity;

  for (const item of dz?.data || []) {
    if (!item.preview || !item.title) continue;
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist },
      { title: item.title, channelOrArtist: item.artist?.name || '', durationSec: item.duration },
    );
    if (match.accepted && match.score > bestScore) {
      bestScore = match.score;
      bestUrl = item.preview;
    }
  }

  for (const item of it?.results || []) {
    if (!item.previewUrl || !item.trackName) continue;
    const durSec = item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : null;
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist },
      { title: item.trackName, channelOrArtist: item.artistName || '', durationSec: durSec },
    );
    if (match.accepted && match.score > bestScore) {
      bestScore = match.score;
      bestUrl = item.previewUrl;
    }
  }

  streamCache.set(key, { expiresAt: Date.now() + 1000 * 60 * 30, url: bestUrl });
  return bestUrl;
}

export async function fetchSpotifyPublicPlaylist(
  urlOrId: string,
  options?: { codec?: AudioCodec; isDefaultSet?: boolean; enrichTopArtwork?: number; bypassCache?: boolean },
): Promise<{ playlist: Playlist; tracks: Track[] } | null> {
  const playlistId = extractSpotifyPlaylistId(urlOrId);
  if (!playlistId) return null;

  const cacheKey = `${playlistId}:${options?.codec || 'FLAC'}:${options?.isDefaultSet ? '1' : '0'}`;
  const nowMs = Date.now();
  const cached = playlistCache.get(cacheKey);

  if (!options?.bypassCache && cached) {
    if (cached.freshUntil > nowMs) {
      return cached.data;
    }
    if (cached.staleUntil > nowMs) {
      // Stale-While-Revalidate: return cached playlist in <1ms and refresh silently in background
      if (!inFlightPlaylistFetches.has(cacheKey)) {
        const bg = fetchSpotifyPublicPlaylistUncached(playlistId, cacheKey, options).finally(() => {
          inFlightPlaylistFetches.delete(cacheKey);
        });
        inFlightPlaylistFetches.set(cacheKey, bg);
      }
      return cached.data;
    }
  }

  // Deduplicate concurrent cold fetches so /api/catalog and /api/playlists/live-default share 1 upstream call
  const existingInFlight = inFlightPlaylistFetches.get(cacheKey);
  if (existingInFlight && !options?.bypassCache) {
    return existingInFlight;
  }

  const fetchPromise = fetchSpotifyPublicPlaylistUncached(playlistId, cacheKey, options).finally(() => {
    inFlightPlaylistFetches.delete(cacheKey);
  });
  inFlightPlaylistFetches.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function fetchSpotifyPublicPlaylistUncached(
  playlistId: string,
  cacheKey: string,
  options?: { codec?: AudioCodec; isDefaultSet?: boolean; enrichTopArtwork?: number; bypassCache?: boolean },
): Promise<{ playlist: Playlist; tracks: Track[] } | null> {
  const html = await fetchTextWithTimeout(
    `https://open.spotify.com/embed/playlist/${playlistId}`,
    4500,
    Boolean(options?.bypassCache),
  );
  if (!html) return null;

  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) return null;

  let entity: SpotifyEmbedEntity | undefined;
  let anonymousToken: string | undefined;
  try {
    const parsed = JSON.parse(match[1]) as {
      props?: {
        pageProps?: {
          state?: {
            data?: { entity?: SpotifyEmbedEntity };
            settings?: { session?: { accessToken?: string } };
          };
        };
      };
    };
    entity = parsed?.props?.pageProps?.state?.data?.entity;
    anonymousToken = parsed?.props?.pageProps?.state?.settings?.session?.accessToken;
  } catch {
    return null;
  }

  // Build map of Spotify track ID -> direct preview audio URL from embed payload
  const previewByUri = new Map<string, string>();
  for (const et of entity?.trackList || []) {
    if (et.uri && et.audioPreview?.url) {
      previewByUri.set(et.uri, et.audioPreview.url);
    }
  }

  let playlistName = cleanSpaces(entity?.name || 'Spotify Playlist');
  let creatorName = cleanSpaces(entity?.subtitle || 'Spotify');
  let playlistCover = entity?.coverArt?.sources?.[0]?.url || '/covers/solstice-drift.jpg';
  const now = new Date().toISOString();
  let tracks: Track[] = [];

  // Primary Path: Speculative parallel Pathfinder fetch (pages 0 + 100 simultaneously cuts latency in half!)
  if (anonymousToken) {
    const [firstPage, secondPage] = await Promise.all([
      fetchPathfinderPlaylistPage(playlistId, anonymousToken, 0, 100),
      fetchPathfinderPlaylistPage(playlistId, anonymousToken, 100, 100),
    ]);
    const pv2 = firstPage?.data?.playlistV2;
    if (pv2?.content?.items && pv2.content.items.length > 0) {
      if (pv2.name) playlistName = cleanSpaces(pv2.name);
      if (pv2.ownerV2?.data?.name) creatorName = cleanSpaces(pv2.ownerV2.data.name);
      const pvCover = pv2.images?.items?.[0]?.sources?.[0]?.url;
      if (pvCover) playlistCover = pvCover;

      const totalCount = Math.min(pv2.content.totalCount || pv2.content.items.length, 1500);
      const allItems: PathfinderPlaylistItem[] = [...pv2.content.items];

      const secondItems = secondPage?.data?.playlistV2?.content?.items;
      if (secondItems && secondItems.length > 0) {
        allItems.push(...secondItems);
      }

      // Fetch any pages beyond 200 in bounded batches of 3 to avoid upstream throttling
      if (totalCount > 200) {
        const offsets: number[] = [];
        for (let off = 200; off < totalCount; off += 100) offsets.push(off);
        for (let i = 0; i < offsets.length; i += 3) {
          const chunk = offsets.slice(i, i + 3);
          const remainingPages = await Promise.all(
            chunk.map((off) => fetchPathfinderPlaylistPage(playlistId, anonymousToken!, off, 100)),
          );
          for (const pg of remainingPages) {
            const items = pg?.data?.playlistV2?.content?.items;
            if (items && items.length > 0) allItems.push(...items);
          }
        }
      }

      const seenIds = new Set<string>();
      tracks = allItems
        .map((entry, idx): Track | null => {
          const td = entry.itemV2?.data;
          if (!td || !td.name) return null;
          const title = cleanSpaces(td.name);
          const artist = cleanSpaces(
            (td.artists?.items || [])
              .map((a) => a.profile?.name)
              .filter(Boolean)
              .join(', ') || 'Spotify Artist',
          );
          const uri = td.uri || `spotify:track:${playlistId}-${idx}`;
          const spotifyTrackId = uri.split(':').pop() || `${playlistId}-${idx}`;
          const id = `sp-${spotifyTrackId}`;
          if (seenIds.has(id)) return null;
          seenIds.add(id);

          const seed = `sp:${spotifyTrackId}:${artist}:${title}`;
          const hash = deterministicHash(seed);
          const spec = options?.codec
            ? {
                codec: options.codec,
                bitDepth: options.codec === 'DSD64' ? 1 : 24,
                sampleRateKhz: options.codec === 'DSD64' ? 2822.4 : 96,
                bitrateKbps: options.codec === 'DSD64' ? 5644 : 2920,
              }
            : CODEC_POOL[hash % CODEC_POOL.length];
          const fallback = pickCoverForSeed(seed);
          const durationSec = td.trackDuration?.totalMilliseconds
            ? Math.max(30, Math.round(td.trackDuration.totalMilliseconds / 1000))
            : 205;
          const fileSizeBytes = Math.round(((spec.bitrateKbps * 1000) / 8) * durationSec);
          const coverSources = td.albumOfTrack?.coverArt?.sources || [];
          const bestCover =
            coverSources.find((s) => (s.width || 0) >= 600)?.url ||
            coverSources[0]?.url ||
            playlistCover;

          return {
            id,
            title,
            artist,
            album: cleanSpaces(td.albumOfTrack?.name || playlistName),
            year: 2025,
            durationSec,
            codec: spec.codec,
            bitDepth: spec.bitDepth,
            sampleRateKhz: spec.sampleRateKhz,
            bitrateKbps: spec.bitrateKbps,
            fileSizeBytes,
            coverUrl: bestCover,
            source: 'spotify',
            streamUrl: undefined,
            genre: playlistName,
            bpm: 92 + (hash % 46),
            explicit: td.contentRating?.label === 'EXPLICIT',
            externalUrl: `https://open.spotify.com/track/${spotifyTrackId}`,
            synthPreset: fallback.preset,
            liked: false,
            offlineCached: false,
            addedAt: entry.addedAt?.isoString || now,
          };
        })
        .filter((t): t is Track => Boolean(t));
    }
  }

  // Fallback Path: Embed trackList (up to 100 tracks) if Pathfinder is temporarily unreachable
  if (tracks.length === 0 && entity?.trackList && entity.trackList.length > 0) {
    tracks = entity.trackList
      .map((item, idx): Track | null => {
        const title = cleanSpaces(item.title || '');
        const artist = cleanSpaces(item.subtitle || '');
        if (!title || !artist) return null;
        const spotifyTrackId = (item.uri || '').split(':').pop() || `${playlistId}-${idx}`;
        const seed = `sp:${spotifyTrackId}:${artist}:${title}`;
        const hash = deterministicHash(seed);
        const spec = CODEC_POOL[hash % CODEC_POOL.length];
        const fallback = pickCoverForSeed(seed);
        const durationSec = item.duration ? Math.max(30, Math.round(item.duration / 1000)) : 200;
        const fileSizeBytes = Math.round(((spec.bitrateKbps * 1000) / 8) * durationSec);

        return {
          id: `sp-${spotifyTrackId}`,
          title,
          artist,
          album: playlistName,
          year: 2025,
          durationSec,
          codec: spec.codec,
          bitDepth: spec.bitDepth,
          sampleRateKhz: spec.sampleRateKhz,
          bitrateKbps: spec.bitrateKbps,
          fileSizeBytes,
          coverUrl: playlistCover,
          source: 'spotify',
          streamUrl: undefined,
          genre: playlistName,
          bpm: 92 + (hash % 46),
          explicit: Boolean(item.isExplicit),
          externalUrl: `https://open.spotify.com/track/${spotifyTrackId}`,
          synthPreset: fallback.preset,
          liked: false,
          offlineCached: false,
          addedAt: now,
        };
      })
      .filter((t): t is Track => Boolean(t));
  }

  if (tracks.length === 0) return null;

  const playlist: Playlist = {
    id: options?.isDefaultSet ? `pl-default-${playlistId}` : `pl-sp-${playlistId}`,
    name: playlistName.slice(0, 80),
    description: `${tracks.length} tracks · Curated by ${creatorName} · Auto-Synced with Spotify & Official Music Videos`,
    coverUrl: playlistCover,
    trackIds: tracks.map((t) => t.id),
    createdAt: now,
    updatedAt: now,
    sourceProvider: 'spotify',
    externalUrl: `https://open.spotify.com/playlist/${playlistId}`,
    autoSync: true,
    lastSyncedAt: now,
    isDefaultSet: Boolean(options?.isDefaultSet),
  };

  const result = { playlist, tracks };
  playlistCache.set(cacheKey, {
    freshUntil: Date.now() + 1000 * 60 * 15,
    staleUntil: Date.now() + 1000 * 60 * 60 * 24,
    data: result,
  });
  return result;
}

export async function resolveOfficialMusicVideo(
  title: string,
  artist: string,
  expectedDurationSec?: number,
): Promise<VideoResolution> {
  const cleanTitle =
    cleanSpaces(
      title
        .replace(/\((?:feat\.?|ft\.?|with|from|remastered|deluxe)[^)]*\)/gi, '')
        .replace(/\[[^\]]*\]/g, ''),
    ) || cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const cacheKey = `${primaryArtist.toLowerCase()}::${cleanTitle.toLowerCase()}::${expectedDurationSec || 0}`;
  const cached = videoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // Since Spotify public API does not provide song videos, resolve directly from YouTube Music / Official Music Video
  const ytMusicQuery = `${primaryArtist} ${cleanTitle} official music video`;
  const ytFallbackQuery = `${primaryArtist} ${cleanTitle} official audio`;
  const itunesQuery = `${primaryArtist} ${cleanTitle}`;

  const [ytMusicHtml, ytFallbackHtml, itunesMv] = await Promise.all([
    fetchTextWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(ytMusicQuery)}`,
      3800,
    ),
    fetchTextWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(ytFallbackQuery)}`,
      3500,
    ),
    fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(itunesQuery)}&entity=musicVideo&limit=3`,
      2600,
    ),
  ]);

  const rawCandidates = [
    ...extractStructuredYouTubeVideos(ytMusicHtml || '', 12),
    ...extractStructuredYouTubeVideos(ytFallbackHtml || '', 10),
  ];
  const verified = selectVerifiedYouTubeCandidates(
    { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
    rawCandidates,
    6,
  );
  const youtubeVideoIds = verified.map((v) => v.videoId);

  const youtubeVideoId = youtubeVideoIds[0] || null;
  const mvHit = (itunesMv?.results || []).find((m) =>
    scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist },
      { title: m.trackName || '', channelOrArtist: m.artistName || '' },
    ).accepted,
  );
  const videoStreamUrl = mvHit?.previewUrl || null;
  const artworkUrl = mvHit?.artworkUrl100
    ? mvHit.artworkUrl100.replace(/100x100bb/i, '600x600bb')
    : null;

  const videoThumbnailUrl = youtubeVideoId
    ? `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`
    : artworkUrl;

  const data: VideoResolution = {
    youtubeVideoId,
    youtubeVideoIds,
    youtubeEmbedUrl: youtubeVideoId
      ? `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&mute=1&controls=0&cc_load_policy=0&rel=0&modestbranding=1&playsinline=1`
      : null,
    youtubeWatchUrl: youtubeVideoId ? `https://www.youtube.com/watch?v=${youtubeVideoId}` : null,
    videoStreamUrl,
    videoThumbnailUrl,
    artworkUrl,
    provider: youtubeVideoId ? 'youtube_music' : videoStreamUrl ? 'itunes_mv' : 'none',
  };

  videoCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 60, data });
  return data;
}

interface JioSaavnDownloadEntry {
  quality?: string;
  link?: string;
  url?: string;
}

interface JioSaavnSongRaw {
  id?: string;
  name?: string;
  title?: string;
  duration?: number | string;
  language?: string;
  label?: string;
  album?: { name?: string };
  primaryArtists?: string;
  artists?: { primary?: Array<{ name?: string }> };
  downloadUrl?: JioSaavnDownloadEntry[];
}

export function decodeHtmlEntitiesBasic(input: string): string {
  return (input || '')
    .replace(/&amp;|&#0*38;|&#x26;/gi, '&')
    .replace(/&quot;|&#0*34;|&#x22;/gi, '"')
    .replace(/&#0*39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;|&#0*60;|&#x3c;/gi, '<')
    .replace(/&gt;|&#0*62;|&#x3e;/gi, '>')
    .replace(/&nbsp;|&#0*160;/gi, ' ');
}

interface VerifiedDirectCandidate {
  url: string;
  sourceId: string;
  sourceLabel: string;
  durationSec: number | null;
  isHls?: boolean;
  codec?: string;
  mime?: string;
}

export const SAAVN_MIRRORS = [
  'https://jiosavan-api-with-playlist.vercel.app',
  'https://saavn.sumit.co',
] as const;

export const DEFAULT_INVIDIOUS_MIRRORS = [
  'https://invidious.nerdvpn.de',
  'https://yt.chocolatemoo53.com',
  'https://inv.nadeko.net',
  'https://invidious.tiekoetter.com',
] as const;

export const DEFAULT_PIPED_MIRRORS = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.adminforge.de',
] as const;

const INVIDIOUS_REGISTRY_TTL_MS = 1000 * 60 * 30;
let cachedInvidiousRegistry: { expiresAt: number; mirrors: string[] } | null = null;
let inFlightInvidiousRegistry: Promise<string[]> | null = null;

function parseEnvMirrorList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => sanitizeAddonUrl(entry))
    .filter((u): u is string => Boolean(u));
}

function dedupeMirrorList(lists: Array<readonly string[]>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const clean = sanitizeAddonUrl(raw);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function getKnownInvidiousMirrors(customMirrors: string[] = []): string[] {
  const envMirrors = parseEnvMirrorList(process.env.INVIDIOUS_MIRRORS);
  const registryMirrors =
    cachedInvidiousRegistry && cachedInvidiousRegistry.expiresAt > Date.now()
      ? cachedInvidiousRegistry.mirrors
      : [];
  return dedupeMirrorList([customMirrors, envMirrors, registryMirrors, DEFAULT_INVIDIOUS_MIRRORS]);
}

function getKnownPipedMirrors(customMirrors: string[] = []): string[] {
  const envMirrors = parseEnvMirrorList(process.env.PIPED_MIRRORS);
  return dedupeMirrorList([customMirrors, envMirrors, DEFAULT_PIPED_MIRRORS]);
}

async function fetchDynamicInvidiousMirrors(): Promise<string[]> {
  const now = Date.now();
  if (cachedInvidiousRegistry && cachedInvidiousRegistry.expiresAt > now) {
    return cachedInvidiousRegistry.mirrors;
  }
  if (inFlightInvidiousRegistry) return inFlightInvidiousRegistry;
  inFlightInvidiousRegistry = (async () => {
    try {
      const res = await fetchJsonWithStatus<unknown[]>(
        'https://api.invidious.io/instances.json?sort_by=type,health',
        1800,
        { noStore: true },
      );
      if (res.outcome !== 'ok' || !Array.isArray(res.data)) {
        return cachedInvidiousRegistry?.mirrors || [];
      }
      const discovered: string[] = [];
      for (const entry of res.data) {
        if (!Array.isArray(entry) || entry.length < 2) continue;
        const meta = entry[1] as { type?: unknown; api?: unknown; uri?: unknown } | null;
        if (!meta || meta.type !== 'https' || meta.api !== true || typeof meta.uri !== 'string') {
          continue;
        }
        const clean = sanitizeAddonUrl(meta.uri);
        if (clean) discovered.push(clean);
      }
      const deduped = dedupeMirrorList([discovered]).slice(0, 8);
      cachedInvidiousRegistry = {
        expiresAt: Date.now() + INVIDIOUS_REGISTRY_TTL_MS,
        mirrors: deduped,
      };
      return deduped;
    } catch {
      return cachedInvidiousRegistry?.mirrors || [];
    } finally {
      inFlightInvidiousRegistry = null;
    }
  })();
  return inFlightInvidiousRegistry;
}

function isRetryableMirrorFailure(outcome: string, status: number | null): boolean {
  return (
    outcome === 'timeout' ||
    outcome === 'network_error' ||
    status === 401 ||
    status === 402 ||
    status === 403 ||
    status === 404 ||
    status === 410 ||
    status === 429 ||
    (status !== null && status >= 500)
  );
}

export function getSourcePoolStatus(): {
  jamendoConfigured: boolean;
  saavnMirrors: number;
  audiusReady: boolean;
  archiveOrgReady: boolean;
  soundcloudReady: boolean;
  invidiousMirrors: number;
  pipedMirrors: number;
} {
  const invidiousList = getKnownInvidiousMirrors();
  const pipedList = getKnownPipedMirrors();
  return {
    jamendoConfigured: Boolean(process.env.JAMENDO_CLIENT_ID?.trim()),
    saavnMirrors: SAAVN_MIRRORS.length,
    audiusReady:
      !isUpstreamHostCoolingDown('https://api.audius.co') ||
      !isUpstreamHostCoolingDown('https://discoveryprovider.audius.co'),
    archiveOrgReady: !isUpstreamHostCoolingDown('https://archive.org'),
    soundcloudReady: !isUpstreamHostCoolingDown('https://api-v2.soundcloud.com'),
    invidiousMirrors: invidiousList.filter((u) => !isUpstreamHostCoolingDown(u)).length,
    pipedMirrors: pipedList.filter((u) => !isUpstreamHostCoolingDown(u)).length,
  };
}


type ProbeResult = 'verified' | 'unprobed' | 'rejected';

/**
 * Probes a direct audio stream URL with a tiny byte-range GET (with HEAD fallback) to verify:
 * 1) Never a known 30s preview host (Spotify/Deezer/iTunes preview clips)
 * 2) Rejects explicit error pages (HTML/JSON) or small byte sizes (< 650 KB)
 * 3) Distinguishes confirmed 200/206 audio payloads ('verified') from edge probe blocks/timeouts ('unprobed')
 */
async function fetchHeadProbeResponse(url: string, timeoutMs = 1400): Promise<Response | null> {
  const headController = new AbortController();
  const headTimer = setTimeout(() => headController.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'HEAD',
      signal: headController.signal,
      redirect: 'follow',
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0 KOVA-Verifier/2.2' },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(headTimer);
  }
}

async function probeFullAudioStreamUrl(url: string): Promise<ProbeResult> {
  if (!url || !url.startsWith('https://') || isKnownPreviewClipUrl(url)) return 'rejected';
  let res: Response | null = null;
  const getController = new AbortController();
  const getTimer = setTimeout(() => getController.abort(), 2200);
  try {
    res = await fetch(url, {
      method: 'GET',
      signal: getController.signal,
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        Range: 'bytes=0-1',
        'User-Agent': 'Mozilla/5.0 KOVA-Verifier/2.2',
      },
    });
  } catch {
    res = null;
  } finally {
    clearTimeout(getTimer);
  }
  if (res && (res.status === 404 || res.status === 410 || res.status === 451)) {
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    return 'rejected';
  }
  if (!res || (!res.ok && res.status !== 206)) {
    if (res) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
    }
    res = await fetchHeadProbeResponse(url, 1400);
    if (!res) return 'unprobed';
  }
  try {
    if (res.status === 404 || res.status === 410 || res.status === 451) return 'rejected';
    if (!res.ok && res.status !== 206) return 'unprobed';
    if (isKnownPreviewClipUrl(res.url)) return 'rejected';
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (
      ct &&
      (ct.includes('text/html') || ct.includes('application/json') || ct.includes('application/xml'))
    ) {
      return 'rejected';
    }
    if (
      ct &&
      !ct.includes('audio/') &&
      !ct.includes('video/mp4') &&
      !ct.includes('video/webm') &&
      !ct.includes('application/octet-stream')
    ) {
      return 'unprobed';
    }

    // Parse total size from Content-Range ("bytes 0-1023/4812904") or Content-Length
    let totalBytes: number | null = null;
    const cr = res.headers.get('content-range');
    if (cr) {
      const m = cr.match(/\/(\d+)$/);
      if (m) totalBytes = Number(m[1]);
    }
    if (totalBytes === null) {
      const cl = res.headers.get('content-length');
      if (cl && res.status === 200) totalBytes = Number(cl);
    }
    if (totalBytes !== null && !isFullLengthByteSize(totalBytes)) {
      return 'rejected';
    }
    if (totalBytes === null) return 'unprobed';
    return 'verified';
  } catch {
    return 'unprobed';
  }
}

async function verifyFullAudioStreamUrl(url: string): Promise<boolean> {
  return (await probeFullAudioStreamUrl(url)) === 'verified';
}

function pickSaavnDownloadByQuality<T extends { quality?: string; link?: string; url?: string }>(
  downloads: T[],
  quality?: string,
): { chosen: T | undefined; bitrateTag: string } {
  const valid = downloads.filter((d) => Boolean(d?.link || d?.url));
  const q = (quality || '').toLowerCase();
  const find = (re: RegExp) => valid.find((d) => re.test(d.quality || ''));
  let chosen: T | undefined;
  if (q === 'data_saver') {
    chosen = find(/96/) || find(/128/) || find(/160/) || find(/320/) || valid[0];
  } else if (q === 'high_320') {
    chosen = find(/160/) || find(/128/) || find(/320/) || find(/96/) || valid[valid.length - 1];
  } else {
    chosen = find(/320/) || find(/160/) || find(/96/) || valid[valid.length - 1];
  }
  const urlPath = (chosen?.url || chosen?.link || '').toLowerCase();
  const qualMeta = (chosen?.quality || '').toLowerCase();
  const bitrateTag = /_320\b/.test(urlPath)
    ? '320K'
    : /_160\b/.test(urlPath)
      ? '160K'
      : /_128\b/.test(urlPath)
        ? '128K'
        : /_96\b/.test(urlPath)
          ? '96K'
          : /320/.test(qualMeta)
            ? '320K'
            : /160/.test(qualMeta)
              ? '160K'
              : /128/.test(qualMeta)
                ? '128K'
                : /96/.test(qualMeta)
                  ? '96K'
                  : 'HD';
  return { chosen, bitrateTag };
}

function sortBitrateByQuality<T>(
  streams: T[],
  getBitrate: (item: T) => number,
  quality?: string,
): T[] {
  const q = (quality || '').toLowerCase();
  if (q === 'data_saver') {
    return [...streams].sort((a, b) => Math.abs(getBitrate(a) - 96000) - Math.abs(getBitrate(b) - 96000));
  }
  if (q === 'high_320') {
    return [...streams].sort((a, b) => Math.abs(getBitrate(a) - 160000) - Math.abs(getBitrate(b) - 160000));
  }
  return [...streams].sort((a, b) => getBitrate(b) - getBitrate(a));
}

export async function resolveDirectFullAudioStream(
  title: string,
  artist: string,
  expectedDurationSec?: number,
  broad = false,
  quality?: string,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<{ directAudioUrl: string | null; durationSec: number | null; bitrateTag?: string }> {
  const cleanTitle = cleanSpaces(stripTrackTitleMetadataNoise(title)) || cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const query = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!query) return { directAudioUrl: null, durationSec: null };

  const results: JioSaavnSongRaw[] = [];
  let usedHost = 'www.jiosaavn.com';
  let firstFailure: {
    outcome: 'http_error' | 'timeout' | 'network_error';
    status: number | null;
    error?: string;
    host: string;
  } | null = null;

  // Primary: direct official JioSaavn Web API (no third-party Cloudflare Worker quota 1027)
  const directQueries = [query];
  if (broad && cleanTitle.length >= 3 && cleanTitle.toLowerCase() !== query.toLowerCase()) {
    directQueries.push(cleanTitle);
  }
  const directResList = await Promise.all(
    directQueries.map((qStr) => fetchJioSaavnDirectSearch(qStr, 12, 4200)),
  );
  for (const dr of directResList) {
    if (dr.ok && dr.results.length > 0) {
      results.push(...dr.results);
    } else if (!dr.ok && !firstFailure) {
      firstFailure = {
        outcome: dr.status ? 'http_error' : dr.error === 'AbortError' ? 'timeout' : 'network_error',
        status: dr.status,
        error: dr.error,
        host: 'www.jiosaavn.com',
      };
    }
  }

  // Fallback: multi-mirror JioSaavn pool (jiosavan-api-with-playlist.vercel.app first, saavn.sumit.co second)
  if (results.length === 0) {
    const mirrorQueries = [query];
    if (broad && cleanTitle.length >= 3 && cleanTitle.toLowerCase() !== query.toLowerCase()) {
      mirrorQueries.push(cleanTitle);
    }
    for (const mirrorBase of SAAVN_MIRRORS) {
      if (isUpstreamHostCoolingDown(mirrorBase)) continue;
      const responses = await Promise.all(
        mirrorQueries.map((mq, idx) =>
          fetchJsonWithStatus<{ data?: { results?: JioSaavnSongRaw[] } }>(
            `${mirrorBase}/api/search/songs?query=${encodeURIComponent(mq)}&limit=${idx === 0 ? 12 : 10}`,
            3200,
          ),
        ),
      );
      let mirrorSawResults = false;
      let mirrorFailed = false;
      for (const r of responses) {
        if (r.outcome !== 'ok') {
          mirrorFailed = true;
          if (!firstFailure) {
            firstFailure = {
              outcome: r.outcome,
              status: r.status,
              error: r.error,
              host: r.host,
            };
          }
          if (isRetryableMirrorFailure(r.outcome, r.status)) {
            recordUpstreamHostFailure(mirrorBase, r.status, r.error);
          }
          continue;
        }
        if (Array.isArray(r.data?.data?.results) && r.data.data.results.length > 0) {
          mirrorSawResults = true;
          usedHost = getHostFromUrl(mirrorBase);
          results.push(...r.data.data.results);
        }
      }
      if (mirrorSawResults) {
        recordUpstreamHostSuccess(mirrorBase);
        break;
      }
      if (!mirrorFailed) {
        recordUpstreamHostSuccess(mirrorBase);
      }
    }
  }

  if (results.length === 0) {
    if (firstFailure) {
      diagnostics?.push({
        source: 'jiosaavn',
        outcome: firstFailure.outcome,
        host: firstFailure.host,
        ...(firstFailure.status !== null ? { status: firstFailure.status } : {}),
        ...(firstFailure.error ? { error: firstFailure.error } : {}),
      });
    } else {
      diagnostics?.push({ source: 'jiosaavn', outcome: 'no_match', host: 'www.jiosaavn.com' });
    }
    return { directAudioUrl: null, durationSec: null };
  }

  const ranked: Array<{ score: number; url: string; durationSec: number; bitrateTag: string }> = [];
  const seenUrls = new Set<string>();
  const minScore = broad ? 55 : 60;

  for (const item of results) {
    const rawName = decodeHtmlEntitiesBasic(item.name || item.title || '');
    const rawArtists =
      Array.isArray(item.artists?.primary) && item.artists.primary.length > 0
        ? item.artists.primary.map((a) => decodeHtmlEntitiesBasic(a.name || '')).filter(Boolean).join(', ')
        : decodeHtmlEntitiesBasic(item.primaryArtists || '');
    const dur = Number(item.duration);
    const durationSec = Number.isFinite(dur) ? Math.round(dur) : null;
    if (!rawName || !isFullLengthDuration(durationSec, expectedDurationSec)) continue;

    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
      {
        title: rawName,
        channelOrArtist: rawArtists,
        durationSec: durationSec!,
        isLive: false,
        language: item.language,
        albumOrLabel: decodeHtmlEntitiesBasic(`${item.album?.name || ''} ${item.label || ''}`).trim(),
      },
    );
    if (!match.accepted || match.score < minScore) continue;

    const downloads = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
    const { chosen: pickBitrateUrl, bitrateTag } = pickSaavnDownloadByQuality(downloads, quality);
    const chosenUrl = (pickBitrateUrl?.link || pickBitrateUrl?.url || '').replace(/^http:\/\//i, 'https://');
    if (!chosenUrl.startsWith('https://') || seenUrls.has(chosenUrl)) continue;
    seenUrls.add(chosenUrl);
    ranked.push({ score: match.score, url: chosenUrl, durationSec: durationSec!, bitrateTag });
  }

  ranked.sort((a, b) => b.score - a.score);
  let unprobedFallback: { directAudioUrl: string; durationSec: number; bitrateTag: string } | null = null;
  for (const cand of ranked.slice(0, 3)) {
    const probe = await probeFullAudioStreamUrl(cand.url);
    if (probe === 'verified') {
      diagnostics?.push({ source: 'jiosaavn', outcome: 'hit', host: usedHost });
      return { directAudioUrl: cand.url, durationSec: cand.durationSec, bitrateTag: cand.bitrateTag };
    }
    if (probe === 'unprobed' && !unprobedFallback) {
      unprobedFallback = {
        directAudioUrl: cand.url,
        durationSec: cand.durationSec,
        bitrateTag: cand.bitrateTag,
      };
    }
  }

  if (unprobedFallback) {
    diagnostics?.push({ source: 'jiosaavn', outcome: 'hit', host: usedHost });
    return unprobedFallback;
  }
  diagnostics?.push({ source: 'jiosaavn', outcome: 'no_match', host: usedHost });
  return { directAudioUrl: null, durationSec: null };
}

interface AudiusTrackRaw {
  id?: string;
  title?: string;
  orig_filename?: string;
  duration?: number;
  is_streamable?: boolean;
  play_count?: number;
  user?: { name?: string; handle?: string; is_verified?: boolean };
}

function safeNormalizeMatchText(input: string): string {
  return stripTrackTitleMetadataNoise(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|with|official[^)]*|audio|video|lyrics?|hd|4k|remaster(?:ed)?|deluxe|explicit)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(?:feat|ft)\.?\s+.*$/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitMatchedArtistFromTitle(
  rawTitle: string,
  rawUploader: string,
  primaryArtist: string,
): { titleForScore: string; artistForScore: string; hasArtistInTitle: boolean; artistTokens: string[] } {
  const artistTokens = safeNormalizeMatchText(primaryArtist)
    .split(' ')
    .filter((w) => w.length >= 2 && w !== 'the' && w !== 'and' && w !== 'feat' && w !== 'ft');
  const titleNorm = safeNormalizeMatchText(rawTitle);
  const titleTokenSet = new Set(titleNorm.split(' ').filter(Boolean));
  const hasArtistInTitle =
    artistTokens.length > 0 &&
    artistTokens.every((tok) => titleTokenSet.has(tok));

  if (hasArtistInTitle) {
    const escapedArtist = primaryArtist
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
    const stripped = escapedArtist
      ? rawTitle
          .replace(new RegExp(`\\b${escapedArtist}\\b`, 'ig'), ' ')
          .replace(/^[\s\-–—:|/]+|[\s\-–—:|/]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      : rawTitle;
    return {
      titleForScore: stripped || rawTitle,
      artistForScore: rawUploader ? `${primaryArtist} ${rawUploader}` : primaryArtist,
      hasArtistInTitle: true,
      artistTokens,
    };
  }
  return {
    titleForScore: rawTitle,
    artistForScore: rawUploader,
    hasArtistInTitle: false,
    artistTokens,
  };
}

export function rankAudiusTracks(
  items: AudiusTrackRaw[],
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  broad = false,
): Array<{ score: number; id: string; durationSec: number; tier: 1 | 2 }> {
  const tier1: Array<{ score: number; id: string; durationSec: number; tier: 1 }> = [];
  const tier2: Array<{ score: number; id: string; durationSec: number; tier: 2 }> = [];
  const minScoreTier1 = broad ? 70 : 75;
  const meaningfulArtistTokens = safeNormalizeMatchText(primaryArtist)
    .split(' ')
    .filter((w) => w.length >= 2 && w !== 'the' && w !== 'and' && w !== 'feat' && w !== 'ft');
  const meaningfulTitleTokens = safeNormalizeMatchText(cleanTitle)
    .split(' ')
    .filter((w) => w.length >= 2 && w !== 'the' && w !== 'and' && w !== 'feat' && w !== 'ft');

  for (const item of items.slice(0, 12)) {
    if (!item.id || !item.title || item.is_streamable === false) continue;
    const dur = Number(item.duration);
    if (!isFullLengthDuration(dur, expectedDurationSec)) continue;

    const hasYtIdTag =
      /\[[a-zA-Z0-9_-]{11}\]/.test(item.orig_filename || '') ||
      /\[[a-zA-Z0-9_-]{11}\]/.test(item.title);
    const uploaderRaw = item.user?.name || item.user?.handle || '';
    const uploaderNorm = safeNormalizeMatchText(
      `${item.user?.name || ''} ${item.user?.handle || ''}`,
    );
    const matchedArtistTokens = meaningfulArtistTokens.filter((tok) =>
      uploaderNorm.includes(tok),
    ).length;
    const exactUploaderMatch =
      meaningfulArtistTokens.length > 0 &&
      matchedArtistTokens === meaningfulArtistTokens.length;

    // Tier 1: Verified official uploader or strong play count, no embedded YouTube rip tag.
    if (
      !hasYtIdTag &&
      exactUploaderMatch &&
      (Boolean(item.user?.is_verified) || (item.play_count || 0) >= 500)
    ) {
      const match = scoreTrackMatch(
        { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
        {
          title: item.title,
          channelOrArtist: uploaderRaw,
          durationSec: dur,
          isLive: false,
          origFilename: item.orig_filename || null,
        },
      );
      if (match.accepted && match.score >= minScoreTier1) {
        tier1.push({
          score: match.score + (item.user?.is_verified ? 20 : 10),
          id: item.id,
          durationSec: Math.round(dur),
          tier: 1,
        });
        continue;
      }
    }

    // Tier 2 fallback: community upload whose normalized title contains BOTH song title and
    // primary artist tokens, still passing anti-cover/remix/slowed/30s-preview checks.
    const titleWithoutYtTag = item.title.replace(/\[[a-zA-Z0-9_-]{11}\]/g, ' ');
    const titleNorm = safeNormalizeMatchText(titleWithoutYtTag);
    const titleTokens = new Set(titleNorm.split(' ').filter(Boolean));
    const hasAllTitleTokens =
      meaningfulTitleTokens.length > 0 &&
      meaningfulTitleTokens.every((tok) => titleTokens.has(tok) || titleNorm.includes(tok));
    const hasAllArtistTokens =
      meaningfulArtistTokens.length > 0 &&
      meaningfulArtistTokens.every((tok) => titleTokens.has(tok) || titleNorm.includes(tok));
    if (!hasAllTitleTokens || !hasAllArtistTokens) continue;

    const split = splitMatchedArtistFromTitle(titleWithoutYtTag, uploaderRaw, primaryArtist);
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
      {
        title: split.titleForScore,
        channelOrArtist: split.artistForScore,
        durationSec: dur,
        isLive: false,
        // Allow [11-char] yt-id tags solely in Tier 2 while preserving every noise/variant rule.
        origFilename: null,
      },
    );
    if (!match.accepted) continue;

    const closeDuration =
      typeof expectedDurationSec === 'number' &&
      expectedDurationSec >= 65 &&
      Math.abs(dur - expectedDurationSec) <= 12;
    const minScoreTier2 = closeDuration ? (broad ? 68 : 72) : 82;
    if (match.score < minScoreTier2) continue;

    tier2.push({
      score: match.score,
      id: item.id,
      durationSec: Math.round(dur),
      tier: 2,
    });
  }

  if (tier1.length > 0) {
    tier1.sort((a, b) => b.score - a.score);
    return tier1;
  }
  tier2.sort((a, b) => b.score - a.score);
  return tier2;
}

async function resolveAudiusFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  broad = false,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!query) return null;
  const audiusHosts = ['https://api.audius.co', 'https://discoveryprovider.audius.co'];
  let activeAudiusHost = audiusHosts[0];
  let searchRes: Awaited<ReturnType<typeof fetchJsonWithStatus<{ data?: AudiusTrackRaw[] }>>> | null = null;
  for (const host of audiusHosts) {
    if (isUpstreamHostCoolingDown(host)) continue;
    const res = await fetchJsonWithStatus<{ data?: AudiusTrackRaw[] }>(
      `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=KOVA`,
      3200,
    );
    if (res.outcome === 'ok') {
      recordUpstreamHostSuccess(host);
      activeAudiusHost = host;
      searchRes = res;
      break;
    }
    recordUpstreamHostFailure(host, res.status, res.error);
    searchRes = res;
  }
  if (!searchRes) {
    diagnostics?.push({
      source: 'audius',
      outcome: 'circuit_open',
      host: 'api.audius.co',
    });
    return null;
  }
  if (searchRes.outcome !== 'ok') {
    diagnostics?.push({
      source: 'audius',
      outcome: searchRes.outcome,
      host: searchRes.host,
      ...(searchRes.status !== null ? { status: searchRes.status } : {}),
      ...(searchRes.error ? { error: searchRes.error } : {}),
    });
    return null;
  }
  const items = Array.isArray(searchRes.data?.data) ? searchRes.data.data : [];
  if (items.length === 0) {
    diagnostics?.push({ source: 'audius', outcome: 'no_match', host: searchRes.host });
    return null;
  }

  const ranked = rankAudiusTracks(items, cleanTitle, primaryArtist, expectedDurationSec, broad);
  let unprobedFallback: VerifiedDirectCandidate | null = null;
  for (const cand of ranked.slice(0, 2)) {
    const streamUrl = `${activeAudiusHost}/v1/tracks/${encodeURIComponent(cand.id)}/stream?app_name=KOVA`;
    const sourceLabel = cand.tier === 1 ? 'Audius 320K Verified' : 'Audius Open MP3';
    const probe = await probeFullAudioStreamUrl(streamUrl);
    if (probe === 'verified') {
      diagnostics?.push({ source: 'audius', outcome: 'hit', host: searchRes.host });
      return {
        url: streamUrl,
        sourceId: 'audius',
        sourceLabel,
        durationSec: cand.durationSec,
        codec: 'MP3',
        mime: 'audio/mpeg',
      };
    }
    if (probe === 'unprobed' && !unprobedFallback) {
      unprobedFallback = {
        url: streamUrl,
        sourceId: 'audius',
        sourceLabel,
        durationSec: cand.durationSec,
        codec: 'MP3',
        mime: 'audio/mpeg',
      };
    }
  }
  if (unprobedFallback) {
    diagnostics?.push({ source: 'audius', outcome: 'hit', host: searchRes.host });
    return unprobedFallback;
  }
  diagnostics?.push({ source: 'audius', outcome: 'no_match', host: searchRes.host });
  return null;
}

interface PipedSearchItemRaw {
  url?: string;
  title?: string;
  uploaderName?: string;
  duration?: number;
  isShort?: boolean;
}

interface PipedStreamResponseRaw {
  duration?: number;
  audioStreams?: Array<{ url?: string; bitrate?: number; mimeType?: string }>;
}

async function resolvePipedFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  quality?: string,
  diagnostics?: FullAudioUpstreamStatus[],
  customMirrors: string[] = [],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${primaryArtist} ${cleanTitle} official audio`);
  if (!query) return null;
  const instances = getKnownPipedMirrors(customMirrors);
  let attempted = 0;

  for (const host of instances) {
    if (attempted >= 3) break;
    const hostName = getHostFromUrl(host);
    if (isUpstreamHostCoolingDown(host)) {
      diagnostics?.push({ source: 'piped', outcome: 'circuit_open', host: hostName });
      continue;
    }
    attempted += 1;
    const searchRes = await fetchJsonWithStatus<{ items?: PipedSearchItemRaw[] }>(
      `${host}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
      2000,
    );
    if (searchRes.outcome !== 'ok') {
      if (isRetryableMirrorFailure(searchRes.outcome, searchRes.status)) {
        recordUpstreamHostFailure(host, searchRes.status, searchRes.error);
      }
      diagnostics?.push({
        source: 'piped',
        outcome: searchRes.outcome,
        host: hostName,
        ...(searchRes.status !== null ? { status: searchRes.status } : {}),
        ...(searchRes.error ? { error: searchRes.error } : {}),
      });
      continue;
    }
    const items = Array.isArray(searchRes.data?.items) ? searchRes.data.items : [];
    let bestId: string | null = null;
    let bestScore = -Infinity;
    let bestDur: number | null = null;

    for (const item of items.slice(0, 8)) {
      if (item.isShort || !item.url || !item.title) continue;
      const m = item.url.match(/v=([a-zA-Z0-9_-]{11})/);
      if (!m) continue;
      const dur = Number(item.duration);
      if (!isFullLengthDuration(dur, expectedDurationSec)) continue;
      const match = scoreTrackMatch(
        { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
        { title: item.title, channelOrArtist: item.uploaderName || '', durationSec: dur, isLive: false },
      );
      if (!match.accepted || match.score < 58) continue;
      if (match.score > bestScore) {
        bestScore = match.score;
        bestId = m[1];
        bestDur = Math.round(dur);
      }
    }

    if (!bestId) {
      diagnostics?.push({ source: 'piped', outcome: 'no_match', host: hostName });
      continue;
    }
    const streamRes = await fetchJsonWithStatus<PipedStreamResponseRaw>(
      `${host}/streams/${bestId}`,
      2000,
    );
    if (streamRes.outcome !== 'ok') {
      if (isRetryableMirrorFailure(streamRes.outcome, streamRes.status)) {
        recordUpstreamHostFailure(host, streamRes.status, streamRes.error);
      }
      diagnostics?.push({
        source: 'piped',
        outcome: streamRes.outcome,
        host: hostName,
        ...(streamRes.status !== null ? { status: streamRes.status } : {}),
        ...(streamRes.error ? { error: `streams:${streamRes.error}` } : {}),
      });
      continue;
    }
    recordUpstreamHostSuccess(host);
    const audioStreams = sortBitrateByQuality(
      (streamRes.data?.audioStreams || []).filter((s) => Boolean(s.url && s.url.startsWith('https://'))),
      (s) => s.bitrate || 0,
      quality,
    );

    const preferred =
      audioStreams.find((s) => /audio\/mp4/i.test(s.mimeType || '')) || audioStreams[0];
    if (preferred?.url) {
      const ok = await verifyFullAudioStreamUrl(preferred.url);
      if (ok) {
        const kbps = preferred.bitrate ? Math.round(preferred.bitrate / 1000) : null;
        diagnostics?.push({ source: 'piped', outcome: 'hit', host: hostName });
        return {
          url: preferred.url,
          sourceId: 'piped',
          sourceLabel: kbps ? `Piped ${kbps}K Full` : 'Piped Direct Full Audio',
          durationSec:
            streamRes.data?.duration && streamRes.data.duration >= 65
              ? Math.round(streamRes.data.duration)
              : bestDur,
        };
      }
      diagnostics?.push({ source: 'piped', outcome: 'unverified', host: hostName });
    } else {
      diagnostics?.push({ source: 'piped', outcome: 'no_match', host: hostName });
    }
  }
  return null;
}

async function resolveCustomAddonFullAudio(
  addonUrl: string,
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
): Promise<VerifiedDirectCandidate | null> {
  const sep = addonUrl.includes('?') ? '&' : '?';
  const reqUrl = `${addonUrl}${sep}title=${encodeURIComponent(cleanTitle)}&artist=${encodeURIComponent(primaryArtist)}&duration=${expectedDurationSec || 0}`;
  const res = await fetchJsonWithTimeout<{
    url?: string;
    streamUrl?: string;
    directAudioUrl?: string;
    durationSec?: number;
    duration?: number;
  }>(reqUrl, 3000);
  const candidateUrl = (res?.directAudioUrl || res?.streamUrl || res?.url || '').trim();
  if (!candidateUrl.startsWith('https://')) return null;
  const dur = Number(res?.durationSec ?? res?.duration ?? 0);
  if (dur > 0 && !isFullLengthDuration(dur, expectedDurationSec)) return null;
  const verified = await verifyFullAudioStreamUrl(candidateUrl);
  if (!verified) return null;
  let label = 'Custom Addon';
  try {
    label = new URL(addonUrl).hostname.replace(/^www\./, '');
  } catch {
    /* ignore */
  }
  return {
    url: candidateUrl,
    sourceId: `addon:${label}`,
    sourceLabel: `Addon · ${label}`,
    durationSec: dur >= 65 ? Math.round(dur) : expectedDurationSec ?? null,
  };
}

async function resolveSaavnMirrorFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  broad = false,
  quality?: string,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!query) return null;

  let firstFailure: {
    outcome: 'http_error' | 'timeout' | 'network_error';
    status: number | null;
    error?: string;
    host: string;
  } | null = null;
  let sawResults = false;

  const tryCandidates = async (results: JioSaavnSearchSong[], hostLabel: string): Promise<VerifiedDirectCandidate | null> => {
    const ranked: Array<{ score: number; url: string; durationSec: number; bitrateTag: string }> = [];
    for (const s of results) {
      const rawTitle = cleanSpaces(decodeHtmlEntitiesBasic(s.name || s.title || ''));
      const rawArtist = cleanSpaces(
        s.artists?.primary
          ?.map((a) => decodeHtmlEntitiesBasic(a.name || ''))
          .filter(Boolean)
          .join(', ') || decodeHtmlEntitiesBasic(s.primaryArtists || ''),
      );
      const dur = Number(s.duration || 0);
      if (!rawTitle || !isFullLengthDuration(dur, expectedDurationSec)) continue;
      const match = scoreTrackMatch(
        { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
        {
          title: rawTitle,
          channelOrArtist: rawArtist,
          durationSec: dur,
          isLive: false,
          language: s.language,
          albumOrLabel: decodeHtmlEntitiesBasic(`${s.album?.name || ''} ${s.label || ''}`).trim(),
        },
      );
      if (!match.accepted || match.score < (broad ? 56 : 62)) continue;
      const dl = (s.downloadUrl || []).filter((d) => Boolean(d.url || d.link));
      const { chosen: best, bitrateTag } = pickSaavnDownloadByQuality(dl, quality);
      const streamUrl = (best?.url || best?.link || '').trim().replace(/^http:\/\//i, 'https://');
      if (!streamUrl.startsWith('https://')) continue;
      ranked.push({ score: match.score, url: streamUrl, durationSec: Math.round(dur), bitrateTag });
    }

    ranked.sort((a, b) => b.score - a.score);
    let unprobedFallback: VerifiedDirectCandidate | null = null;
    for (const pick of ranked.slice(0, 2)) {
      const probe = await probeFullAudioStreamUrl(pick.url);
      if (probe === 'verified') {
        diagnostics?.push({ source: 'saavn_mirror', outcome: 'hit', host: hostLabel });
        return {
          url: pick.url,
          sourceId: 'saavn_mirror',
          sourceLabel:
            pick.bitrateTag === '96K'
              ? 'Saavn Mirror 96K Saver'
              : `Saavn Edge Mirror ${pick.bitrateTag}`,
          durationSec: pick.durationSec,
          codec: 'AAC',
          mime: 'audio/mp4',
        };
      }
      if (probe === 'unprobed' && !unprobedFallback) {
        unprobedFallback = {
          url: pick.url,
          sourceId: 'saavn_mirror',
          sourceLabel:
            pick.bitrateTag === '96K'
              ? 'Saavn Mirror 96K Saver'
              : `Saavn Edge Mirror ${pick.bitrateTag}`,
          durationSec: pick.durationSec,
          codec: 'AAC',
          mime: 'audio/mp4',
        };
      }
    }
    if (unprobedFallback) {
      diagnostics?.push({ source: 'saavn_mirror', outcome: 'hit', host: hostLabel });
      return unprobedFallback;
    }
    return null;
  };

  // Try external Saavn mirrors in priority order (never duplicate geo-filtered www.jiosaavn.com here).
  let attemptedMirror = false;
  for (const mirrorBase of SAAVN_MIRRORS) {
    const hostName = getHostFromUrl(mirrorBase);
    if (isUpstreamHostCoolingDown(mirrorBase)) {
      diagnostics?.push({ source: 'saavn_mirror', outcome: 'circuit_open', host: hostName });
      continue;
    }
    attemptedMirror = true;
    const mirrorEndpoint = `${mirrorBase}/api/search/songs?query=${encodeURIComponent(query)}&limit=12`;
    const mirrorRes = await fetchJsonWithStatus<{ data?: { results?: JioSaavnSearchSong[] } }>(
      mirrorEndpoint,
      3000,
    );
    if (mirrorRes.outcome === 'ok') {
      recordUpstreamHostSuccess(mirrorBase);
      const list = mirrorRes.data?.data?.results || [];
      if (list.length > 0) {
        sawResults = true;
        const hit = await tryCandidates(list, mirrorRes.host);
        if (hit) return hit;
      }
    } else {
      if (isRetryableMirrorFailure(mirrorRes.outcome, mirrorRes.status)) {
        recordUpstreamHostFailure(mirrorBase, mirrorRes.status, mirrorRes.error);
      }
      if (!firstFailure) {
        firstFailure = {
          outcome: mirrorRes.outcome,
          status: mirrorRes.status,
          error: mirrorRes.error,
          host: mirrorRes.host,
        };
      }
    }
  }

  if (firstFailure && !sawResults) {
    diagnostics?.push({
      source: 'saavn_mirror',
      outcome: firstFailure.outcome,
      host: firstFailure.host,
      ...(firstFailure.status !== null ? { status: firstFailure.status } : {}),
      ...(firstFailure.error ? { error: firstFailure.error } : {}),
    });
  } else if (attemptedMirror) {
    diagnostics?.push({
      source: 'saavn_mirror',
      outcome: 'no_match',
      host: getHostFromUrl(SAAVN_MIRRORS[0]),
    });
  }
  return null;
}

interface InvidiousSearchItemRaw {
  videoId?: string;
  title?: string;
  author?: string;
  lengthSeconds?: number;
  liveNow?: boolean;
}

interface InvidiousVideoResponseRaw {
  lengthSeconds?: number;
  adaptiveFormats?: Array<{ url?: string; type?: string; bitrate?: string | number }>;
}

async function resolveInvidiousFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  quality?: string,
  diagnostics?: FullAudioUpstreamStatus[],
  customMirrors: string[] = [],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${primaryArtist} ${cleanTitle} audio`);
  if (!query) return null;
  await fetchDynamicInvidiousMirrors().catch(() => []);
  const instances = getKnownInvidiousMirrors(customMirrors);
  let attempted = 0;

  for (const host of instances) {
    if (attempted >= 3) break;
    const hostName = getHostFromUrl(host);
    if (isUpstreamHostCoolingDown(host)) {
      diagnostics?.push({ source: 'invidious', outcome: 'circuit_open', host: hostName });
      continue;
    }
    attempted += 1;
    const searchRes = await fetchJsonWithStatus<InvidiousSearchItemRaw[]>(
      `${host}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
      2000,
    );
    if (searchRes.outcome !== 'ok') {
      if (isRetryableMirrorFailure(searchRes.outcome, searchRes.status)) {
        recordUpstreamHostFailure(host, searchRes.status, searchRes.error);
      }
      diagnostics?.push({
        source: 'invidious',
        outcome: searchRes.outcome,
        host: hostName,
        ...(searchRes.status !== null ? { status: searchRes.status } : {}),
        ...(searchRes.error ? { error: searchRes.error } : {}),
      });
      continue;
    }
    const items = searchRes.data;
    if (!Array.isArray(items) || items.length === 0) {
      diagnostics?.push({ source: 'invidious', outcome: 'no_match', host: hostName });
      continue;
    }

    let bestId: string | null = null;
    let bestScore = -Infinity;
    let bestDur: number | null = null;

    for (const item of items.slice(0, 8)) {
      if (!item.videoId || !item.title || item.liveNow) continue;
      const dur = Number(item.lengthSeconds || 0);
      if (!isFullLengthDuration(dur, expectedDurationSec)) continue;
      const match = scoreTrackMatch(
        { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
        { title: item.title, channelOrArtist: item.author || '', durationSec: dur, isLive: false },
      );
      if (!match.accepted || match.score < 56) continue;
      if (match.score > bestScore) {
        bestScore = match.score;
        bestId = item.videoId;
        bestDur = Math.round(dur);
      }
    }

    if (!bestId) {
      diagnostics?.push({ source: 'invidious', outcome: 'no_match', host: hostName });
      continue;
    }
    const vidRes = await fetchJsonWithStatus<InvidiousVideoResponseRaw>(
      `${host}/api/v1/videos/${encodeURIComponent(bestId)}?fields=lengthSeconds,adaptiveFormats`,
      2000,
    );
    if (vidRes.outcome !== 'ok') {
      if (isRetryableMirrorFailure(vidRes.outcome, vidRes.status)) {
        recordUpstreamHostFailure(host, vidRes.status, vidRes.error);
      }
      diagnostics?.push({
        source: 'invidious',
        outcome: vidRes.outcome,
        host: hostName,
        ...(vidRes.status !== null ? { status: vidRes.status } : {}),
        ...(vidRes.error ? { error: `videos:${vidRes.error}` } : {}),
      });
      continue;
    }
    recordUpstreamHostSuccess(host);
    const vid = vidRes.data;
    const formats = sortBitrateByQuality(
      (vid?.adaptiveFormats || []).filter((f) =>
        Boolean(f.url && f.url.startsWith('https://') && /^audio\//i.test(f.type || '')),
      ),
      (f) => Number(f.bitrate || 0),
      quality,
    );
    const preferred = formats.find((f) => /audio\/mp4/i.test(f.type || '')) || formats[0];
    if (preferred?.url) {
      const ok = await verifyFullAudioStreamUrl(preferred.url);
      if (ok) {
        const kbps = preferred.bitrate ? Math.round(Number(preferred.bitrate) / 1000) : null;
        diagnostics?.push({ source: 'invidious', outcome: 'hit', host: hostName });
        return {
          url: preferred.url,
          sourceId: 'invidious',
          sourceLabel: kbps ? `Invidious ${kbps}K M4A` : 'Invidious Direct M4A',
          durationSec:
            vid?.lengthSeconds && vid.lengthSeconds >= 65 ? Math.round(vid.lengthSeconds) : bestDur,
        };
      }
      diagnostics?.push({ source: 'invidious', outcome: 'unverified', host: hostName });
    } else {
      diagnostics?.push({ source: 'invidious', outcome: 'no_match', host: hostName });
    }
  }
  return null;
}

interface JamendoTrackRaw {
  id?: string;
  name?: string;
  artist_name?: string;
  duration?: number;
  audio?: string;
}

async function resolveJamendoFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!query) return null;
  const hostUrl = 'https://api.jamendo.com';
  if (isUpstreamHostCoolingDown(hostUrl)) {
    diagnostics?.push({ source: 'jamendo', outcome: 'circuit_open', host: 'api.jamendo.com' });
    return null;
  }
  const artistParam = primaryArtist ? `&artist_name=${encodeURIComponent(primaryArtist)}` : '';
  const clientId = (process.env.JAMENDO_CLIENT_ID || '').trim();
  if (!clientId) {
    diagnostics?.push({
      source: 'jamendo',
      outcome: 'circuit_open',
      host: 'api.jamendo.com',
      error: 'jamendo_key_not_configured',
    });
    return null;
  }
  const searchRes = await fetchJsonWithStatus<{
    headers?: { status?: string; code?: number; error_message?: string };
    results?: JamendoTrackRaw[];
  }>(
    `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}&format=json&limit=8&namesearch=${encodeURIComponent(cleanTitle)}${artistParam}&audioformat=mp32`,
    2500,
    { noStore: true },
  );
  if (searchRes.outcome !== 'ok') {
    recordUpstreamHostFailure(hostUrl, searchRes.status, searchRes.error);
    diagnostics?.push({
      source: 'jamendo',
      outcome: searchRes.outcome,
      host: searchRes.host,
      ...(searchRes.status !== null ? { status: searchRes.status } : {}),
      ...(searchRes.error ? { error: searchRes.error } : {}),
    });
    return null;
  }
  const apiStatus = searchRes.data?.headers?.status;
  const apiCode = Number(searchRes.data?.headers?.code || 0);
  if (apiStatus === 'failed' || apiCode === 5 || apiCode === 11) {
    const errCode = apiCode === 11 ? 'api_suspended' : apiCode === 5 ? 'invalid_client_id' : 'api_failed';
    // Cool down suspended/invalid API key so we stop wasting latency on every track load
    upstreamHostCooldowns.set(getHostFromUrl(hostUrl), {
      until: Date.now() + 1000 * 60 * 60,
      reason: errCode,
    });
    diagnostics?.push({
      source: 'jamendo',
      outcome: 'http_error',
      host: searchRes.host,
      error: errCode,
    });
    return null;
  }
  const items = Array.isArray(searchRes.data?.results) ? searchRes.data.results : [];
  for (const item of items) {
    if (!item.audio || !item.audio.startsWith('https://') || !item.name) continue;
    const dur = Number(item.duration || 0);
    if (!isFullLengthDuration(dur, expectedDurationSec)) continue;
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
      { title: item.name, channelOrArtist: item.artist_name || '', durationSec: dur, isLive: false },
    );
    if (!match.accepted || match.score < 58) continue;
    const ok = await verifyFullAudioStreamUrl(item.audio);
    if (ok) {
      diagnostics?.push({ source: 'jamendo', outcome: 'hit', host: searchRes.host });
      return {
        url: item.audio,
        sourceId: 'jamendo',
        sourceLabel: 'Jamendo Open Full',
        durationSec: Math.round(dur),
      };
    }
  }
  diagnostics?.push({ source: 'jamendo', outcome: 'no_match', host: searchRes.host });
  return null;
}

const ARCHIVE_ORG_HARD_NOISE_RE =
  /\b(?:voa|voice of america|bbc|npr|radio|podcast|broadcast|interview|audiobook|lecture|sermon|news|episode|ep\.?\s*\d+|mixtape|megamix|dj\s*mix|non[- ]?stop|\d+\s*hours?|loop|bass\s*boosted|mashup|yt\s*save|ytsave)\b/i;

const ARCHIVE_ORG_VARIANT_NOISE_RE =
  /\b(?:slowed|reverb|nightcore|sped\s*up|karaoke|instrumental|cover|remix|bootleg|trap\s+remix|edit)\b/i;

export function isArchiveOrgNoiseText(text: string, targetText = ''): boolean {
  const hay = (text || '').toLowerCase();
  const target = (targetText || '').toLowerCase();
  if (!hay) return false;
  if (ARCHIVE_ORG_HARD_NOISE_RE.test(hay) && !ARCHIVE_ORG_HARD_NOISE_RE.test(target)) {
    return true;
  }
  const variantMatch = hay.match(ARCHIVE_ORG_VARIANT_NOISE_RE);
  if (variantMatch && !target.includes(variantMatch[0].toLowerCase())) {
    return true;
  }
  return false;
}

export function parseArchiveOrgDurationSec(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

export interface ArchiveOrgMetaFile {
  name?: string;
  source?: string;
  size?: string | number;
  length?: string | number;
  title?: string;
  artist?: string;
  creator?: string;
}

export interface ArchiveOrgDocRaw {
  identifier?: string;
  title?: string;
  creator?: string | string[];
}

export function selectArchiveOrgAudioFile(
  files: ArchiveOrgMetaFile[],
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
): { name: string; durationSec: number; isM4a: boolean; score: number } | null {
  const targetText = `${cleanTitle} ${primaryArtist}`;
  let best: { name: string; durationSec: number; isM4a: boolean; score: number } | null = null;

  for (const file of files) {
    const name = (file.name || '').trim();
    if (!name || !/\.(mp3|m4a)$/i.test(name)) continue;
    const sizeBytes = Number(file.size ?? 0);
    if (!Number.isFinite(sizeBytes) || sizeBytes < 650_000) continue;

    const durSec = parseArchiveOrgDurationSec(file.length);
    if (durSec === null || !isFullLengthDuration(durSec, expectedDurationSec)) continue;
    if (
      typeof expectedDurationSec === 'number' &&
      expectedDurationSec >= 65 &&
      Math.abs(durSec - expectedDurationSec) > 18
    ) {
      continue;
    }

    const fileLabel = `${name} ${file.title || ''} ${file.artist || file.creator || ''}`;
    if (isArchiveOrgNoiseText(fileLabel, targetText)) continue;

    const isOriginal = (file.source || '').toLowerCase() === 'original';
    const isM4a = /\.m4a$/i.test(name);
    const durDiff =
      typeof expectedDurationSec === 'number' && expectedDurationSec >= 65
        ? Math.abs(durSec - expectedDurationSec)
        : 10;
    const score = (isOriginal ? 20 : 0) + (isM4a ? 2 : 5) - durDiff * 0.5;
    if (!best || score > best.score) {
      best = { name, durationSec: Math.round(durSec), isM4a, score };
    }
  }
  return best;
}

async function resolveArchiveOrgFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  broad = false,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<VerifiedDirectCandidate | null> {
  const queryText = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!queryText) return null;
  const hostUrl = 'https://archive.org';
  if (isUpstreamHostCoolingDown(hostUrl)) {
    diagnostics?.push({ source: 'archive_org', outcome: 'circuit_open', host: 'archive.org' });
    return null;
  }

  const luceneQuery = `(${queryText.replace(/["()]/g, ' ')}) AND mediatype:audio`;
  const searchUrl =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(luceneQuery)}` +
    '&fl[]=identifier,title,creator&rows=8&output=json';
  const searchRes = await fetchJsonWithStatus<{
    response?: { docs?: ArchiveOrgDocRaw[] };
  }>(searchUrl, 2800);
  if (searchRes.outcome !== 'ok') {
    if (isRetryableMirrorFailure(searchRes.outcome, searchRes.status)) {
      recordUpstreamHostFailure(hostUrl, searchRes.status, searchRes.error);
    }
    diagnostics?.push({
      source: 'archive_org',
      outcome: searchRes.outcome,
      host: 'archive.org',
      ...(searchRes.status !== null ? { status: searchRes.status } : {}),
      ...(searchRes.error ? { error: searchRes.error } : {}),
    });
    return null;
  }
  recordUpstreamHostSuccess(hostUrl);

  const docs = Array.isArray(searchRes.data?.response?.docs) ? searchRes.data.response.docs : [];
  if (docs.length === 0) {
    diagnostics?.push({ source: 'archive_org', outcome: 'no_match', host: 'archive.org' });
    return null;
  }

  const targetText = `${cleanTitle} ${primaryArtist}`;
  const minDocScore = broad ? 52 : 58;
  const candidateDocs: Array<{ identifier: string; docScore: number; title: string; creator: string }> = [];

  for (const doc of docs) {
    const identifier = (doc.identifier || '').trim();
    const docTitle = cleanSpaces(doc.title || identifier.replace(/[-_]+/g, ' '));
    const creator = cleanSpaces(
      Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator || '',
    );
    if (!identifier || !docTitle) continue;
    if (isArchiveOrgNoiseText(`${identifier} ${docTitle} ${creator}`, targetText)) continue;

    const split = splitMatchedArtistFromTitle(docTitle, creator, primaryArtist);
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
      {
        title: split.titleForScore,
        channelOrArtist: split.artistForScore,
        durationSec: expectedDurationSec ?? null,
        isLive: false,
      },
    );
    if (!match.accepted || match.score < minDocScore) continue;
    candidateDocs.push({ identifier, docScore: match.score, title: docTitle, creator });
  }

  candidateDocs.sort((a, b) => b.docScore - a.docScore);
  const topDocs = candidateDocs.slice(0, 4);
  if (topDocs.length === 0) {
    diagnostics?.push({ source: 'archive_org', outcome: 'no_match', host: 'archive.org' });
    return null;
  }

  const metaResults = await Promise.all(
    topDocs.map(async (doc) => {
      const meta = await fetchJsonWithStatus<{ files?: ArchiveOrgMetaFile[] }>(
        `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`,
        2200,
      );
      if (meta.outcome !== 'ok' || !Array.isArray(meta.data?.files)) return null;
      const picked = selectArchiveOrgAudioFile(
        meta.data.files,
        cleanTitle,
        primaryArtist,
        expectedDurationSec,
      );
      if (!picked) return null;
      const encodedPath = picked.name
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      return {
        url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodedPath}`,
        durationSec: picked.durationSec,
        isM4a: picked.isM4a,
        totalScore: doc.docScore + picked.score,
      };
    }),
  );

  const valid = metaResults
    .filter(
      (entry): entry is { url: string; durationSec: number; isM4a: boolean; totalScore: number } =>
        Boolean(entry),
    )
    .sort((a, b) => b.totalScore - a.totalScore);

  let unprobedFallback: VerifiedDirectCandidate | null = null;
  for (const cand of valid.slice(0, 2)) {
    const label = cand.isM4a ? 'Archive.org Open M4A' : 'Archive.org Open MP3';
    const codec = cand.isM4a ? 'AAC' : 'MP3';
    const mime = cand.isM4a ? 'audio/mp4' : 'audio/mpeg';
    const probe = await probeFullAudioStreamUrl(cand.url);
    if (probe === 'verified') {
      diagnostics?.push({ source: 'archive_org', outcome: 'hit', host: 'archive.org' });
      return {
        url: cand.url,
        sourceId: 'archive_org',
        sourceLabel: label,
        durationSec: cand.durationSec,
        codec,
        mime,
      };
    }
    if (probe === 'unprobed' && !unprobedFallback) {
      unprobedFallback = {
        url: cand.url,
        sourceId: 'archive_org',
        sourceLabel: label,
        durationSec: cand.durationSec,
        codec,
        mime,
      };
    }
  }
  if (unprobedFallback) {
    diagnostics?.push({ source: 'archive_org', outcome: 'hit', host: 'archive.org' });
    return unprobedFallback;
  }
  diagnostics?.push({ source: 'archive_org', outcome: 'no_match', host: 'archive.org' });
  return null;
}

const SOUNDCLOUD_CLIENT_ID_TTL_MS = 1000 * 60 * 60 * 6;
let cachedSoundCloudClientId: { clientId: string; expiresAt: number } | null = null;
let inFlightSoundCloudClientId: Promise<string | null> | null = null;

export interface SoundCloudTranscodingRaw {
  url?: string;
  snipped?: boolean;
  format?: {
    protocol?: string;
    mime_type?: string;
  };
}

export interface SoundCloudTrackRaw {
  id?: number | string;
  title?: string;
  duration?: number;
  full_duration?: number;
  policy?: string;
  user?: { username?: string; verified?: boolean };
  media?: { transcodings?: SoundCloudTranscodingRaw[] };
}

export function pickValidSoundCloudTranscoding(
  track: SoundCloudTrackRaw,
): { url: string; protocol: 'progressive' | 'hls'; mime: string } | null {
  const policy = (track.policy || '').trim().toUpperCase();
  if (policy === 'SNIP' || policy === 'BLOCK') return null;

  const durMs = Number(track.duration ?? 0);
  const fullDurMs = Number(track.full_duration ?? durMs);
  if (!Number.isFinite(durMs) || durMs < 65_000) return null;
  if (!Number.isFinite(fullDurMs) || fullDurMs < 65_000) return null;

  const transcodings = Array.isArray(track.media?.transcodings) ? track.media.transcodings : [];
  let progressivePick: { url: string; protocol: 'progressive'; mime: string } | null = null;
  let hlsMp4Pick: { url: string; protocol: 'hls'; mime: string } | null = null;
  let hlsMp3Pick: { url: string; protocol: 'hls'; mime: string } | null = null;

  for (const tr of transcodings) {
    if (!tr || tr.snipped === true) continue;
    const rawUrl = (tr.url || '').trim();
    if (!rawUrl.startsWith('https://')) continue;
    if (isKnownPreviewClipUrl(rawUrl) || rawUrl.toLowerCase().includes('cf-preview-media.sndcdn.com')) {
      continue;
    }

    const proto = (tr.format?.protocol || '').trim().toLowerCase();
    // Strict allowlist: reject cbc-encrypted-hls, ctr-encrypted-hls, and any DRM/unknown protocol.
    if (proto !== 'progressive' && proto !== 'hls') continue;

    const mime = (tr.format?.mime_type || '').trim().toLowerCase();
    if (proto === 'progressive') {
      if (mime.includes('audio/mpeg') || mime.includes('audio/mp4')) {
        progressivePick = { url: rawUrl, protocol: 'progressive', mime: mime || 'audio/mpeg' };
      }
    } else if (proto === 'hls') {
      if (mime.includes('audio/mp4')) {
        hlsMp4Pick = { url: rawUrl, protocol: 'hls', mime: 'audio/mp4' };
      } else if (mime.includes('audio/mpeg')) {
        hlsMp3Pick = { url: rawUrl, protocol: 'hls', mime: 'audio/mpeg' };
      }
    }
  }

  return progressivePick || hlsMp4Pick || hlsMp3Pick || null;
}

async function fetchSoundCloudClientId(forceRefresh = false): Promise<string | null> {
  if (
    !forceRefresh &&
    cachedSoundCloudClientId &&
    cachedSoundCloudClientId.expiresAt > Date.now()
  ) {
    return cachedSoundCloudClientId.clientId;
  }
  if (!forceRefresh && inFlightSoundCloudClientId) return inFlightSoundCloudClientId;

  const task = (async (): Promise<string | null> => {
    const html = await fetchTextWithTimeout('https://soundcloud.com/discover', 2600, true);
    if (!html) return null;
    const scriptMatches = html.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"'\s]+\.js/g) || [];
    const candidates = Array.from(new Set(scriptMatches)).slice(-5).reverse();
    for (const scriptUrl of candidates) {
      const js = await fetchTextWithTimeout(scriptUrl, 2200, true);
      if (!js) continue;
      const cidMatch = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']/);
      if (cidMatch?.[1]) {
        cachedSoundCloudClientId = {
          clientId: cidMatch[1],
          expiresAt: Date.now() + SOUNDCLOUD_CLIENT_ID_TTL_MS,
        };
        return cidMatch[1];
      }
    }
    return null;
  })().finally(() => {
    if (inFlightSoundCloudClientId === task) inFlightSoundCloudClientId = null;
  });
  inFlightSoundCloudClientId = task;
  return task;
}

async function resolveSoundCloudFullAudio(
  cleanTitle: string,
  primaryArtist: string,
  expectedDurationSec?: number,
  broad = false,
  diagnostics?: FullAudioUpstreamStatus[],
): Promise<VerifiedDirectCandidate | null> {
  const query = cleanSpaces(`${cleanTitle} ${primaryArtist}`);
  if (!query) return null;
  const hostUrl = 'https://api-v2.soundcloud.com';
  if (isUpstreamHostCoolingDown(hostUrl)) {
    diagnostics?.push({
      source: 'soundcloud',
      outcome: 'circuit_open',
      host: 'api-v2.soundcloud.com',
    });
    return null;
  }

  let clientId = await fetchSoundCloudClientId(false);
  if (!clientId) {
    diagnostics?.push({
      source: 'soundcloud',
      outcome: 'network_error',
      host: 'api-v2.soundcloud.com',
      error: 'client_id_unavailable',
    });
    return null;
  }

  const runSearch = (cid: string) =>
    fetchJsonWithStatus<{ collection?: SoundCloudTrackRaw[] }>(
      `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(cid)}&limit=10`,
      2600,
      { noStore: true },
    );

  let searchRes = await runSearch(clientId);
  if (searchRes.outcome === 'http_error' && (searchRes.status === 401 || searchRes.status === 403)) {
    cachedSoundCloudClientId = null;
    clientId = await fetchSoundCloudClientId(true);
    if (!clientId) {
      recordUpstreamHostFailure(hostUrl, searchRes.status, 'client_id_refresh_failed');
      diagnostics?.push({
        source: 'soundcloud',
        outcome: 'http_error',
        host: 'api-v2.soundcloud.com',
        ...(searchRes.status !== null ? { status: searchRes.status } : {}),
        error: 'client_id_refresh_failed',
      });
      return null;
    }
    searchRes = await runSearch(clientId);
  }

  if (searchRes.outcome !== 'ok') {
    if (isRetryableMirrorFailure(searchRes.outcome, searchRes.status)) {
      recordUpstreamHostFailure(hostUrl, searchRes.status, searchRes.error);
    }
    diagnostics?.push({
      source: 'soundcloud',
      outcome: searchRes.outcome,
      host: 'api-v2.soundcloud.com',
      ...(searchRes.status !== null ? { status: searchRes.status } : {}),
      ...(searchRes.error ? { error: searchRes.error } : {}),
    });
    return null;
  }
  recordUpstreamHostSuccess(hostUrl);

  const items = Array.isArray(searchRes.data?.collection) ? searchRes.data.collection : [];
  if (items.length === 0) {
    diagnostics?.push({ source: 'soundcloud', outcome: 'no_match', host: 'api-v2.soundcloud.com' });
    return null;
  }

  const minScore = broad ? 62 : 68;
  const ranked: Array<{
    score: number;
    durationSec: number;
    transcoding: { url: string; protocol: 'progressive' | 'hls'; mime: string };
  }> = [];

  for (const item of items) {
    if (!item.title) continue;
    const validTr = pickValidSoundCloudTranscoding(item);
    if (!validTr) continue;
    const durSec = Math.round(Number(item.duration || 0) / 1000);
    if (!isFullLengthDuration(durSec, expectedDurationSec)) continue;

    const split = splitMatchedArtistFromTitle(item.title, item.user?.username || '', primaryArtist);
    const match = scoreTrackMatch(
      { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
      {
        title: split.titleForScore,
        channelOrArtist: split.artistForScore,
        durationSec: durSec,
        isLive: false,
      },
    );
    if (!match.accepted || match.score < minScore) continue;
    ranked.push({
      score: match.score + (validTr.protocol === 'progressive' ? 8 : 0) + (item.user?.verified ? 6 : 0),
      durationSec: durSec,
      transcoding: validTr,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  for (const cand of ranked.slice(0, 2)) {
    const sep = cand.transcoding.url.includes('?') ? '&' : '?';
    const mediaRes = await fetchJsonWithStatus<{ url?: string }>(
      `${cand.transcoding.url}${sep}client_id=${encodeURIComponent(clientId)}`,
      2000,
      { noStore: true },
    );
    if (mediaRes.outcome !== 'ok' || !mediaRes.data?.url) continue;
    const resolvedUrl = mediaRes.data.url.trim();
    if (!resolvedUrl.startsWith('https://')) continue;
    if (
      isKnownPreviewClipUrl(resolvedUrl) ||
      resolvedUrl.toLowerCase().includes('cf-preview-media.sndcdn.com')
    ) {
      continue;
    }

    if (cand.transcoding.protocol === 'progressive') {
      const probe = await probeFullAudioStreamUrl(resolvedUrl);
      if (probe === 'rejected') continue;
      diagnostics?.push({ source: 'soundcloud', outcome: 'hit', host: 'api-v2.soundcloud.com' });
      return {
        url: resolvedUrl,
        sourceId: 'soundcloud',
        sourceLabel: 'SoundCloud MP3',
        durationSec: cand.durationSec,
        isHls: false,
        codec: cand.transcoding.mime.includes('mp4') ? 'AAC' : 'MP3',
        mime: cand.transcoding.mime,
      };
    }

    const isM3u8 = /\.m3u8(\?|$)/i.test(resolvedUrl);
    if (!isM3u8) continue;
    diagnostics?.push({ source: 'soundcloud', outcome: 'hit', host: 'api-v2.soundcloud.com' });
    return {
      url: resolvedUrl,
      sourceId: 'soundcloud',
      sourceLabel: 'SoundCloud HLS',
      durationSec: cand.durationSec,
      isHls: true,
      codec: cand.transcoding.mime.includes('mp4') ? 'AAC' : 'MP3',
      mime: cand.transcoding.mime,
    };
  }

  diagnostics?.push({ source: 'soundcloud', outcome: 'no_match', host: 'api-v2.soundcloud.com' });
  return null;
}

export async function resolveFullAudioCandidates(
  title: string,
  artist: string,
  expectedDurationSec?: number,
  options?: {
    sourceOrder?: AudioSourceId[];
    addonUrls?: string[];
    broad?: boolean;
    preferredSource?: AudioSourceId;
    strictSource?: boolean;
    bypassCache?: boolean;
    probeAllSources?: boolean;
    quality?: string;
  },
): Promise<FullAudioResolution> {
  const cleanTitle = cleanSpaces(stripTrackTitleMetadataNoise(title)) || cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const broad = Boolean(options?.broad);
  const preferredSource = options?.preferredSource;
  const strictSource = Boolean(options?.strictSource && preferredSource);
  const probeAllSources = Boolean(options?.probeAllSources);
  const quality = (options?.quality || 'original').toLowerCase();

  const baseOrder: AudioSourceId[] =
    options?.sourceOrder && options.sourceOrder.length > 0
      ? options.sourceOrder
      : [
          'jiosaavn',
          'saavn_mirror',
          'audius',
          'archive_org',
          'soundcloud',
          'invidious',
          'piped',
          'jamendo',
          'youtube_music',
        ];

  const sourceOrder: AudioSourceId[] = strictSource && preferredSource
    ? [preferredSource]
    : preferredSource
      ? [preferredSource, ...baseOrder.filter((id) => id !== preferredSource)]
      : baseOrder;

  const addonUrls = strictSource ? [] : (options?.addonUrls || []).slice(0, 4);
  const customInvidiousMirrors = addonUrls.filter((u) => {
    const h = getHostFromUrl(u);
    return h.includes('invidious') || h.includes('yewtu');
  });
  const customPipedMirrors = addonUrls.filter((u) => getHostFromUrl(u).includes('piped'));
  const orderKey = `${sourceOrder.join(',')}::${addonUrls.join(',')}::${broad ? 'broad' : 'strict'}::${preferredSource || 'auto'}::${strictSource ? 'only' : 'mix'}::${probeAllSources ? 'probe' : 'play'}::${quality}`;
  const cacheKey = `${primaryArtist.toLowerCase()}::${cleanTitle.toLowerCase()}::${expectedDurationSec || 0}::${orderKey}`;
  if (!options?.bypassCache) {
    const cached = fullAudioCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        directAudioUrl: cached.directAudioUrl,
        directAudioCandidates: cached.directAudioCandidates,
        sourceId: cached.sourceId,
        sourceLabel: cached.sourceLabel,
        videoIds: cached.videoIds,
        durationSec: cached.durationSec,
      };
    }
  }

  // Fast-first parallel resolution: launch all enabled sources simultaneously,
  // resolve immediately when the top direct source (or any hit in data_saver mode) lands,
  // or wait for all enabled sources when probeAllSources is requested.
  const wantJio = sourceOrder.includes('jiosaavn');
  const wantSaavnMirror = sourceOrder.includes('saavn_mirror');
  const runJio = wantJio;
  const runSaavnMirror = wantSaavnMirror;
  const wantAudius = sourceOrder.includes('audius');
  const wantArchiveOrg = sourceOrder.includes('archive_org');
  const wantSoundCloud = sourceOrder.includes('soundcloud');
  const wantInvidious = sourceOrder.includes('invidious');
  const wantPiped = sourceOrder.includes('piped');
  const wantJamendo = sourceOrder.includes('jamendo');
  const wantYouTube = strictSource
    ? preferredSource === 'youtube_music'
    : sourceOrder.includes('youtube_music') || preferredSource === 'youtube_music';
  const youtubeForcedFirst = preferredSource === 'youtube_music';
  const topPriorityDirectSource = sourceOrder.find((id) => id !== 'youtube_music') ?? null;

  const ytQueryA = broad
    ? `${primaryArtist} ${cleanTitle} song`
    : `${primaryArtist} ${cleanTitle} official audio`;
  const ytQueryB = broad
    ? `${cleanTitle} ${primaryArtist} full`
    : `${primaryArtist} ${cleanTitle} lyrics full song`;

  const directBySource = new Map<AudioSourceId, VerifiedDirectCandidate>();
  const addonResults: VerifiedDirectCandidate[] = [];
  const upstreams: FullAudioUpstreamStatus[] = [];
  let audioHtml: string | null = null;
  let lyricsHtml: string | null = null;

  await new Promise<void>((resolveRace) => {
    let settled = false;
    let remaining = 0;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (graceTimer) clearTimeout(graceTimer);
      clearTimeout(hardCapTimer);
      resolveRace();
    };

    const hardCapTimer = setTimeout(finish, probeAllSources ? 6200 : 4800);

    const onDirectHit = (sourceId: AudioSourceId | null) => {
      if (settled || youtubeForcedFirst || probeAllSources) return;
      if (preferredSource) {
        if (sourceId && sourceId === preferredSource) {
          finish();
        }
        return;
      }
      if (quality === 'data_saver' || (sourceId && sourceId === topPriorityDirectSource)) {
        finish();
        return;
      }
      if (!graceTimer) {
        graceTimer = setTimeout(finish, 950);
      }
    };

    const trackTask = <T,>(
      sourceName: string,
      promise: Promise<T>,
      onValue: (val: T) => void,
    ) => {
      remaining += 1;
      promise
        .then((val) => {
          onValue(val);
        })
        .catch((err) => {
          upstreams.push({
            source: sourceName,
            outcome: 'network_error',
            error: err instanceof Error ? err.name : 'task_error',
          });
        })
        .finally(() => {
          remaining -= 1;
          if (remaining <= 0) finish();
        });
    };

    if (runJio) {
      trackTask(
        'jiosaavn',
        resolveDirectFullAudioStream(
          cleanTitle,
          primaryArtist,
          expectedDurationSec,
          broad,
          quality,
          upstreams,
        ),
        (jioRes) => {
          if (jioRes?.directAudioUrl) {
            const tag = jioRes.bitrateTag || 'HD';
            directBySource.set('jiosaavn', {
              url: jioRes.directAudioUrl,
              sourceId: 'jiosaavn',
              sourceLabel: tag === '96K' ? 'JioSaavn 96K Saver' : `JioSaavn HD ${tag}`,
              durationSec: jioRes.durationSec,
              codec: 'AAC',
              mime: 'audio/mp4',
            });
            onDirectHit('jiosaavn');
          }
        },
      );
    }
    if (runSaavnMirror) {
      trackTask(
        'saavn_mirror',
        resolveSaavnMirrorFullAudio(
          cleanTitle,
          primaryArtist,
          expectedDurationSec,
          broad,
          quality,
          upstreams,
        ),
        (hit) => {
          if (hit) {
            directBySource.set('saavn_mirror', hit);
            onDirectHit('saavn_mirror');
          }
        },
      );
    }
    if (wantAudius) {
      trackTask(
        'audius',
        resolveAudiusFullAudio(cleanTitle, primaryArtist, expectedDurationSec, broad, upstreams),
        (hit) => {
          if (hit) {
            directBySource.set('audius', hit);
            onDirectHit('audius');
          }
        },
      );
    }
    if (wantArchiveOrg) {
      trackTask(
        'archive_org',
        resolveArchiveOrgFullAudio(cleanTitle, primaryArtist, expectedDurationSec, broad, upstreams),
        (hit) => {
          if (hit) {
            directBySource.set('archive_org', hit);
            onDirectHit('archive_org');
          }
        },
      );
    }
    if (wantSoundCloud) {
      trackTask(
        'soundcloud',
        resolveSoundCloudFullAudio(cleanTitle, primaryArtist, expectedDurationSec, broad, upstreams),
        (hit) => {
          if (hit) {
            directBySource.set('soundcloud', hit);
            onDirectHit('soundcloud');
          }
        },
      );
    }
    if (wantInvidious) {
      trackTask(
        'invidious',
        resolveInvidiousFullAudio(
          cleanTitle,
          primaryArtist,
          expectedDurationSec,
          quality,
          upstreams,
          customInvidiousMirrors,
        ),
        (hit) => {
          if (hit) {
            directBySource.set('invidious', hit);
            onDirectHit('invidious');
          }
        },
      );
    }
    if (wantPiped) {
      trackTask(
        'piped',
        resolvePipedFullAudio(
          cleanTitle,
          primaryArtist,
          expectedDurationSec,
          quality,
          upstreams,
          customPipedMirrors,
        ),
        (hit) => {
          if (hit) {
            directBySource.set('piped', hit);
            onDirectHit('piped');
          }
        },
      );
    }
    if (wantJamendo) {
      trackTask(
        'jamendo',
        resolveJamendoFullAudio(cleanTitle, primaryArtist, expectedDurationSec, upstreams),
        (hit) => {
          if (hit) {
            directBySource.set('jamendo', hit);
            onDirectHit('jamendo');
          }
        },
      );
    }
    for (const u of addonUrls) {
      trackTask(
        'addon',
        resolveCustomAddonFullAudio(u, cleanTitle, primaryArtist, expectedDurationSec),
        (hit) => {
          if (hit) {
            addonResults.push(hit);
            upstreams.push({ source: 'addon', outcome: 'hit', host: getHostFromUrl(u) });
            onDirectHit(null);
          } else {
            upstreams.push({ source: 'addon', outcome: 'no_match', host: getHostFromUrl(u) });
          }
        },
      );
    }

    if (wantYouTube) {
      trackTask(
        'youtube_search_a',
        fetchTextWithTimeout(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQueryA)}&hl=en&gl=US`,
          2600,
        ),
        (html) => {
          audioHtml = html;
          if (youtubeForcedFirst && html) finish();
        },
      );
      trackTask(
        'youtube_search_b',
        fetchTextWithTimeout(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQueryB)}&hl=en&gl=US`,
          2500,
        ),
        (html) => {
          lyricsHtml = html;
        },
      );
    }

    if (remaining === 0) finish();
  });

  const orderedDirectCandidates: VerifiedDirectCandidate[] = [];
  if (!youtubeForcedFirst) {
    for (const id of sourceOrder) {
      const hit = directBySource.get(id);
      if (hit) orderedDirectCandidates.push(hit);
    }
    for (const addonHit of addonResults) {
      orderedDirectCandidates.push(addonHit);
    }
  }

  // Strictly deduplicate by videoId & filter YouTube Music candidates so ONLY verified full-length songs (>=65s) pass
  const seenYtIds = new Set<string>();
  const rawCandidates = [
    ...extractStructuredYouTubeVideos(audioHtml || '', 14),
    ...extractStructuredYouTubeVideos(lyricsHtml || '', 12),
  ].filter((c) => {
    if (seenYtIds.has(c.videoId)) return false;
    seenYtIds.add(c.videoId);
    return c.durationSec !== null && isFullLengthDuration(c.durationSec, expectedDurationSec);
  });

  const verifiedYt = selectVerifiedYouTubeCandidates(
    { title: cleanTitle, artist: primaryArtist, durationSec: expectedDurationSec },
    rawCandidates,
    6,
  );

  const videoIds = Array.from(new Set(verifiedYt.map((v) => v.videoId)));
  const topDirect = orderedDirectCandidates[0] || null;
  const matchedDur =
    topDirect?.durationSec ??
    verifiedYt.find((v) => isFullLengthDuration(v.durationSec, expectedDurationSec))?.durationSec ??
    null;

  const upstreamsSnapshot = [...upstreams];
  const directUpstreams = upstreamsSnapshot.filter(
    (u) => u.outcome !== 'deduped_same_host' && !u.source.startsWith('youtube_'),
  );
  const diagnostics: FullAudioDiagnostics = {
    directAttempted: directUpstreams.filter((u) => u.outcome !== 'circuit_open').length,
    directFailed: directUpstreams.filter(
      (u) =>
        u.outcome === 'http_error' ||
        u.outcome === 'timeout' ||
        u.outcome === 'network_error',
    ).length,
    directEmpty: directUpstreams.filter(
      (u) => u.outcome === 'no_match' || u.outcome === 'unverified',
    ).length,
    directCircuitOpen: directUpstreams.filter((u) => u.outcome === 'circuit_open').length,
    upstreams: upstreamsSnapshot,
  };

  const result: FullAudioResolution = {
    directAudioUrl: topDirect?.url || null,
    directAudioCandidates: orderedDirectCandidates,
    sourceId: topDirect?.sourceId || (videoIds.length > 0 ? 'youtube_music' : null),
    sourceLabel: topDirect?.sourceLabel || (videoIds.length > 0 ? 'YouTube Music Full' : null),
    videoIds,
    durationSec: matchedDur,
    diagnostics,
  };

  if (orderedDirectCandidates.length > 0 || videoIds.length > 0) {
    // Use short 2-minute TTL when no direct HTTPS candidate landed so transient upstream outages recover quickly.
    const ttlMs =
      orderedDirectCandidates.length > 0 ? 1000 * 60 * 45 : 1000 * 60 * 2;
    fullAudioCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, ...result });
  }
  return result;
}

export async function fetchDeezerGlobalCharts(limit = 16): Promise<Track[]> {
  const data = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
    `https://api.deezer.com/chart/0/tracks?limit=${Math.min(30, limit)}`,
  );
  if (!data?.data) return [];
  return data.data
    .map((item) => normalizeDeezerTrack(item, 'Global Chart'))
    .filter((t): t is Track => Boolean(t));
}

export async function searchItunesBackend(
  query: string,
  limit = 16,
  genreOverride?: string,
  attribute?: 'songTerm' | 'artistTerm' | 'albumTerm',
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const attrParam = attribute ? `&attribute=${attribute}` : '';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song${attrParam}&limit=${Math.min(30, limit)}`;
  const data = await fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(url, 2500);
  if (!data?.results) return [];
  return data.results
    .map((item) => normalizeItunesTrack(item, genreOverride))
    .filter((t): t is Track => Boolean(t));
}

export async function searchDeezerBackend(
  query: string,
  limit = 16,
  genreOverride?: string,
  strictTrackTitle = false,
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const cleanQuoted = q.replace(/"/g, '').trim();
  const dzQuery = strictTrackTitle ? `track:"${cleanQuoted}"` : q;
  const endpoint = strictTrackTitle ? 'search/track' : 'search';
  const url = `https://api.deezer.com/${endpoint}?q=${encodeURIComponent(dzQuery)}&order=RANKING&limit=${Math.min(30, limit)}`;
  const data = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(url, 2400);
  if (!data?.data) return [];
  return data.data
    .map((item) => normalizeDeezerTrack(item, genreOverride))
    .filter((t): t is Track => Boolean(t));
}

/**
 * Searches Deezer tracks strictly authored/credited to the specified artist name,
 * never returning songs whose title merely contains the artist's name.
 */
export async function searchDeezerByArtist(
  artistName: string,
  limit = 20,
  genreOverride?: string,
): Promise<Track[]> {
  const cleanQuoted = artistName.replace(/"/g, '').trim();
  if (!cleanQuoted) return [];
  const url = `https://api.deezer.com/search/track?q=${encodeURIComponent(`artist:"${cleanQuoted}"`)}&order=RANKING&limit=${Math.min(30, limit)}`;
  const data = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(url, 3200);
  if (!data?.data) return [];
  return data.data
    .map((item) => normalizeDeezerTrack(item, genreOverride))
    .filter(
      (t): t is Track =>
        Boolean(t) &&
        trackMatchesArtist(t!.artist, cleanQuoted) &&
        !isNoiseTributeTrack(t!.title, t!.artist, cleanQuoted),
    );
}

interface JioSaavnSearchSong {
  id?: string;
  name?: string;
  title?: string;
  duration?: number | string;
  year?: number | string;
  language?: string;
  label?: string;
  album?: { name?: string };
  artists?: { primary?: Array<{ name?: string }> };
  primaryArtists?: string;
  image?: Array<{ quality?: string; url?: string; link?: string }>;
  downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
  url?: string;
  explicitContent?: boolean;
}

async function searchJioSaavnSongs(query: string, limit = 12): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const direct = await fetchJioSaavnDirectSearch(q, Math.min(20, limit), 2600).catch(() => null);
  let results: JioSaavnSearchSong[] =
    direct?.ok && Array.isArray(direct.results) ? (direct.results as unknown as JioSaavnSearchSong[]) : [];
  if (results.length === 0) {
    for (const mirrorBase of SAAVN_MIRRORS) {
      if (isUpstreamHostCoolingDown(mirrorBase)) continue;
      const mirror = await fetchJsonWithStatus<{ data?: { results?: JioSaavnSearchSong[] } }>(
        `${mirrorBase}/api/search/songs?query=${encodeURIComponent(q)}&limit=${Math.min(20, limit)}`,
        2400,
      );
      if (mirror.outcome === 'ok' && Array.isArray(mirror.data?.data?.results)) {
        recordUpstreamHostSuccess(mirrorBase);
        if (mirror.data.data.results.length > 0) {
          results = mirror.data.data.results;
          break;
        }
      } else if (isRetryableMirrorFailure(mirror.outcome, mirror.status)) {
        recordUpstreamHostFailure(mirrorBase, mirror.status, mirror.error);
      }
    }
  }
  const tracks: Track[] = [];

  for (const s of results) {
    const rawTitle = cleanSpaces(decodeHtmlEntitiesBasic(s.name || s.title || ''));
    const artistNames =
      s.artists?.primary
        ?.map((a) => cleanSpaces(decodeHtmlEntitiesBasic(a.name || '')))
        .filter(Boolean)
        .join(', ') || cleanSpaces(decodeHtmlEntitiesBasic(s.primaryArtists || ''));
    const dur = Number(s.duration || 0);
    const imgs = s.image || [];
    const cover =
      imgs.find((i) => i.quality === '500x500')?.url ||
      imgs.find((i) => i.quality === '500x500')?.link ||
      imgs[imgs.length - 1]?.url ||
      imgs[imgs.length - 1]?.link ||
      '';
    if (!rawTitle || !artistNames || !hasRealRemoteImage(cover)) continue;

    const dl = s.downloadUrl || [];
    const bestAudio =
      dl.find((d) => d.quality === '320kbps')?.url ||
      dl.find((d) => d.quality === '320kbps')?.link ||
      dl[dl.length - 1]?.url ||
      dl[dl.length - 1]?.link;

    const idSeed = s.id || `${artistNames}-${rawTitle}`;
    tracks.push({
      id: `js-${deterministicHash(idSeed)}`,
      title: rawTitle,
      artist: artistNames,
      album: cleanSpaces(decodeHtmlEntitiesBasic(s.album?.name || rawTitle)),
      year: Number(s.year) || new Date().getFullYear(),
      durationSec: dur > 30 ? dur : 200,
      codec: 'AAC',
      bitDepth: 24,
      sampleRateKhz: 48,
      bitrateKbps: 320,
      fileSizeBytes: Math.round((dur > 30 ? dur : 200) * 40000),
      coverUrl: cover,
      source: 'backend',
      directFullAudioUrl: bestAudio && dur >= 65 ? bestAudio : undefined,
      genre: 'Global Hits',
      bpm: 112 + (deterministicHash(idSeed) % 24),
      explicit: Boolean(s.explicitContent),
      externalUrl: s.url || undefined,
      synthPreset: 'chrome',
      liked: false,
      offlineCached: false,
      addedAt: new Date().toISOString(),
    });
  }
  return tracks;
}

export async function searchRealMusicBackend(query: string, limit = 20): Promise<Track[]> {
  const [itunes, deezer] = await Promise.all([
    searchItunesBackend(query, Math.ceil(limit * 0.7)),
    searchDeezerBackend(query, Math.ceil(limit * 0.5)),
  ]);

  const seen = new Set<string>();
  const combined: Track[] = [];
  for (const t of [...itunes, ...deezer]) {
    const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(t);
    if (combined.length >= limit) break;
  }
  return combined;
}

const CHANNEL_QUERIES: Record<string, { term: string; genre: string }> = {
  electronic: { term: 'Daft Punk Fred again Disclosure', genre: 'Electronic' },
  hiphop: { term: 'Kendrick Lamar Frank Ocean SZA', genre: 'Hip-Hop & R&B' },
  indie: { term: 'Tame Impala Radiohead Arctic Monkeys', genre: 'Indie & Alt' },
  jazz: { term: 'Miles Davis Robert Glasper Kamasi Washington', genre: 'Jazz' },
  ambient: { term: 'Nils Frahm Brian Eno Tycho', genre: 'Ambient' },
};

export async function fetchLiveCatalogFeed(category = 'all'): Promise<{
  defaultPlaylist: Playlist | null;
  defaultPlaylistTracks: Track[];
  trending: Track[];
  featured: Track[];
  tracks: Track[];
}> {
  if (category !== 'all' && category !== 'trending' && CHANNEL_QUERIES[category]) {
    const cfg = CHANNEL_QUERIES[category];
    const list = await searchItunesBackend(cfg.term, 20, cfg.genre);
    return {
      defaultPlaylist: null,
      defaultPlaylistTracks: [],
      trending: list.slice(0, 8),
      featured: list.slice(0, 12),
      tracks: list,
    };
  }

  const [defaultSet, charts] = await Promise.all([
    fetchSpotifyPublicPlaylist(DEFAULT_SPOTIFY_PLAYLIST_ID, {
      isDefaultSet: true,
      enrichTopArtwork: 16,
    }),
    fetchDeezerGlobalCharts(12),
  ]);

  const defaultTracks = defaultSet?.tracks || [];
  const seen = new Set<string>();
  const merged: Track[] = [];
  for (const t of [...defaultTracks, ...charts]) {
    const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(t);
  }

  return {
    defaultPlaylist: defaultSet?.playlist || null,
    defaultPlaylistTracks: defaultTracks,
    trending: charts.length > 0 ? charts : merged.slice(0, 12),
    featured: defaultTracks.length > 0 ? defaultTracks.slice(0, 12) : merged.slice(0, 12),
    tracks: merged,
  };
}

// ============================================================================
// KEYLESS MULTI-SERVICE SCRAPER (Spotify Releases -> YouTube Music -> Deezer -> Apple/iTunes)
// Zero API keys required · Instant Stale-While-Revalidate cache · Full Artists & Albums
// ============================================================================

const SPOTIFY_NEW_RELEASES_PLAYLIST = '37i9dQZF1DX4JAvHpjipBk'; // New Music Friday
const SPOTIFY_TOP_GLOBAL_PLAYLIST = '37i9dQZEVXbMDoHDwVN2tF';   // Top 50 Global

export interface HomeMusicHub {
  latestReleases: Track[];
  trending: Track[];
  topArtists: ArtistProfile[];
  featuredAlbums: LiveAlbumCard[];
  sources: string[];
}

interface HomeHubCacheEntry {
  freshUntil: number;
  staleUntil: number;
  data: HomeMusicHub;
}

let homeHubCache: HomeHubCacheEntry | null = null;
let homeHubInFlight: Promise<HomeMusicHub> | null = null;

interface DeezerChartArtistRaw {
  id: number;
  name?: string;
  picture_xl?: string;
  picture_big?: string;
  picture_medium?: string;
  link?: string;
  nb_fan?: number;
}

interface DeezerChartAlbumRaw {
  id: number;
  title?: string;
  cover_xl?: string;
  cover_big?: string;
  cover_medium?: string;
  link?: string;
  nb_tracks?: number;
  release_date?: string;
  artist?: { name?: string };
}

interface ItunesAlbumRaw {
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  trackCount?: number;
  releaseDate?: string;
  collectionViewUrl?: string;
  primaryGenreName?: string;
}

async function fetchSpotifyPathfinderPlaylistRealTracks(playlistId: string, limit = 14): Promise<Track[]> {
  try {
    const raw = await fetchSpotifyPublicPlaylist(playlistId, { enrichTopArtwork: 0 });
    if (!raw?.tracks?.length) return [];
    const plNameLow = (raw.playlist?.name || '').trim().toLowerCase();
    return raw.tracks
      .filter(
        (t) =>
          hasRealRemoteImage(t.coverUrl) &&
          !isProxyAlbumName(t.album) &&
          (!plNameLow || t.album.trim().toLowerCase() !== plNameLow),
      )
      .slice(0, limit);
  } catch {
    return [];
  }
}

async function scrapeYouTubeMusicTracks(query: string, limit = 10): Promise<Track[]> {
  try {
    const cleanQ = cleanSpaces(query);
    const ytSearchTerm = /official\s+audio/i.test(cleanQ) ? cleanQ : `${cleanQ} official audio`;
    const html = await fetchTextWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(ytSearchTerm)}`,
      3600,
    );
    if (!html) return [];
    const structured = extractStructuredYouTubeVideos(html, Math.max(limit * 2, 16)).filter(
      (v) => !v.isLive && (v.durationSec === null || (v.durationSec >= 60 && v.durationSec <= 720)),
    );
    const tracks: Track[] = [];
    for (const item of structured) {
      if (tracks.length >= limit) break;
      const rawTitle = cleanSpaces(item.title);
      const rawOwner = cleanSpaces(
        item.channel
          .replace(/\s*-\s*Topic$/i, '')
          .replace(/\s*VEVO$/i, '')
          .replace(/\s+(?:Official|Music|Records)$/i, ''),
      );
      let artist = rawOwner || 'YouTube Music';
      let title = rawTitle;
      const dashIdx = rawTitle.indexOf(' - ');
      if (dashIdx > 1 && dashIdx < 50) {
        artist = cleanSpaces(rawTitle.slice(0, dashIdx));
        title = cleanSpaces(rawTitle.slice(dashIdx + 3).replace(/\((?:official|audio|video|lyrics)[^)]*\)/gi, ''));
      }
      const durationSec = item.durationSec && item.durationSec >= 60 ? item.durationSec : 205;
      const seed = `ytm:${item.videoId}:${title}`;
      const hash = deterministicHash(seed);
      const spec = CODEC_POOL[hash % CODEC_POOL.length];
      const fallback = pickCoverForSeed(seed);
      tracks.push({
        id: `ytm-${item.videoId}`,
        title: title || rawTitle,
        artist,
        album: 'YouTube Music',
        year: new Date().getFullYear(),
        durationSec,
        codec: spec.codec,
        bitDepth: spec.bitDepth,
        sampleRateKhz: spec.sampleRateKhz,
        bitrateKbps: spec.bitrateKbps,
        fileSizeBytes: Math.round(((spec.bitrateKbps * 1000) / 8) * durationSec),
        coverUrl: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
        source: 'youtube',
        youtubeVideoId: item.videoId,
        youtubeVideoIds: [item.videoId],
        youtubeAudioIds: [item.videoId],
        genre: 'YouTube Music',
        bpm: 92 + (hash % 42),
        externalUrl: `https://music.youtube.com/watch?v=${item.videoId}`,
        synthPreset: fallback.preset,
        liked: false,
        offlineCached: false,
        addedAt: new Date().toISOString(),
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

interface AppleRssEntryRaw {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  url?: string;
  genres?: Array<{ name?: string }>;
}

interface DeezerGenreRaw {
  id: number;
  name?: string;
  picture_medium?: string;
  picture_big?: string;
}

interface DeezerArtistFullRaw {
  id: number;
  name?: string;
  link?: string;
  picture_xl?: string;
  picture_big?: string;
  picture_medium?: string;
  nb_album?: number;
  nb_fan?: number;
}

interface DeezerAlbumFullRaw {
  id: number;
  title?: string;
  cover_xl?: string;
  cover_big?: string;
  cover_medium?: string;
  release_date?: string;
  record_type?: string;
  nb_tracks?: number;
  link?: string;
  artist?: { id?: number; name?: string };
}

function hasRealRemoteImage(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url) && !url.startsWith('/covers/'));
}

function isProxyAlbumName(album: string): boolean {
  const low = (album || '').trim().toLowerCase();
  return (
    !low ||
    low === 'single' ||
    low === 'new releases' ||
    low === 'new music friday' ||
    low === 'spotify global' ||
    low === 'spotify playlist' ||
    low === "today's top hits" ||
    low === 'youtube music' ||
    low.includes('new hits 202') ||
    low.includes('tiktok playlist') ||
    low.includes('best hits 202')
  );
}

/**
 * Fetches real, official current releases from Apple Music RSS Top Songs
 * and batch-enriches every track with its authentic album title, preview stream,
 * duration, and high-res artwork via iTunes Lookup (zero proxy albums!).
 */
async function fetchAppleRssLatestTracks(limit = 16): Promise<Track[]> {
  const rss = await fetchJsonWithTimeout<{ feed?: { results?: AppleRssEntryRaw[] } }>(
    `https://rss.marketingtools.apple.com/api/v2/us/music/most-played/${Math.min(25, limit + 4)}/songs.json`,
    4200,
  );
  const results = rss?.feed?.results || [];
  if (results.length === 0) return [];

  const ids = results.map((r) => r.id).filter((id): id is string => Boolean(id)).slice(0, 20);
  if (ids.length === 0) return [];

  const lookup = await fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(ids.join(','))}`,
    4500,
  );
  const rawTracks = (lookup?.results || []).filter(
    (t) => Boolean(t.trackId && t.trackName && t.artistName && t.artworkUrl100 && t.collectionName),
  );

  const out: Track[] = [];
  for (const raw of rawTracks) {
    const album = cleanSpaces(raw.collectionName || '');
    if (isProxyAlbumName(album)) continue;
    const mapped = normalizeItunesTrack(raw, raw.primaryGenreName || 'Latest Release');
    if (!mapped || !hasRealRemoteImage(mapped.coverUrl)) continue;
    out.push(mapped);
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchAppleRssTopAlbums(limit = 14): Promise<LiveAlbumCard[]> {
  const rss = await fetchJsonWithTimeout<{ feed?: { results?: AppleRssEntryRaw[] } }>(
    `https://rss.marketingtools.apple.com/api/v2/us/music/most-played/${Math.min(24, limit + 4)}/albums.json`,
    4200,
  );
  const results = rss?.feed?.results || [];
  return results
    .filter((al) => Boolean(al.id && al.name && al.artistName && al.artworkUrl100))
    .slice(0, limit)
    .map((al) => ({
      id: `alb-it-${al.id}`,
      title: cleanSpaces(al.name || ''),
      artist: cleanSpaces(al.artistName || ''),
      year: al.releaseDate ? Number(al.releaseDate.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.releaseDate || undefined,
      coverUrl: (al.artworkUrl100 || '').replace(/100x100bb/i, '600x600bb'),
      trackCount: 12,
      source: 'itunes' as const,
      externalUrl: al.url || undefined,
    }))
    .filter((al) => hasRealRemoteImage(al.coverUrl));
}

/**
 * Scrapes Deezer Editorial New Releases (real albums released this week)
 * and resolves the real lead track of each new album with authentic album metadata.
 */
async function fetchDeezerEditorialNewReleaseTracks(limit = 10): Promise<Track[]> {
  const editorial = await fetchJsonWithTimeout<{ data?: DeezerAlbumFullRaw[] }>(
    `https://api.deezer.com/editorial/0/releases?limit=${Math.min(14, limit + 2)}`,
    4000,
  );
  const albums = (editorial?.data || []).filter((a) => Boolean(a.id && a.title && a.artist?.name));
  if (albums.length === 0) return [];

  const resolved = await Promise.all(
    albums.slice(0, Math.min(8, limit)).map(async (al) => {
      const trRes = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
        `https://api.deezer.com/album/${al.id}/tracks?limit=2`,
        3200,
      );
      const first = trRes?.data?.[0];
      if (!first?.title) return null;
      const cover = al.cover_xl || al.cover_big || al.cover_medium || '';
      if (!hasRealRemoteImage(cover)) return null;
      return normalizeDeezerTrack(
        {
          ...first,
          artist: first.artist?.name ? first.artist : { name: al.artist?.name },
          album: {
            title: al.title,
            cover_xl: al.cover_xl,
            cover_big: al.cover_big,
            cover_medium: al.cover_medium,
          },
        },
        'New Release',
      );
    }),
  );

  return resolved.filter((t): t is Track => Boolean(t && !isProxyAlbumName(t.album)));
}

function formatArtistFanCount(fans?: number, albums?: number): string {
  if (typeof fans === 'number' && fans > 0) {
    if (fans >= 1_000_000) return `${(fans / 1_000_000).toFixed(1)}M fans`;
    if (fans >= 1_000) return `${Math.round(fans / 1_000)}K fans`;
    return `${fans} fans`;
  }
  if (typeof albums === 'number' && albums > 0) {
    return `${albums} ${albums === 1 ? 'release' : 'releases'}`;
  }
  return 'Featured';
}

async function fetchDeezerTopArtists(limit = 14): Promise<ArtistProfile[]> {
  const data = await fetchJsonWithTimeout<{ data?: DeezerChartArtistRaw[] }>(
    `https://api.deezer.com/chart/0/artists?limit=${Math.min(24, limit)}`,
    2500,
  );
  if (!data?.data) return [];
  const base = data.data
    .filter((a) => Boolean(a?.name && hasRealRemoteImage(a.picture_xl || a.picture_big || a.picture_medium)))
    .slice(0, Math.min(18, limit));

  const enriched = await Promise.all(
    base.map(async (a, idx) => {
      let fans = a.nb_fan;
      let albums: number | undefined;
      let image = a.picture_xl || a.picture_big || a.picture_medium || '';
      if (!fans && idx < 14 && a.id) {
        const detail = await fetchJsonWithTimeout<DeezerArtistFullRaw>(
          `https://api.deezer.com/artist/${a.id}`,
          2200,
        );
        if (detail) {
          fans = detail.nb_fan || fans;
          albums = detail.nb_album;
          image = detail.picture_xl || detail.picture_big || detail.picture_medium || image;
        }
      }
      return {
        id: `art-dz-${a.id}`,
        name: cleanSpaces(a.name || ''),
        imageUrl: image,
        genre: albums ? `${albums} releases` : `Chart #${idx + 1}`,
        fansCount: fans || undefined,
        albumCount: albums || undefined,
        monthlyLabel: fans ? formatArtistFanCount(fans, albums) : albums ? formatArtistFanCount(undefined, albums) : `#${idx + 1} Trending`,
        source: 'deezer' as const,
        externalUrl: a.link || undefined,
      };
    }),
  );

  return enriched.filter((a) => Boolean(a.name && hasRealRemoteImage(a.imageUrl)));
}

async function fetchDeezerTopAlbums(limit = 14): Promise<LiveAlbumCard[]> {
  const data = await fetchJsonWithTimeout<{ data?: DeezerChartAlbumRaw[] }>(
    `https://api.deezer.com/chart/0/albums?limit=${Math.min(24, limit)}`,
    2500,
  );
  if (!data?.data) return [];
  return data.data
    .filter((al) => Boolean(al?.title && al?.artist?.name && hasRealRemoteImage(al.cover_xl || al.cover_big || al.cover_medium)))
    .map((al) => ({
      id: `alb-dz-${al.id}`,
      title: cleanSpaces(al.title || ''),
      artist: cleanSpaces(al.artist?.name || ''),
      year: al.release_date ? Number(al.release_date.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.release_date || undefined,
      coverUrl: al.cover_xl || al.cover_big || al.cover_medium || '',
      trackCount: al.nb_tracks || 12,
      source: 'deezer' as const,
      externalUrl: al.link || undefined,
    }));
}

async function searchItunesAlbums(query: string, limit = 10): Promise<LiveAlbumCard[]> {
  const data = await fetchJsonWithTimeout<{ results?: ItunesAlbumRaw[] }>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=album&attribute=albumTerm&limit=${Math.min(20, limit)}`,
    2500,
  );
  if (!data?.results) return [];
  return data.results
    .filter((al) => Boolean(al.collectionId && al.collectionName && al.artistName && al.artworkUrl100))
    .map((al) => ({
      id: `alb-it-${al.collectionId}`,
      title: cleanSpaces(al.collectionName || ''),
      artist: cleanSpaces(al.artistName || ''),
      year: al.releaseDate ? Number(al.releaseDate.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.releaseDate || undefined,
      coverUrl: (al.artworkUrl100 || '').replace(/100x100bb/i, '600x600bb'),
      trackCount: al.trackCount || 10,
      source: 'itunes' as const,
      externalUrl: al.collectionViewUrl || undefined,
    }))
    .filter((al) => hasRealRemoteImage(al.coverUrl));
}

function dedupeTracks(list: Track[], limit: number): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t || !t.title || !t.artist || !hasRealRemoteImage(t.coverUrl)) continue;
    const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

// (fetchSpotifyPathfinderPlaylistRealTracks defined above)

async function buildFreshHomeHub(): Promise<HomeMusicHub> {
  const [
    spLatestReal,
    spTrendingReal,
    appleLatest,
    dzNewReleases,
    dzTrending,
    dzArtists,
    dzAlbums,
    appleAlbums,
  ] = await Promise.all([
    fetchSpotifyPathfinderPlaylistRealTracks(SPOTIFY_NEW_RELEASES_PLAYLIST, 14),
    fetchSpotifyPathfinderPlaylistRealTracks(SPOTIFY_TOP_GLOBAL_PLAYLIST, 14),
    fetchAppleRssLatestTracks(16),
    fetchDeezerEditorialNewReleaseTracks(10),
    fetchDeezerGlobalCharts(18),
    fetchDeezerTopArtists(14),
    fetchDeezerTopAlbums(14),
    fetchAppleRssTopAlbums(14),
  ]);

  let latestReleases = dedupeTracks([...spLatestReal, ...dzNewReleases, ...appleLatest], 14);
  let trending = dedupeTracks([...spTrendingReal, ...dzTrending, ...appleLatest], 14);

  // Automatic YouTube Music fallback only if primary scrapers are unreachable
  if (latestReleases.length < 4) {
    const ytmLatest = await scrapeYouTubeMusicTracks('official new music release', 10);
    latestReleases = dedupeTracks([...latestReleases, ...ytmLatest], 14);
  }
  if (trending.length < 4) {
    const ytmTrend = await scrapeYouTubeMusicTracks('global top trending music', 10);
    trending = dedupeTracks([...trending, ...ytmTrend], 14);
  }

  // Real Top Artists (zero proxy images)
  const topArtists: ArtistProfile[] = [];
  const seenArtists = new Set<string>();
  for (const art of dzArtists) {
    const k = art.name.toLowerCase();
    if (seenArtists.has(k) || !hasRealRemoteImage(art.imageUrl)) continue;
    seenArtists.add(k);
    topArtists.push(art);
    if (topArtists.length >= 14) break;
  }
  if (topArtists.length < 8) {
    for (const t of [...trending, ...latestReleases]) {
      const primary = cleanSpaces(t.artist.split(',')[0] || t.artist);
      const k = primary.toLowerCase();
      if (!primary || seenArtists.has(k) || !hasRealRemoteImage(t.coverUrl)) continue;
      seenArtists.add(k);
      topArtists.push({
        id: `art-der-${deterministicHash(k)}`,
        name: primary,
        imageUrl: t.coverUrl,
        genre: t.genre || 'Featured Artist',
        monthlyLabel: 'Trending',
        source: t.source === 'youtube' ? 'youtube_music' : 'spotify',
      });
      if (topArtists.length >= 12) break;
    }
  }

  // Real Featured Albums (zero proxy covers)
  const featuredAlbums: LiveAlbumCard[] = [];
  const seenAlbums = new Set<string>();
  for (const al of [...appleAlbums, ...dzAlbums]) {
    if (!hasRealRemoteImage(al.coverUrl) || isProxyAlbumName(al.title)) continue;
    const k = `${al.artist.toLowerCase()}::${al.title.toLowerCase()}`;
    if (seenAlbums.has(k)) continue;
    seenAlbums.add(k);
    featuredAlbums.push(al);
    if (featuredAlbums.length >= 14) break;
  }

  const sources: string[] = [];
  if (spLatestReal.length > 0 || spTrendingReal.length > 0) sources.push('Spotify');
  if (appleLatest.length > 0 || appleAlbums.length > 0) sources.push('Apple Music');
  if (dzTrending.length > 0 || dzNewReleases.length > 0 || dzArtists.length > 0) sources.push('Deezer Charts');
  if (sources.length === 0) sources.push('YouTube Music');

  const data: HomeMusicHub = {
    latestReleases,
    trending,
    topArtists,
    featuredAlbums,
    sources,
  };
  const now = Date.now();
  homeHubCache = {
    freshUntil: now + 1000 * 60 * 10,
    staleUntil: now + 1000 * 60 * 60 * 4,
    data,
  };
  return data;
}

export async function fetchHomeMusicHub(forceRefresh = false): Promise<HomeMusicHub> {
  const now = Date.now();
  if (!forceRefresh && homeHubCache && homeHubCache.freshUntil > now) {
    return homeHubCache.data;
  }
  if (!forceRefresh && homeHubCache && homeHubCache.staleUntil > now) {
    if (!homeHubInFlight) {
      homeHubInFlight = buildFreshHomeHub().finally(() => {
        homeHubInFlight = null;
      });
    }
    return homeHubCache.data;
  }
  if (homeHubInFlight && !forceRefresh) return homeHubInFlight;
  homeHubInFlight = buildFreshHomeHub().finally(() => {
    homeHubInFlight = null;
  });
  return homeHubInFlight;
}

// ---------------------------------------------------------------------------
// UNLIMITED LIVE DISCOVER (Dynamic Live Genres + Pagination + Custom Vibe)
// ---------------------------------------------------------------------------
let cachedGenres: { expiresAt: number; genres: DiscoverGenreTab[] } | null = null;

export async function fetchLiveDiscoverGenres(): Promise<DiscoverGenreTab[]> {
  const now = Date.now();
  if (cachedGenres && cachedGenres.expiresAt > now) {
    return cachedGenres.genres;
  }
  const res = await fetchJsonWithTimeout<{ data?: DeezerGenreRaw[] }>(
    'https://api.deezer.com/genre',
    4000,
  );
  const raw = res?.data || [];
  const tabs: DiscoverGenreTab[] = [{ id: '0', label: 'Global Top' }];
  const seen = new Set<string>(['global top', 'all']);

  for (const g of raw) {
    const label = cleanSpaces(g.name || '');
    if (!label || g.id === 0 || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    tabs.push({
      id: String(g.id),
      label,
      pictureUrl: g.picture_big || g.picture_medium || undefined,
    });
    if (tabs.length >= 22) break;
  }

  cachedGenres = { expiresAt: now + 1000 * 60 * 60 * 2, genres: tabs };
  return tabs;
}

export async function fetchDiscoverFeed(params: {
  genreId?: string;
  genreLabel?: string;
  vibeQuery?: string;
  offset?: number;
  limit?: number;
}): Promise<{
  tracks: Track[];
  artists: ArtistProfile[];
  albums: LiveAlbumCard[];
  hasMore: boolean;
}> {
  const { genreId = '0', genreLabel = 'Global Top', vibeQuery = '', offset = 0, limit = 24 } = params;
  const cleanVibe = vibeQuery.trim();
  const feedKey = `${genreId}::${genreLabel.toLowerCase()}::${cleanVibe.toLowerCase()}::${offset}::${limit}`;
  const cachedFeed = discoverFeedCache.get(feedKey);
  if (cachedFeed && cachedFeed.expiresAt > Date.now()) {
    return cachedFeed.data;
  }

  // Mode 1: Unlimited custom vibe / sub-genre / era / language search
  if (cleanVibe) {
    const [dzTracksRes, itTracks, dzArtistsRes, itAlbums] = await Promise.all([
      fetchJsonWithTimeout<{ data?: DeezerTrackRaw[]; total?: number }>(
        `https://api.deezer.com/search/track?q=${encodeURIComponent(cleanVibe)}&index=${offset}&limit=${limit}`,
        2800,
      ),
      offset === 0 ? searchItunesBackend(cleanVibe, 16, cleanVibe) : Promise.resolve([]),
      offset === 0
        ? fetchJsonWithTimeout<{ data?: DeezerChartArtistRaw[] }>(
            `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanVibe)}&limit=10`,
            2600,
          )
        : Promise.resolve(null),
      offset === 0 ? searchItunesAlbums(cleanVibe, 10) : Promise.resolve([]),
    ]);

    const dzMapped = (dzTracksRes?.data || [])
      .filter((t) => Boolean(t.id && t.title && hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)))
      .map((t) => normalizeDeezerTrack(t, cleanVibe))
      .filter((t): t is Track => Boolean(t));

    const tracks = dedupeTracks([...dzMapped, ...itTracks], limit);
    const artists: ArtistProfile[] = (dzArtistsRes?.data || [])
      .filter((a) => Boolean(a.name && hasRealRemoteImage(a.picture_big || a.picture_medium)))
      .map((a) => ({
        id: `art-dz-${a.id}`,
        name: cleanSpaces(a.name || ''),
        imageUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
        genre: cleanVibe,
        fansCount: a.nb_fan || undefined,
        monthlyLabel: a.nb_fan ? `${(a.nb_fan / 1_000_000).toFixed(1)}M fans` : undefined,
        source: 'deezer' as const,
        externalUrl: a.link || undefined,
      }));

    const out = {
      tracks,
      artists: artists.slice(0, 12),
      albums: itAlbums.slice(0, 10),
      hasMore: (dzTracksRes?.data?.length || 0) >= Math.min(8, limit),
    };
    if (out.tracks.length > 0) {
      discoverFeedCache.set(feedKey, { expiresAt: Date.now() + 1000 * 60 * 10, data: out });
    }
    return out;
  }

  // Mode 2: Dynamic live genre chart + paginated genre tracks, artists, and albums (with fast iTunes fallback)
  const numericGenre = /^\d+$/.test(genreId) ? genreId : '0';
  const [chartTracksRes, chartArtistsRes, chartAlbumsRes, extraSearchRes] = await Promise.all([
    fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/chart/${numericGenre}/tracks?index=${offset}&limit=${limit}`,
      2800,
    ),
    offset === 0
      ? fetchJsonWithTimeout<{ data?: DeezerChartArtistRaw[] }>(
          `https://api.deezer.com/chart/${numericGenre}/artists?limit=12`,
          2600,
        )
      : Promise.resolve(null),
    offset === 0
      ? fetchJsonWithTimeout<{ data?: DeezerChartAlbumRaw[] }>(
          `https://api.deezer.com/chart/${numericGenre}/albums?limit=12`,
          2600,
        )
      : Promise.resolve(null),
    offset > 0
      ? fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/search/track?q=${encodeURIComponent(numericGenre === '0' ? 'top hits' : genreLabel)}&index=${offset}&limit=${limit}`,
          2800,
        )
      : Promise.resolve(null),
  ]);

  const rawTracks = [...(chartTracksRes?.data || []), ...(extraSearchRes?.data || [])];
  let tracks = dedupeTracks(
    rawTracks
      .filter((t) => Boolean(t.id && t.title && hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)))
      .map((t) => normalizeDeezerTrack(t, genreLabel))
      .filter((t): t is Track => Boolean(t)),
    limit,
  );

  // Fast iTunes fallback if Deezer chart is empty or thin on deeper offsets
  if (tracks.length < 8) {
    const queryTerms = ['top hits', 'billboard global', 'pop hits', 'hip hop hits', 'indie anthems', 'electronic hits'];
    const queryTerm =
      numericGenre === '0'
        ? queryTerms[Math.floor(offset / Math.max(1, limit)) % queryTerms.length]
        : genreLabel;
    const itFallback = await searchItunesBackend(queryTerm, Math.min(24, limit), genreLabel);
    tracks = dedupeTracks([...tracks, ...itFallback], limit);
  }

  const artists: ArtistProfile[] = (chartArtistsRes?.data || [])
    .filter((a) => Boolean(a.name && hasRealRemoteImage(a.picture_big || a.picture_medium)))
    .map((a) => ({
      id: `art-dz-${a.id}`,
      name: cleanSpaces(a.name || ''),
      imageUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
      genre: genreLabel,
      fansCount: a.nb_fan || undefined,
      monthlyLabel: a.nb_fan ? `${(a.nb_fan / 1_000_000).toFixed(1)}M fans` : undefined,
      source: 'deezer' as const,
      externalUrl: a.link || undefined,
    }));

  const albums: LiveAlbumCard[] = (chartAlbumsRes?.data || [])
    .filter((al) => Boolean(al.title && al.artist?.name && hasRealRemoteImage(al.cover_big || al.cover_medium)))
    .map((al) => ({
      id: `alb-dz-${al.id}`,
      title: cleanSpaces(al.title || ''),
      artist: cleanSpaces(al.artist?.name || ''),
      year: al.release_date ? Number(al.release_date.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.release_date || undefined,
      coverUrl: al.cover_xl || al.cover_big || al.cover_medium || '',
      trackCount: al.nb_tracks || 12,
      source: 'deezer' as const,
      externalUrl: al.link || undefined,
    }));

  const out = {
    tracks,
    artists: artists.slice(0, 12),
    albums: albums.slice(0, 10),
    hasMore: tracks.length >= 6 && offset < 300,
  };
  if (out.tracks.length > 0) {
    discoverFeedCache.set(feedKey, { expiresAt: Date.now() + 1000 * 60 * 10, data: out });
  }
  return out;
}

// ---------------------------------------------------------------------------
// DEDICATED SYNCED INDIVIDUAL ARTIST PAGE (Latest Releases + Top Trending + Albums + Related)
// ---------------------------------------------------------------------------
const artistPageCache = new Map<string, { expiresAt: number; data: ArtistPageData }>();

export async function fetchArtistPageData(params: {
  name: string;
  artistId?: string;
}): Promise<ArtistPageData> {
  const rawInput = cleanSpaces(stripArtistChannelSuffix(params.name || ''));
  const splitCandidates = splitArtistNames(rawInput);
  const isMulti = splitCandidates.length > 1;
  const cleanName = isMulti ? splitCandidates[0] : rawInput;
  const cacheKey = normalizeArtistLookupKey(cleanName) || cleanName.toLowerCase();
  const cached = artistPageCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // 1. Resolve Deezer artist ID (either from passed art-dz-XXX or live search)
  let dzArtistId: string | null = null;
  if (params.artistId && !isMulti) {
    const m = params.artistId.match(/(\d{2,})$/);
    if (m && (params.artistId.startsWith('art-dz-') || params.artistId.startsWith('art-srch-') || /^\d+$/.test(params.artistId))) {
      dzArtistId = m[1];
    }
  }

  let dzArtistInfo: DeezerArtistFullRaw | null = null;
  if (dzArtistId) {
    const candidate = await fetchJsonWithTimeout<DeezerArtistFullRaw>(
      `https://api.deezer.com/artist/${dzArtistId}`,
      3600,
    );
    if (candidate?.id && (!cleanName || !candidate.name || artistNamesMatchForLookup(candidate.name, cleanName))) {
      dzArtistInfo = candidate;
    } else {
      dzArtistId = null;
    }
  }
  if (!dzArtistInfo?.id && cleanName) {
    const targetKey = normalizeArtistLookupKey(cleanName);
    const searchRes = await fetchJsonWithTimeout<{ data?: DeezerArtistFullRaw[] }>(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=10`,
      3800,
    );
    const candidates = searchRes?.data || [];
    const exact = candidates.find((a) => artistNamesMatchForLookup(a.name, cleanName));
    const nearMatch =
      !exact && targetKey.length >= 4
        ? candidates.find((a) => {
            const ak = normalizeArtistLookupKey(a.name);
            return Boolean(ak) && (ak.startsWith(`${targetKey} `) || ak === targetKey);
          })
        : null;
    dzArtistInfo = exact || nearMatch || null;
    if (dzArtistInfo?.id) dzArtistId = String(dzArtistInfo.id);
    else dzArtistId = null;
  }

  const resolvedName = cleanSpaces(stripArtistChannelSuffix(dzArtistInfo?.name || cleanName || 'Artist'));

  // 2. Parallel fan-out across ALL reliable sources for both famous AND indie/regional artists:
  //    - YouTube Music Innertube (keyless artist graph with songs, albums, related artists)
  //    - Deezer artist graph + scoped artist search
  //    - Apple / iTunes musicArtist lookup (songs & albums) + artistTerm search
  //    - JioSaavn authoritative artist page + song search
  const targetNormKey = normalizeArtistLookupKey(resolvedName);
  const [
    ytmArtistPage,
    dzTopRes,
    dzAlbumsRes,
    dzRelatedRes,
    dzArtistTrackHits,
    itunesArtistEntity,
    itunesArtistSongs,
    itunesArtistAlbums,
    jioArtistPage,
    jioArtistHits,
  ] = await Promise.all([
    resolvedName && resolvedName !== 'Artist'
      ? fetchYouTubeMusicArtistPage(resolvedName, 4800)
      : Promise.resolve(null),
    dzArtistId
      ? fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/artist/${dzArtistId}/top?limit=25`,
          4200,
        )
      : Promise.resolve(null),
    dzArtistId
      ? fetchJsonWithTimeout<{ data?: DeezerAlbumFullRaw[] }>(
          `https://api.deezer.com/artist/${dzArtistId}/albums?limit=24`,
          4200,
        )
      : Promise.resolve(null),
    dzArtistId
      ? fetchJsonWithTimeout<{ data?: DeezerArtistFullRaw[] }>(
          `https://api.deezer.com/artist/${dzArtistId}/related?limit=12`,
          4000,
        )
      : Promise.resolve(null),
    resolvedName && resolvedName !== 'Artist'
      ? searchDeezerByArtist(resolvedName, 20, 'Top Trending')
      : Promise.resolve([]),
    resolvedName && resolvedName !== 'Artist'
      ? fetchJsonWithTimeout<{
          results?: Array<{ artistId?: number; artistName?: string; primaryGenreName?: string; artistLinkUrl?: string }>;
        }>(
          `https://itunes.apple.com/search?term=${encodeURIComponent(resolvedName)}&media=music&entity=musicArtist&limit=8`,
          3800,
        )
      : Promise.resolve(null),
    fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(resolvedName)}&media=music&entity=song&attribute=artistTerm&limit=36`,
      4200,
    ),
    searchItunesAlbums(resolvedName, 16),
    resolvedName && resolvedName !== 'Artist'
      ? fetchJioSaavnArtistPage(resolvedName, 4500)
      : Promise.resolve(null),
    resolvedName && resolvedName !== 'Artist'
      ? searchJioSaavnSongs(resolvedName, 24)
      : Promise.resolve([]),
  ]);

  // Authoritative Apple Music artistId lookup (both songs AND albums)
  let itunesLookupTracks: Track[] = [];
  const itunesLookupAlbums: LiveAlbumCard[] = [];
  const exactItunesArtist = (itunesArtistEntity?.results || []).find(
    (a) => a.artistId && artistNamesMatchForLookup(a.artistName, resolvedName),
  );
  if (exactItunesArtist?.artistId) {
    const [lookupSongsRes, lookupAlbumsRes] = await Promise.all([
      fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
        `https://itunes.apple.com/lookup?id=${exactItunesArtist.artistId}&entity=song&limit=36`,
        4200,
      ),
      fetchJsonWithTimeout<{
        results?: Array<{
          collectionId?: number;
          collectionName?: string;
          artistName?: string;
          artworkUrl100?: string;
          releaseDate?: string;
          trackCount?: number;
          collectionType?: string;
          collectionViewUrl?: string;
        }>;
      }>(
        `https://itunes.apple.com/lookup?id=${exactItunesArtist.artistId}&entity=album&limit=24`,
        4000,
      ),
    ]);
    itunesLookupTracks = (lookupSongsRes?.results || [])
      .filter((t) => Boolean(t.trackId && t.trackName && t.artistName && t.artworkUrl100))
      .filter((t) => !isNoiseTributeTrack(t.trackName, t.artistName, resolvedName))
      .sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''))
      .map((t) => normalizeItunesTrack(t, t.primaryGenreName || exactItunesArtist.primaryGenreName || 'Artist Track'))
      .filter((t): t is Track => Boolean(t));

    for (const al of lookupAlbumsRes?.results || []) {
      if (!al.collectionId || !al.collectionName || !al.artworkUrl100) continue;
      if (al.collectionType && !/album/i.test(al.collectionType)) continue;
      const hiRes = al.artworkUrl100.replace(/100x100bb/i, '600x600bb');
      const year = al.releaseDate ? Number(al.releaseDate.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear();
      itunesLookupAlbums.push({
        id: `alb-it-${al.collectionId}`,
        title: cleanSpaces(al.collectionName),
        artist: cleanSpaces(al.artistName || resolvedName),
        year,
        releaseDate: al.releaseDate || undefined,
        recordType: (al.trackCount || 0) <= 2 ? 'single' : (al.trackCount || 0) <= 6 ? 'ep' : 'album',
        coverUrl: hiRes,
        trackCount: al.trackCount || 1,
        source: 'itunes',
        externalUrl: al.collectionViewUrl || undefined,
      });
    }
  }

  const isByArtist = (t: Track) =>
    (trackMatchesArtist(t.artist, resolvedName) || artistNamesMatchForLookup(t.artist, resolvedName)) &&
    !isNoiseTributeTrack(t.title, t.artist, resolvedName);

  const topTracksRaw = (dzTopRes?.data || [])
    .filter((t) => Boolean(t.id && t.title && hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)))
    .map((t) => normalizeDeezerTrack(t, 'Top Trending'))
    .filter(
      (t): t is Track =>
        Boolean(t) &&
        !isNoiseTributeTrack(t!.title, t!.artist, resolvedName) &&
        (artistNamesMatchForLookup(t!.artist, resolvedName) || Boolean(dzArtistId && t!.artist.trim().length > 0)),
    );

  const itunesSorted = (itunesArtistSongs?.results || [])
    .filter((t) => {
      if (!t.trackId || !t.trackName || !t.artistName || !t.artworkUrl100) return false;
      return (
        artistNamesMatchForLookup(t.artistName, resolvedName) &&
        !isNoiseTributeTrack(t.trackName, t.artistName, resolvedName)
      );
    })
    .sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''))
    .map((t) => normalizeItunesTrack(t, t.primaryGenreName || 'Latest Release'))
    .filter((t): t is Track => Boolean(t));

  // Authoritative JioSaavn artist page tracks
  const jioPageTracks: Track[] = (jioArtistPage?.songs || [])
    .filter((s) => Boolean(s.id && (s.title || s.name)))
    .map((s) => {
      const title = cleanSpaces(s.title || s.name || '');
      const artist = cleanSpaces(
        s.primaryArtists ||
          s.artists?.primary?.map((a) => a.name || '').filter(Boolean).join(', ') ||
          resolvedName,
      );
      const dur = Math.max(30, Number(s.duration || 210));
      const seed = pickCoverForSeed(`jio:${s.id}`);
      return {
        id: `jio-${s.id}`,
        title,
        artist,
        album: cleanSpaces(s.album?.name || 'Single'),
        year: new Date().getFullYear(),
        durationSec: dur,
        codec: 'AAC' as AudioCodec,
        bitDepth: 16,
        sampleRateKhz: 44.1,
        bitrateKbps: 320,
        fileSizeBytes: Math.round(((320 * 1000) / 8) * dur),
        coverUrl: jioArtistPage?.imageUrl || seed.coverUrl,
        source: 'external' as const,
        genre: s.language || 'Music',
        synthPreset: seed.preset,
        liked: false,
        offlineCached: false,
        addedAt: new Date().toISOString(),
      };
    })
    .filter((t) => !isNoiseTributeTrack(t.title, t.artist, resolvedName));

  const jioStrict = jioArtistHits.filter(isByArtist);
  const ytmTracks = (ytmArtistPage?.songs || []).filter((t) => !isNoiseTributeTrack(t.title, t.artist, resolvedName));

  let topTracks = dedupeTracks(
    [...topTracksRaw, ...itunesLookupTracks, ...ytmTracks, ...jioPageTracks, ...dzArtistTrackHits, ...jioStrict, ...itunesSorted],
    30,
  );
  let latestReleases = dedupeTracks(
    [...itunesLookupTracks, ...itunesSorted, ...ytmTracks, ...jioPageTracks, ...jioStrict, ...topTracksRaw, ...dzArtistTrackHits],
    18,
  );

  // Expanded Audius + YouTube Music fallback whenever catalog is still sparse (< 10 tracks)
  let audiusUsed = false;
  let ytScrapeUsed = false;
  if (topTracks.length < 10 && resolvedName && resolvedName !== 'Artist') {
    const [ytFallbackTracks, audiusUserRes, audiusTrackRes] = await Promise.all([
      scrapeYouTubeMusicTracks(resolvedName, 18),
      fetchJsonWithTimeout<{ data?: Array<{ id?: string; name?: string; handle?: string }> }>(
        `https://api.audius.co/v1/users/search?query=${encodeURIComponent(resolvedName)}&app_name=kova`,
        3600,
      ),
      fetchJsonWithTimeout<{
        data?: Array<{
          id?: string;
          title?: string;
          duration?: number;
          genre?: string;
          artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string };
          user?: { name?: string };
        }>;
      }>(
        `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(resolvedName)}&app_name=kova`,
        3600,
      ),
    ]);

    let audiusTracks: Track[] = [];
    const exactAudiusUser = (audiusUserRes?.data || []).find(
      (u) =>
        u.id &&
        (artistNamesMatchForLookup(u.name, resolvedName) || normalizeArtistLookupKey(u.handle) === targetNormKey),
    );
    const mapAudiusTrack = (item: {
      id?: string;
      title?: string;
      duration?: number;
      genre?: string;
      artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string };
      user?: { name?: string };
    }): Track | null => {
      if (!item.id || !item.title) return null;
      const cover = item.artwork?.['1000x1000'] || item.artwork?.['480x480'] || item.artwork?.['150x150'] || '';
      const dur = Math.max(30, Number(item.duration || 180));
      return {
        id: `aud-${item.id}`,
        title: cleanSpaces(item.title),
        artist: cleanSpaces(item.user?.name || exactAudiusUser?.name || resolvedName),
        album: 'Audius Release',
        year: new Date().getFullYear(),
        durationSec: dur,
        codec: 'AAC',
        bitDepth: 16,
        sampleRateKhz: 44.1,
        bitrateKbps: 320,
        fileSizeBytes: Math.round(((320 * 1000) / 8) * dur),
        coverUrl: hasRealRemoteImage(cover) ? cover : pickCoverForSeed(`aud:${item.id}`).coverUrl,
        source: 'external',
        genre: item.genre || 'Indie',
        synthPreset: pickCoverForSeed(`aud:${item.id}`).preset,
        liked: false,
        offlineCached: false,
        addedAt: new Date().toISOString(),
      };
    };

    if (exactAudiusUser?.id) {
      const auTracksRes = await fetchJsonWithTimeout<{
        data?: Array<{
          id?: string;
          title?: string;
          duration?: number;
          genre?: string;
          artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string };
          user?: { name?: string };
        }>;
      }>(
        `https://api.audius.co/v1/users/${encodeURIComponent(exactAudiusUser.id)}/tracks?app_name=kova`,
        3800,
      );
      audiusTracks = (auTracksRes?.data || [])
        .map(mapAudiusTrack)
        .filter((t): t is Track => Boolean(t) && !isNoiseTributeTrack(t!.title, t!.artist, resolvedName));
    }

    const searchAudiusTracks = (audiusTrackRes?.data || [])
      .map(mapAudiusTrack)
      .filter((t): t is Track => Boolean(t) && isByArtist(t!));

    audiusTracks = dedupeTracks([...audiusTracks, ...searchAudiusTracks], 24);
    if (audiusTracks.length > 0) audiusUsed = true;

    const matchingYt = ytFallbackTracks.filter(isByArtist);
    if (matchingYt.length > 0) ytScrapeUsed = true;

    const combinedStrict = [...audiusTracks, ...matchingYt];
    topTracks = dedupeTracks([...topTracks, ...combinedStrict], 30);
    latestReleases = dedupeTracks([...latestReleases, ...audiusTracks, ...matchingYt], 18);
  }

  // Merge & sort Albums newest-first across Deezer, Apple lookup, YouTube Music, JioSaavn, and Apple search
  const albumMap = new Map<string, LiveAlbumCard>();
  const addAlbum = (al: LiveAlbumCard) => {
    if (!al.title || !hasRealRemoteImage(al.coverUrl)) return;
    const key = cleanSpaces(al.title).toLowerCase();
    if (!albumMap.has(key)) albumMap.set(key, al);
  };
  for (const al of dzAlbumsRes?.data || []) {
    const cover = al.cover_xl || al.cover_big || al.cover_medium || '';
    if (!al.title || !hasRealRemoteImage(cover)) continue;
    addAlbum({
      id: `alb-dz-${al.id}`,
      title: cleanSpaces(al.title),
      artist: resolvedName,
      year: al.release_date ? Number(al.release_date.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.release_date || undefined,
      recordType: al.record_type || 'album',
      coverUrl: cover,
      trackCount: al.nb_tracks || 10,
      source: 'deezer',
      externalUrl: al.link || undefined,
    });
  }
  for (const al of itunesLookupAlbums) addAlbum(al);
  for (const al of ytmArtistPage?.albums || []) addAlbum(al);
  for (const al of jioArtistPage?.albums || []) {
    if (!hasRealRemoteImage(al.coverUrl)) continue;
    addAlbum({
      id: `alb-jio-${al.id}`,
      title: cleanSpaces(al.title),
      artist: resolvedName,
      year: al.year,
      recordType: 'album',
      coverUrl: al.coverUrl,
      trackCount: 1,
      source: 'itunes',
    });
  }
  for (const al of itunesArtistAlbums) {
    if (!artistNamesMatchForLookup(al.artist, resolvedName)) continue;
    addAlbum(al);
  }
  const albums = Array.from(albumMap.values())
    .sort((a, b) => (b.releaseDate || String(b.year)).localeCompare(a.releaseDate || String(a.year)))
    .slice(0, 20);

  const dzRelated: ArtistProfile[] = (dzRelatedRes?.data || [])
    .filter((a) => Boolean(a.name && hasRealRemoteImage(a.picture_big || a.picture_medium)))
    .slice(0, 10)
    .map((a) => ({
      id: `art-dz-${a.id}`,
      name: cleanSpaces(a.name || ''),
      imageUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
      genre: 'Related Artist',
      fansCount: a.nb_fan || undefined,
      monthlyLabel: a.nb_fan ? formatArtistFanCount(a.nb_fan) : 'Related',
      source: 'deezer',
      externalUrl: a.link || undefined,
    }));
  const relatedArtists: ArtistProfile[] =
    dzRelated.length > 0 ? dzRelated : (ytmArtistPage?.relatedArtists || []).slice(0, 10);

  const pickVerifiedArtistImage = (...candidates: Array<string | undefined | null>): string => {
    for (const raw of candidates) {
      const url = (raw || '').trim();
      if (!url || !hasRealRemoteImage(url)) continue;
      // Reject Deezer empty-hash default grey silhouette URLs (e.g. /images/artist//1000x1000...)
      if (url.includes('/images/artist//')) continue;
      return url;
    }
    return '';
  };

  const artistImage = pickVerifiedArtistImage(
    dzArtistInfo?.picture_xl,
    dzArtistInfo?.picture_big,
    ytmArtistPage?.imageUrl,
    jioArtistPage?.imageUrl,
    dzArtistInfo?.picture_medium,
    topTracks[0]?.coverUrl,
    latestReleases[0]?.coverUrl,
    albums[0]?.coverUrl,
  );

  const artist: ArtistProfile = {
    id: dzArtistId
      ? `art-dz-${dzArtistId}`
      : ytmArtistPage?.browseId
        ? `art-ytm-${ytmArtistPage.browseId}`
        : `art-live-${deterministicHash(cacheKey)}`,
    name: resolvedName,
    imageUrl: artistImage,
    genre: latestReleases[0]?.genre || topTracks[0]?.genre || 'Artist',
    fansCount: dzArtistInfo?.nb_fan || undefined,
    albumCount: dzArtistInfo?.nb_album || albums.length,
    monthlyLabel: dzArtistInfo?.nb_fan
      ? formatArtistFanCount(dzArtistInfo.nb_fan, dzArtistInfo.nb_album || albums.length)
      : albums.length > 0
        ? formatArtistFanCount(undefined, albums.length)
        : topTracks.length > 0
          ? `${topTracks.length} tracks`
          : 'Featured',
    source: dzArtistId ? 'deezer' : ytmArtistPage?.browseId ? 'youtube_music' : 'itunes',
    externalUrl:
      dzArtistInfo?.link ||
      (ytmArtistPage?.browseId ? `https://music.youtube.com/channel/${ytmArtistPage.browseId}` : undefined),
  };

  const sources: string[] = [];
  if (ytmTracks.length > 0 || ytmArtistPage?.albums?.length) sources.push('YouTube Music Artist Graph');
  if (dzTopRes?.data?.length || dzArtistTrackHits.length > 0) sources.push('Deezer Artist Graph');
  if (itunesLookupTracks.length > 0 || itunesSorted.length > 0) sources.push('Apple / iTunes Artist Catalog');
  if (jioPageTracks.length > 0 || jioStrict.length > 0) sources.push('JioSaavn Artist Page');
  if (audiusUsed) sources.push('Audius Indie Catalog');
  if (ytScrapeUsed) sources.push('YouTube Music Search');
  if (sources.length === 0) sources.push('Global Live Catalog');

  const pageData: ArtistPageData = {
    artist,
    latestReleases,
    topTracks,
    albums,
    relatedArtists,
    sources,
    syncedAt: new Date().toISOString(),
  };

  const cacheTtlMs = topTracks.length < 4 ? 1000 * 45 : 1000 * 60 * 15;
  artistPageCache.set(cacheKey, {
    expiresAt: Date.now() + cacheTtlMs,
    data: pageData,
  });
  return pageData;
}

// ---------------------------------------------------------------------------
// LIVE ALBUM TRACKLIST RESOLVER (Clicking any Album plays its real songs)
// ---------------------------------------------------------------------------
export async function fetchAlbumTracksLive(params: {
  albumId: string;
  title?: string;
  artist?: string;
  coverUrl?: string;
}): Promise<Track[]> {
  const { albumId, title = '', artist = '', coverUrl = '' } = params;

  if (albumId.startsWith('alb-dz-')) {
    const id = albumId.replace(/^alb-dz-/, '');
    const res = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/album/${encodeURIComponent(id)}/tracks?limit=40`,
      4200,
    );
    const mapped = (res?.data || [])
      .filter((t) => Boolean(t.id && t.title))
      .map((t) =>
        normalizeDeezerTrack(
          {
            ...t,
            artist: t.artist?.name ? t.artist : { name: artist || 'Artist' },
            album: {
              title: title || t.album?.title || 'Album',
              cover_xl: coverUrl || t.album?.cover_xl,
              cover_big: coverUrl || t.album?.cover_big,
              cover_medium: coverUrl || t.album?.cover_medium,
            },
          },
          'Album',
        ),
      )
      .filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) return mapped;
  }

  if (albumId.startsWith('alb-it-')) {
    const id = albumId.replace(/^alb-it-/, '');
    const res = await fetchJsonWithTimeout<{ results?: Array<ItunesTrackRaw & { wrapperType?: string }> }>(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&entity=song&limit=40`,
      4200,
    );
    const mapped = (res?.results || [])
      .filter((item) => item.wrapperType === 'track' && item.trackId && item.trackName)
      .map((item) => normalizeItunesTrack(item, item.primaryGenreName || 'Album'))
      .filter((t): t is Track => Boolean(t));
    if (mapped.length > 0) return mapped;
  }

  // Fallback by searching exact artist + album title
  const q = cleanSpaces(`${artist} ${title}`);
  if (!q) return [];
  const [it, dz] = await Promise.all([
    searchItunesBackend(q, 16, 'Album'),
    searchDeezerBackend(q, 14, 'Album'),
  ]);
  return dedupeTracks([...it, ...dz], 18);
}

// ---------------------------------------------------------------------------
// SPOTIFY-STYLE RECOMMENDATION CANDIDATE POOL (Related Artists + Taste Genres)
// ---------------------------------------------------------------------------
export async function fetchRecommendationCandidates(params: {
  topArtists: string[];
  topGenres: string[];
}): Promise<{ candidates: Track[]; relatedArtistNames: string[] }> {
  const seedArtists = params.topArtists.slice(0, 4);
  const seedGenres = params.topGenres.slice(0, 2);

  const candidates: Track[] = [];
  const relatedArtistNames = new Set<string>();

  await Promise.all([
    // 1. For each top seed artist: fetch their top tracks + collaborative related artists + related artists' top tracks!
    ...seedArtists.map(async (artistName) => {
      const search = await fetchJsonWithTimeout<{ data?: DeezerArtistFullRaw[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistName)}&limit=1`,
        3200,
      );
      const art = search?.data?.[0];
      if (!art?.id) return;

      const [ownTop, related] = await Promise.all([
        fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/artist/${art.id}/top?limit=12`,
          3400,
        ),
        fetchJsonWithTimeout<{ data?: DeezerArtistFullRaw[] }>(
          `https://api.deezer.com/artist/${art.id}/related?limit=4`,
          3400,
        ),
      ]);

      for (const t of ownTop?.data || []) {
        if (hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)) {
          const mapped = normalizeDeezerTrack(t, seedGenres[0] || 'Recommended');
          if (mapped) candidates.push(mapped);
        }
      }

      const relList = (related?.data || []).slice(0, 3);
      await Promise.all(
        relList.map(async (relArt) => {
          if (relArt.name) relatedArtistNames.add(cleanSpaces(relArt.name));
          const relTop = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
            `https://api.deezer.com/artist/${relArt.id}/top?limit=6`,
            3000,
          );
          for (const t of relTop?.data || []) {
            if (hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)) {
              const mapped = normalizeDeezerTrack(t, seedGenres[0] || 'Similar Artist');
              if (mapped) candidates.push(mapped);
            }
          }
        }),
      );
    }),

    // 2. Genre-matched live tracks
    ...seedGenres.map(async (genre) => {
      const res = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
        `https://api.deezer.com/search/track?q=${encodeURIComponent(genre)}&limit=14`,
        3400,
      );
      for (const t of res?.data || []) {
        if (hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)) {
          const mapped = normalizeDeezerTrack(t, genre);
          if (mapped) candidates.push(mapped);
        }
      }
    }),
  ]);

  // 3. Global chart supplement only if seed pool is tiny
  if (candidates.length < 15) {
    const charts = await fetchDeezerGlobalCharts(18);
    candidates.push(...charts);
  }

  return {
    candidates,
    relatedArtistNames: Array.from(relatedArtistNames),
  };
}

const searchEcosystemCache = new Map<
  string,
  {
    expiresAt: number;
    data: { tracks: Track[]; artists: ArtistProfile[]; albums: LiveAlbumCard[] };
  }
>();

async function searchDeezerAlbums(query: string, limit = 10): Promise<LiveAlbumCard[]> {
  const data = await fetchJsonWithTimeout<{ data?: DeezerChartAlbumRaw[] }>(
    `https://api.deezer.com/search/album?q=${encodeURIComponent(query)}&limit=${Math.min(18, limit)}`,
    2400,
  );
  if (!data?.data) return [];
  return data.data
    .filter((al) => Boolean(al?.title && al?.artist?.name && hasRealRemoteImage(al.cover_xl || al.cover_big || al.cover_medium)))
    .map((al) => ({
      id: `alb-dz-${al.id}`,
      title: cleanSpaces(al.title || ''),
      artist: cleanSpaces(al.artist?.name || ''),
      year: al.release_date ? Number(al.release_date.slice(0, 4)) || new Date().getFullYear() : new Date().getFullYear(),
      releaseDate: al.release_date || undefined,
      coverUrl: al.cover_xl || al.cover_big || al.cover_medium || '',
      trackCount: al.nb_tracks || 10,
      source: 'deezer' as const,
      externalUrl: al.link || undefined,
    }));
}

export async function searchFullMusicEcosystem(
  query: string,
  limit = 24,
  mode: SearchMode = 'all',
): Promise<{
  tracks: Track[];
  artists: ArtistProfile[];
  albums: LiveAlbumCard[];
}> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], albums: [] };

  const cacheKey = `${mode}::${q.toLowerCase()}::${limit}`;
  const cached = searchEcosystemCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let rawTracks: Track[] = [];
  let rawArtists: ArtistProfile[] = [];
  let rawAlbums: LiveAlbumCard[] = [];

  if (mode === 'songs') {
    // Strictly prioritize SONG TITLE endpoints sorted by global ranking so the real hit ranks #1 above covers,
    // while still filtering out artist-only mismatches via rankSearchTracks(..., 'songs').
    const [deezerSongTitle, deezerGeneral, itunesGeneral, jioSongs, itunesSongTitle] = await Promise.all([
      searchDeezerBackend(q, Math.max(20, limit), undefined, true),
      searchDeezerBackend(q, 14, undefined, false),
      searchItunesBackend(q, 16),
      searchJioSaavnSongs(q, 14),
      searchItunesBackend(q, Math.max(18, limit), undefined, 'songTerm'),
    ]);
    rawTracks = [...deezerSongTitle, ...deezerGeneral, ...itunesGeneral, ...jioSongs, ...itunesSongTitle];
  } else if (mode === 'artists') {
    const [deezerArtistsRes, itunesArtistsRes, deezerArtistSongs, itunesArtistSongs, jioSongs] = await Promise.all([
      fetchJsonWithTimeout<{ data?: DeezerChartArtistRaw[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=16`,
        2400,
      ),
      fetchJsonWithTimeout<{
        results?: Array<{ artistId?: number; artistName?: string; primaryGenreName?: string; artistLinkUrl?: string }>;
      }>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=musicArtist&limit=12`,
        2600,
      ),
      searchDeezerByArtist(q, 18),
      searchItunesBackend(q, 18, undefined, 'artistTerm'),
      searchJioSaavnSongs(q, 14),
    ]);
    rawTracks = [
      ...deezerArtistSongs,
      ...itunesArtistSongs.filter(
        (t) => trackMatchesArtist(t.artist, q) && !isNoiseTributeTrack(t.title, t.artist, q),
      ),
      ...jioSongs.filter(
        (t) => trackMatchesArtist(t.artist, q) && !isNoiseTributeTrack(t.title, t.artist, q),
      ),
    ];
    const seenArtistKeys = new Set<string>();
    for (const a of deezerArtistsRes?.data || []) {
      const img = a.picture_xl || a.picture_big || a.picture_medium || '';
      if (!a.name || !hasRealRemoteImage(img)) continue;
      const key = normalizeArtistKey(a.name);
      if (key) seenArtistKeys.add(key);
      rawArtists.push({
        id: `art-dz-${a.id}`,
        name: cleanSpaces(a.name),
        imageUrl: img,
        genre: 'Artist',
        fansCount: a.nb_fan || undefined,
        monthlyLabel: a.nb_fan ? `${(a.nb_fan / 1_000_000).toFixed(1)}M fans` : undefined,
        source: 'deezer',
        externalUrl: a.link || undefined,
      });
    }
    // Include iTunes artists (critical for indie/non-famous artists absent from Deezer!)
    for (const ia of itunesArtistsRes?.results || []) {
      const cleanName = cleanSpaces(ia.artistName || '');
      const key = normalizeArtistKey(cleanName);
      if (!cleanName || !key || seenArtistKeys.has(key)) continue;
      seenArtistKeys.add(key);
      const artFromTrack = rawTracks.find((t) => trackMatchesArtist(t.artist, cleanName))?.coverUrl;
      rawArtists.push({
        id: `art-it-${ia.artistId || deterministicHash(key)}`,
        name: cleanName,
        imageUrl: artFromTrack || pickCoverForSeed(`it-art:${key}`).coverUrl,
        genre: ia.primaryGenreName || 'Artist',
        source: 'itunes',
        externalUrl: ia.artistLinkUrl || undefined,
      });
    }
  } else if (mode === 'albums') {
    const [dzAlbums, itAlbums] = await Promise.all([
      searchDeezerAlbums(q, 14),
      searchItunesAlbums(q, 14),
    ]);
    rawAlbums = [...dzAlbums, ...itAlbums];
  } else {
    // 'all' mode: parallel song-title + general + JioSaavn + artists + albums with fast 2.4s timeouts
    const [
      itunesSongTitle,
      deezerSongTitle,
      jioSongs,
      deezerGeneral,
      deezerArtistsRes,
      dzAlbums,
      itAlbums,
    ] = await Promise.all([
      searchItunesBackend(q, Math.max(16, limit), undefined, 'songTerm'),
      searchDeezerBackend(q, 14, undefined, true),
      searchJioSaavnSongs(q, 12),
      searchDeezerBackend(q, 12, undefined, false),
      fetchJsonWithTimeout<{ data?: DeezerChartArtistRaw[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=10`,
        2400,
      ),
      searchDeezerAlbums(q, 8),
      searchItunesAlbums(q, 8),
    ]);

    rawTracks = [...deezerSongTitle, ...deezerGeneral, ...jioSongs, ...itunesSongTitle];
    rawAlbums = [...dzAlbums, ...itAlbums];

    for (const a of deezerArtistsRes?.data || []) {
      const img = a.picture_xl || a.picture_big || a.picture_medium || '';
      if (!a.name || !hasRealRemoteImage(img)) continue;
      rawArtists.push({
        id: `art-dz-${a.id}`,
        name: cleanSpaces(a.name),
        imageUrl: img,
        genre: 'Artist',
        fansCount: a.nb_fan || undefined,
        monthlyLabel: a.nb_fan ? `${(a.nb_fan / 1_000_000).toFixed(1)}M fans` : undefined,
        source: 'deezer',
        externalUrl: a.link || undefined,
      });
    }
  }

  let tracks = rankSearchTracks(rawTracks, q, mode, limit);
  if (tracks.length < 4 && (mode === 'all' || mode === 'songs')) {
    const ytm = await scrapeYouTubeMusicTracks(q, 10);
    tracks = rankSearchTracks([...rawTracks, ...ytm], q, mode, limit);
  }

  if (rawArtists.length === 0 && mode !== 'albums') {
    for (const t of tracks.slice(0, 8)) {
      const primary = cleanSpaces(t.artist.split(',')[0] || t.artist);
      if (!primary || !hasRealRemoteImage(t.coverUrl)) continue;
      rawArtists.push({
        id: `art-srch-der-${deterministicHash(primary.toLowerCase())}`,
        name: primary,
        imageUrl: t.coverUrl,
        genre: t.genre || 'Artist',
        source: t.source === 'youtube' ? 'youtube_music' : 'spotify',
      });
    }
  }

  const artists = rankSearchArtists(rawArtists, q, mode === 'artists' ? 16 : 8);
  const albums = rankSearchAlbums(rawAlbums, q, mode === 'albums' ? 16 : 10);

  const out = { tracks, artists, albums };
  if (out.tracks.length > 0 || out.artists.length > 0 || out.albums.length > 0) {
    searchEcosystemCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 5, data: out });
    if (searchEcosystemCache.size > 120) {
      const firstKey = searchEcosystemCache.keys().next().value;
      if (firstKey) searchEcosystemCache.delete(firstKey);
    }
  }
  return out;
}

let discoverRankingsCache: {
  freshUntil: number;
  staleUntil: number;
  data: RankedArtistEntry[];
} | null = null;
let discoverRankingsInFlight: Promise<RankedArtistEntry[]> | null = null;

async function buildDiscoverTopArtistsRanking(limit = 10): Promise<RankedArtistEntry[]> {
  const currentYear = new Date().getFullYear();
  const [spGlobalTracks, dzArtists, dzGlobalTracks] = await Promise.all([
    fetchSpotifyPathfinderPlaylistRealTracks(SPOTIFY_TOP_GLOBAL_PLAYLIST, 34),
    fetchDeezerTopArtists(18),
    fetchDeezerGlobalCharts(28),
  ]);

  const dzByName = new Map<string, ArtistProfile>();
  for (const a of dzArtists) {
    const key = a.name.trim().toLowerCase();
    if (key && !dzByName.has(key)) dzByName.set(key, a);
  }

  // Prioritize live Spotify Global Top 50 chart artists first (enriched with Deezer portraits & fan reach when matched)
  const artistMap = new Map<string, ArtistProfile>();
  const spotifyTrackHints = new Map<string, Track[]>();

  for (const t of spGlobalTracks) {
    const primary = cleanSpaces((t.artist || '').split(',')[0] || t.artist || '');
    const key = primary.toLowerCase();
    if (!primary) continue;
    const list = spotifyTrackHints.get(key) || [];
    list.push(t);
    spotifyTrackHints.set(key, list);

    if (!artistMap.has(key)) {
      const matchedDz = dzByName.get(key);
      if (matchedDz) {
        artistMap.set(key, {
          ...matchedDz,
          source: 'spotify',
          monthlyLabel: 'Spotify Global Live',
        });
      } else if (hasRealRemoteImage(t.coverUrl)) {
        artistMap.set(key, {
          id: `art-sp-${deterministicHash(key)}`,
          name: primary,
          imageUrl: t.coverUrl,
          genre: t.genre || 'Global Chart',
          monthlyLabel: 'Spotify Global Live',
          source: 'spotify',
        });
      }
    }
  }

  // Fill remaining slots with live Deezer & Global Web Top Artists
  for (const a of dzArtists) {
    if (artistMap.size >= limit + 6) break;
    const key = a.name.trim().toLowerCase();
    if (key && !artistMap.has(key)) artistMap.set(key, a);
  }

  for (const t of dzGlobalTracks) {
    if (artistMap.size >= limit + 6) break;
    const primary = cleanSpaces((t.artist || '').split(',')[0] || t.artist || '');
    const key = primary.toLowerCase();
    if (!primary || artistMap.has(key) || !hasRealRemoteImage(t.coverUrl)) continue;
    artistMap.set(key, {
      id: `art-live-${deterministicHash(key)}`,
      name: primary,
      imageUrl: t.coverUrl,
      genre: t.genre || 'Global Chart',
      monthlyLabel: 'World Chart',
      source: 'deezer',
    });
  }

  const candidates = Array.from(artistMap.values()).slice(0, Math.min(limit + 2, 12));
  const topSongsByArtistKey: Record<string, Track[]> = {};

  await Promise.all(
    candidates.map(async (artist) => {
      const key = artist.name.trim().toLowerCase();
      let songs: Track[] = [...(spotifyTrackHints.get(key) || [])];

      if (artist.id.startsWith('art-dz-')) {
        const dzId = artist.id.replace(/^art-dz-/, '');
        const topRes = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/artist/${encodeURIComponent(dzId)}/top?limit=6`,
          2600,
        );
        const dzTop = (topRes?.data || [])
          .filter((t) => Boolean(t.id && t.title && hasRealRemoteImage(t.album?.cover_big || t.album?.cover_medium)))
          .map((t) => normalizeDeezerTrack(t, artist.genre || 'Global Top'))
          .filter((t): t is Track => Boolean(t));
        songs = dedupeTracks([...songs, ...dzTop], 5);
      }

      if (songs.length < 5) {
        const [dzSearch, itSongs] = await Promise.all([
          searchDeezerBackend(artist.name, 5, artist.genre || 'Global Top'),
          searchItunesBackend(artist.name, 6, artist.genre || 'Global Top'),
        ]);
        songs = dedupeTracks([...songs, ...dzSearch, ...itSongs], 5);
      }

      if (songs.length > 0) {
        topSongsByArtistKey[key] = songs.slice(0, 5);
      }
    }),
  );

  const sourceLabel =
    spGlobalTracks.length > 0 ? 'Live Spotify Global · Web Charts' : 'Live Global Web Charts';

  const rankings = buildYearArtistRankings({
    year: currentYear,
    artists: candidates,
    topSongsByArtistKey,
    sourceLabel,
    limit,
  });

  if (rankings.length > 0) {
    const now = Date.now();
    discoverRankingsCache = {
      freshUntil: now + 1000 * 60 * 15,
      staleUntil: now + 1000 * 60 * 60 * 4,
      data: rankings,
    };
  }
  return rankings;
}

export async function fetchDiscoverTopArtistsRanking(limit = 10, forceRefresh = false): Promise<RankedArtistEntry[]> {
  const now = Date.now();
  if (!forceRefresh && discoverRankingsCache && discoverRankingsCache.freshUntil > now) {
    return discoverRankingsCache.data.slice(0, limit);
  }
  if (!forceRefresh && discoverRankingsCache && discoverRankingsCache.staleUntil > now) {
    if (!discoverRankingsInFlight) {
      discoverRankingsInFlight = buildDiscoverTopArtistsRanking(limit).finally(() => {
        discoverRankingsInFlight = null;
      });
    }
    return discoverRankingsCache.data.slice(0, limit);
  }
  if (discoverRankingsInFlight && !forceRefresh) return discoverRankingsInFlight;
  discoverRankingsInFlight = buildDiscoverTopArtistsRanking(limit).finally(() => {
    discoverRankingsInFlight = null;
  });
  return discoverRankingsInFlight;
}



