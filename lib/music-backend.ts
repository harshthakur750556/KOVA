import { pickCoverForSeed } from './audio-utils';
import type { AudioCodec, Playlist, Track } from './types';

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
    streamUrl: raw.previewUrl || undefined,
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
    streamUrl: raw.preview || undefined,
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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
const fullAudioCache = new Map<string, { expiresAt: number; videoIds: string[]; durationSec: number | null }>();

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
      `https://api.deezer.com/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}&limit=1`,
      3000,
    ),
    fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}&media=music&entity=song&limit=1`,
      3000,
    ),
  ]);

  const url = dz?.data?.[0]?.preview || it?.results?.[0]?.previewUrl || null;
  streamCache.set(key, { expiresAt: Date.now() + 1000 * 60 * 30, url });
  return url;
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

      // Fetch any pages beyond 200 in parallel
      if (totalCount > 200) {
        const offsets: number[] = [];
        for (let off = 200; off < totalCount; off += 100) offsets.push(off);
        const remainingPages = await Promise.all(
          offsets.map((off) => fetchPathfinderPlaylistPage(playlistId, anonymousToken!, off, 100)),
        );
        for (const pg of remainingPages) {
          const items = pg?.data?.playlistV2?.content?.items;
          if (items && items.length > 0) allItems.push(...items);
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
            streamUrl: previewByUri.get(uri) || undefined,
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
          streamUrl: item.audioPreview?.url || undefined,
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

export async function resolveOfficialMusicVideo(title: string, artist: string): Promise<VideoResolution> {
  const cleanTitle =
    cleanSpaces(
      title
        .replace(/\((?:feat\.?|ft\.?|with|from|remastered|deluxe)[^)]*\)/gi, '')
        .replace(/\[[^\]]*\]/g, ''),
    ) || cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const cacheKey = `${primaryArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
  const cached = videoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // Since Spotify public API does not provide song videos, resolve directly from YouTube Music / Official Music Video
  const ytMusicQuery = `${primaryArtist} ${cleanTitle} official music video`;
  const ytFallbackQuery = `${primaryArtist} ${cleanTitle} official video`;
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
      `https://itunes.apple.com/search?term=${encodeURIComponent(itunesQuery)}&entity=musicVideo&limit=1`,
      2600,
    ),
  ]);

  const seen = new Set<string>();
  const youtubeVideoIds: string[] = [];

  const collectIds = (html: string | null, limit: number) => {
    if (!html) return;
    let added = 0;
    const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null && added < limit) {
      const id = m[1];
      if (!seen.has(id)) {
        seen.add(id);
        youtubeVideoIds.push(id);
        added++;
      }
    }
  };

  collectIds(ytMusicHtml, 4);
  collectIds(ytFallbackHtml, 3);

  const youtubeVideoId = youtubeVideoIds[0] || null;
  const mvHit = itunesMv?.results?.[0];
  const videoStreamUrl = mvHit?.previewUrl || null;
  const artworkUrl = mvHit?.artworkUrl100
    ? mvHit.artworkUrl100.replace(/100x100bb/i, '600x600bb')
    : null;

  const videoThumbnailUrl = youtubeVideoId
    ? `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`
    : artworkUrl;

  const data: VideoResolution = {
    youtubeVideoId,
    youtubeVideoIds: youtubeVideoIds.slice(0, 6),
    youtubeEmbedUrl: youtubeVideoId
      ? `https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&playsinline=1`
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

function parseYouTubeDurationText(text: string): number | null {
  const parts = text.split(':').map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export async function resolveFullAudioCandidates(
  title: string,
  artist: string,
): Promise<{ videoIds: string[]; durationSec: number | null }> {
  const cleanTitle = cleanSpaces(
    title
      .replace(/\((?:feat\.?|ft\.?|with|from|official|remastered|deluxe)[^)]*\)/gi, '')
      .replace(/\[[^\]]*\]/g, ''),
  ) || cleanSpaces(title);
  const primaryArtist = cleanSpaces(artist.split(',')[0] || artist);
  const cacheKey = `${primaryArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
  const cached = fullAudioCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { videoIds: cached.videoIds, durationSec: cached.durationSec };
  }

  // Query both "official audio" (usually studio master / Topic channel) and "lyrics" (nearly always embeddable!)
  const [audioHtml, lyricsHtml] = await Promise.all([
    fetchTextWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${primaryArtist} ${cleanTitle} official audio`)}`,
      4800,
    ),
    fetchTextWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${primaryArtist} ${cleanTitle} lyrics audio`)}`,
      4500,
    ),
  ]);

  const seen = new Set<string>();
  const videoIds: string[] = [];
  let durationSec: number | null = null;

  const extractFromHtml = (html: string | null, limit: number) => {
    if (!html) return;
    let added = 0;
    const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null && added < limit) {
      const id = m[1];
      if (!seen.has(id)) {
        seen.add(id);
        videoIds.push(id);
        added++;
      }
    }
    if (!durationSec) {
      const durMatch = html.match(/"lengthText":\{"accessibility":\{[^}]+\},"simpleText":"(\d{1,2}:\d{2}(?::\d{2})?)"\}/);
      if (durMatch) {
        const parsed = parseYouTubeDurationText(durMatch[1]);
        if (parsed && parsed >= 60 && parsed <= 900) durationSec = parsed;
      }
    }
  };

  extractFromHtml(audioHtml, 3);
  extractFromHtml(lyricsHtml, 3);

  const result = { videoIds: videoIds.slice(0, 6), durationSec };
  fullAudioCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 60, ...result });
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

export async function searchItunesBackend(query: string, limit = 16, genreOverride?: string): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${Math.min(30, limit)}`;
  const data = await fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(url);
  if (!data?.results) return [];
  return data.results
    .map((item) => normalizeItunesTrack(item, genreOverride))
    .filter((t): t is Track => Boolean(t));
}

export async function searchDeezerBackend(query: string, limit = 16, genreOverride?: string): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${Math.min(30, limit)}`;
  const data = await fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(url);
  if (!data?.data) return [];
  return data.data
    .map((item) => normalizeDeezerTrack(item, genreOverride))
    .filter((t): t is Track => Boolean(t));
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
