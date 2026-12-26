import type {
  ArtistPageData,
  ArtistProfile,
  DiscoverGenreTab,
  LiveAlbumCard,
  RankedArtistEntry,
  Track,
} from './types';

const AUDIUS_NODES = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
];

const SAAVN_SEARCH_API = 'https://saavn.sumit.co/api/search/songs';

const LRCLIB_BASE = 'https://lrclib.net/api';
import { isKnownPreviewClipUrl } from './sources-config';
import { parseLrc, parsePlainLyrics } from './lyrics-engine';

const GITHUB_RELEASES_API = 'https://api.github.com/repos/harshthakur750556/KOVA/releases/latest';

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
  release_date?: string;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
  user?: { id?: string; name?: string; handle?: string; profile_picture?: { '480x480'?: string } };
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
    raw.stream?.url || `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=KOVA`;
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

async function fetchItunesJsonp(term: string, limit = 15): Promise<Track[]> {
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

    const scriptEl = document.createElement('script');
    scriptEl.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&callback=${cbName}`;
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

  const q = `${title} ${artist}`.trim();
  // Try CORS-enabled JioSaavn API directly for native <audio> background & offline streams
  const saavnJson = (await fetchJsonDirect(
    `${SAAVN_SEARCH_API}?query=${encodeURIComponent(q)}&limit=6`,
    nativeFetch,
    3800,
  )) as {
    data?: {
      results?: Array<{
        name?: string;
        duration?: number | string;
        artists?: { primary?: Array<{ name?: string }> };
        downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
      }>;
    };
  } | null;
  const saavnResults = Array.isArray(saavnJson?.data?.results) ? saavnJson!.data!.results! : [];
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normArtist = artist.split(',')[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const item of saavnResults) {
    const itemTitle = String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const itemArtist = (item.artists?.primary || [])
      .map((a) => String(a.name || '').toLowerCase())
      .join(' ');
    const dur = Number(item.duration || 0);
    if (!itemTitle || dur < 65) continue;
    const titleHit = itemTitle === normTitle || itemTitle.includes(normTitle) || normTitle.includes(itemTitle);
    const artistHit = !normArtist || itemArtist.includes(normArtist);
    if (!titleHit || !artistHit) continue;
    const dls = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
    const pick =
      dls.find((d) => d.quality === '320kbps') ||
      dls.find((d) => d.quality === '160kbps') ||
      dls[dls.length - 1];
    const url = (pick?.url || pick?.link || '').replace(/^http:\/\//i, 'https://');
    if (url.startsWith('https://') && !isKnownPreviewClipUrl(url)) {
      directCandidates.push({
        url,
        sourceId: 'jiosaavn',
        sourceLabel: `JioSaavn ${pick?.quality || 'HD'}`,
      });
      break;
    }
  }

  const audiusHits = await fetchAudiusSearch(q, 5, nativeFetch);
  for (const hit of audiusHits.slice(0, 2)) {
    if (hit.directFullAudioUrl && !isKnownPreviewClipUrl(hit.directFullAudioUrl)) {
      directCandidates.push({
        url: hit.directFullAudioUrl,
        sourceId: 'audius',
        sourceLabel: 'Audius Direct',
      });
    }
  }

  for (const base of PIPED_INSTANCES) {
    const searchJson = (await fetchJsonDirect(
      `${base}/search?q=${encodeURIComponent(`${title} ${artist} audio`)}&filter=music_songs`,
      nativeFetch,
      3600,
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
      const streamJson = (await fetchJsonDirect(`${base}/streams/${encodeURIComponent(firstId)}`, nativeFetch, 3600)) as {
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
    if (!q) {
      return makeJsonResponse({ ok: true, songs: [], artists: [], albums: [], tracks: [] });
    }
    const [audiusSongs, itunesSongs] = await Promise.all([
      fetchAudiusSearch(q, 16, nativeFetch),
      fetchItunesJsonp(q, 16),
    ]);
    const songs = [...itunesSongs, ...audiusSongs].slice(0, 28);
    const { topArtists, featuredAlbums } = summarizeArtistsAndAlbums(songs);
    return makeJsonResponse({
      ok: true,
      songs,
      tracks: songs,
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
    const name = (parsed.searchParams.get('name') || 'Independent Artist').trim();
    const songs = await fetchItunesJsonp(name, 14);
    const audius = songs.length === 0 ? await fetchAudiusSearch(name, 12, nativeFetch) : [];
    const topTracks = songs.length > 0 ? songs : audius;
    const { featuredAlbums } = summarizeArtistsAndAlbums(topTracks);
    const page: ArtistPageData = {
      artist: {
        id: `artist_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name,
        imageUrl: topTracks[0]?.coverUrl || '/pwa-512x512.png',
        genre: topTracks[0]?.genre || 'Music',
        source: 'itunes',
        topTracks,
      },
      latestReleases: topTracks.slice(0, 6),
      topTracks,
      albums: featuredAlbums,
      relatedArtists: [],
      sources: ['Client Direct'],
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
