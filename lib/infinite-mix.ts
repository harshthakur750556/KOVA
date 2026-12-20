import type { ListeningEvent, Track } from './types';
import { getTrackDedupeKey, mergeUniqueTracks } from './queue-engine';

export type InfiniteMixMode = 'remix' | 'mix';

export interface HomeMixCard {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tags: string[];
  seedQuery: string;
  mode: InfiniteMixMode;
  accentHex: string;
  coverUrl: string;
  seedTracks: Track[];
}

export const INFINITE_REMIX_QUERIES: string[] = [
  'club remix electronic hits',
  'pop dance remix',
  'synthwave retrowave remix',
  'deep house vocal remix',
  'lofi hip hop remix chill',
  'r&b remix edit',
  'future bass melodic remix',
  'afrobeats dance remix',
  'indie electronic remix',
  'nu disco funk remix',
  'hip hop remix hits',
  'uk garage house mix',
  'latin reggaeton remix',
  'phonk drift remix',
  'acoustic stripped version',
  'drum and bass liquid remix',
  'chillout downtempo mix',
  'festival edm remix',
];

export const INFINITE_DISCOVERY_QUERIES: string[] = [
  'top pop hits 2025',
  'indie alternative essentials',
  'hip hop rap trending',
  'electronic dance energy',
  'r&b soul smooth',
  'chill lo-fi focus beats',
  'rock anthems modern',
  'latin global hits',
  'afrobeats vibes',
  'k-pop global chart',
  'synthwave night drive',
  'acoustic indie folk',
  'bollywood modern hits',
  'jazz fusion instrumental',
];

export function buildRecentlyPlayedTracks(
  events: ListeningEvent[],
  catalog: Track[],
  limit = 16,
): Track[] {
  if (!events.length) return [];

  const catalogById = new Map<string, Track>();
  const catalogByKey = new Map<string, Track>();
  for (const track of catalog) {
    catalogById.set(track.id, track);
    catalogByKey.set(getTrackDedupeKey(track), track);
  }

  const sorted = [...events].sort(
    (a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime(),
  );

  const seen = new Set<string>();
  const result: Track[] = [];

  for (const ev of sorted) {
    const key = getTrackDedupeKey({ title: ev.title, artist: ev.artist });
    if (seen.has(ev.trackId) || seen.has(key)) continue;

    const match = catalogById.get(ev.trackId) || catalogByKey.get(key);
    if (match) {
      seen.add(match.id);
      seen.add(getTrackDedupeKey(match));
      result.push(match);
    } else if (ev.title && ev.artist) {
      seen.add(ev.trackId);
      seen.add(key);
      result.push({
        id: ev.trackId,
        title: ev.title,
        artist: ev.artist,
        album: ev.album || 'Recently Played',
        year: new Date(ev.playedAt).getFullYear() || 2025,
        durationSec: Math.max(120, Math.round(ev.durationListenedSec || 210)),
        codec: ev.codec || 'FLAC',
        bitDepth: 24,
        sampleRateKhz: 96,
        fileSizeBytes: 12_000_000,
        coverUrl: ev.coverUrl || '/covers/solstice-drift.jpg',
        source: 'backend',
        genre: ev.genre || 'Pop',
        synthPreset: 'chrome',
        addedAt: ev.playedAt,
      });
    }

    if (result.length >= limit) break;
  }

  return result;
}

const CHILL_GENRE_RE =
  /lofi|lo-fi|chill|ambient|acoustic|folk|indie|soul|r&b|rnb|jazz|ballad|downtempo|sleep|focus|piano|soft|synthwave|dream/i;
const ENERGY_GENRE_RE =
  /edm|dance|house|electronic|club|remix|techno|trap|hip[- ]?hop|rap|rock|metal|phonk|afro|latin|reggaeton|drum|bass|festival|workout|pop|punk/i;
const IGNORED_GENRE_RE = /^(unknown|various|various artists|xenosong|music|other|playlist)$/i;

function getPrimaryArtist(track: { artist?: string } | null | undefined): string {
  return (track?.artist || '').split(/[,&]|feat\.?|ft\.?/i)[0]?.trim() || '';
}

function normKey(value: string | undefined | null): string {
  return (value || '').trim().toLowerCase();
}

export function buildHomeMixes(params: {
  trending: Track[];
  latest: Track[];
  library: Track[];
  recent: Track[];
  events?: ListeningEvent[];
  likedTracks?: Track[];
  perMixOverrides?: Record<string, Track[]>;
}): HomeMixCard[] {
  const likedFromLib = params.library.filter((t) => t.liked);
  const liked = mergeUniqueTracks(params.likedTracks || [], likedFromLib);
  const events = params.events || [];
  const overrides = params.perMixOverrides || {};
  const pool = mergeUniqueTracks(
    liked,
    params.recent,
    params.library,
    params.trending,
    params.latest,
  );

  // Build real user taste profile (artists, genres, play counts, recency, likes)
  const artistScore = new Map<string, number>();
  const genreScore = new Map<string, number>();
  const trackPlayCount = new Map<string, number>();
  const artistDisplay = new Map<string, string>();
  const genreDisplay = new Map<string, string>();

  const bump = (
    map: Map<string, number>,
    displayMap: Map<string, string>,
    raw: string,
    weight: number,
    ignorePlaylistPlaceholder = false,
  ) => {
    const clean = raw.trim();
    const key = normKey(clean);
    if (!key || key === 'unknown' || key === 'various artists') return;
    if (ignorePlaylistPlaceholder && IGNORED_GENRE_RE.test(key)) return;
    map.set(key, (map.get(key) || 0) + weight);
    if (!displayMap.has(key)) displayMap.set(key, clean);
  };

  const nowMs = Date.now();
  for (const ev of events) {
    const artist = getPrimaryArtist(ev);
    const playedMs = new Date(ev.playedAt).getTime();
    const ageDays = Number.isFinite(playedMs) ? Math.max(0, (nowMs - playedMs) / 86_400_000) : 30;
    const recency = 1 + Math.max(0, 1 - ageDays / 30) * 1.4;
    const durBoost = ev.durationListenedSec >= 90 ? 1.25 : 0.7;
    const weight = recency * durBoost;
    if (artist) bump(artistScore, artistDisplay, artist, weight * 1.6);
    if (ev.genre) bump(genreScore, genreDisplay, ev.genre, weight * 1.1, true);
    const tKey = getTrackDedupeKey({ title: ev.title, artist: ev.artist });
    trackPlayCount.set(tKey, (trackPlayCount.get(tKey) || 0) + 1);
  }

  params.recent.forEach((t, idx) => {
    const w = Math.max(0.6, 2.2 - idx * 0.14);
    const artist = getPrimaryArtist(t);
    if (artist) bump(artistScore, artistDisplay, artist, w * 1.3);
    if (t.genre) bump(genreScore, genreDisplay, t.genre, w * 0.9, true);
  });

  for (const t of liked) {
    const artist = getPrimaryArtist(t);
    if (artist) bump(artistScore, artistDisplay, artist, 3.6);
    if (t.genre) bump(genreScore, genreDisplay, t.genre, 2.2, true);
  }

  if (artistScore.size < 3) {
    for (const t of params.library.slice(0, 24)) {
      const artist = getPrimaryArtist(t);
      if (artist) bump(artistScore, artistDisplay, artist, 0.75);
      if (t.genre) bump(genreScore, genreDisplay, t.genre, 0.45, true);
    }
  }

  const topArtists = Array.from(artistScore.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => artistDisplay.get(key) || key);
  const topGenres = Array.from(genreScore.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => genreDisplay.get(key) || key);

  const hasPersonalTaste = artistScore.size > 0 || liked.length > 0 || events.length > 0;
  const primaryArtist =
    topArtists[0] || getPrimaryArtist(params.trending[0]) || 'Your Favorites';
  const secondArtist =
    topArtists[1] ||
    getPrimaryArtist(
      params.trending.find((t) => normKey(getPrimaryArtist(t)) !== normKey(primaryArtist)),
    ) ||
    primaryArtist;
  const thirdArtist =
    topArtists[2] ||
    getPrimaryArtist(
      pool.find(
        (t) =>
          normKey(getPrimaryArtist(t)) !== normKey(primaryArtist) &&
          normKey(getPrimaryArtist(t)) !== normKey(secondArtist),
      ),
    ) ||
    secondArtist;
  const primaryGenre = topGenres[0] || '';
  const secondaryGenre = topGenres[1] || '';
  const likedKeys = new Set(liked.map((t) => getTrackDedupeKey(t)));
  const recentKeys = new Set(params.recent.map((t) => getTrackDedupeKey(t)));
  const latestIds = new Set(params.latest.map((t) => t.id));

  const scoreTrackForTaste = (t: Track): number => {
    const artistKey = normKey(getPrimaryArtist(t));
    const genreKey = normKey(t.genre);
    const tKey = getTrackDedupeKey(t);
    return (
      (artistScore.get(artistKey) || 0) * 1.45 +
      (genreScore.get(genreKey) || 0) * 1.0 +
      (likedKeys.has(tKey) ? 4.2 : 0) +
      Math.min(5, trackPlayCount.get(tKey) || 0) * 1.1 +
      (recentKeys.has(tKey) ? 1.5 : 0)
    );
  };

  // Disjoint cross-mix allocator: each mix claims distinct tracks first so mixes feel genuinely
  // different from one another (zero overlap on rich catalogs), while still falling back gracefully
  // on tiny pools so NO mix is ever empty.
  const globallyClaimedKeys = new Set<string>();
  const MIX_TARGET_SIZE = 18;

  const allocateDistinctMix = (
    mixId: string,
    candidates: Track[],
    scorer: (t: Track, idx: number) => number,
    options?: {
      limit?: number;
      allowReclaiming?: boolean;
      claimTracks?: boolean;
    },
  ): Track[] => {
    const limit = options?.limit ?? MIX_TARGET_SIZE;
    const allowReclaiming = options?.allowReclaiming ?? true;
    const claimTracks = options?.claimTracks ?? true;
    const overrideList = mergeUniqueTracks(overrides[mixId] || []);

    const unique = mergeUniqueTracks(candidates);
    const scored = unique
      .map((track, idx) => ({
        track,
        score: scorer(track, idx),
        key: getTrackDedupeKey(track),
      }))
      .sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title));

    const unclaimed = scored.filter((item) => !globallyClaimedKeys.has(item.key));
    const alreadyClaimed = scored.filter((item) => globallyClaimedKeys.has(item.key));

    const pickWithArtistSpread = (items: typeof scored, targetCount: number, existing: Track[]): Track[] => {
      const picked: Track[] = [...existing];
      const existingKeys = new Set(existing.map((t) => getTrackDedupeKey(t)));
      const artistCounts = new Map<string, number>();
      for (const t of existing) {
        const ak = normKey(getPrimaryArtist(t));
        artistCounts.set(ak, (artistCounts.get(ak) || 0) + 1);
      }

      const overflow: Track[] = [];
      for (const item of items) {
        if (picked.length >= targetCount) break;
        if (existingKeys.has(item.key)) continue;
        const aKey = normKey(getPrimaryArtist(item.track));
        const count = artistCounts.get(aKey) || 0;
        if (count < 2) {
          picked.push(item.track);
          existingKeys.add(item.key);
          artistCounts.set(aKey, count + 1);
        } else {
          overflow.push(item.track);
        }
      }

      for (const track of overflow) {
        if (picked.length >= targetCount) break;
        const key = getTrackDedupeKey(track);
        if (existingKeys.has(key)) continue;
        picked.push(track);
        existingKeys.add(key);
      }
      return picked;
    };

    // Prefer live cached per-mix enrichment tracks first, then fill with strictly unclaimed tracks
    let result = mergeUniqueTracks(overrideList).slice(0, limit);
    if (result.length < limit) {
      result = pickWithArtistSpread(unclaimed, limit, result);
    }
    // Only borrow from previously claimed tracks if the catalog pool is too small to fill the mix
    if (allowReclaiming && result.length < Math.min(limit, 8)) {
      result = pickWithArtistSpread(alreadyClaimed, Math.min(limit, Math.max(8, unique.length)), result);
    }
    // Guarantee non-empty fallback when pool has at least 1 track
    if (result.length === 0 && unique.length > 0) {
      result = unique.slice(0, Math.min(limit, unique.length));
    }

    if (claimTracks) {
      for (const t of result) {
        globallyClaimedKeys.add(getTrackDedupeKey(t));
      }
    }
    return result;
  };

  // Allocate specialty mood/genre mixes BEFORE generic Daily Mix so each mix keeps its signature songs
  const chillTracks = allocateDistinctMix(
    'chill-focus-mix',
    pool,
    (t, idx) => {
      const strongChill =
        /lofi|lo-fi|chill|ambient|acoustic|downtempo|sleep|focus|piano|soft/i.test(t.genre || '')
          ? 24
          : 0;
      const chillHit = CHILL_GENRE_RE.test(t.genre || '') ? 12 : 0;
      const calmTitle = /chill|acoustic|slow|night|lofi|stripped|soft|rain|moon|dream/i.test(
        t.title,
      )
        ? 6
        : 0;
      return strongChill + chillHit + calmTitle + Math.min(6, scoreTrackForTaste(t) * 0.25) - idx * 0.01;
    },
  );

  const energyTracks = allocateDistinctMix(
    'energy-remix-session',
    pool,
    (t, idx) => {
      const energyHit = ENERGY_GENRE_RE.test(t.genre || '') ? 20 : 0;
      const remixHit = /remix|edit|club|vip|bass|drop|dance|flip/i.test(t.title) ? 8 : 0;
      const secondBonus = normKey(getPrimaryArtist(t)) === normKey(secondArtist) ? 5 : 0;
      return energyHit + remixHit + secondBonus + Math.min(8, scoreTrackForTaste(t) * 0.25) - idx * 0.01;
    },
  );

  const freshPool = params.latest.length > 0 ? mergeUniqueTracks(params.latest, pool) : pool;
  const freshTracks = allocateDistinctMix(
    'new-wave-mix',
    freshPool,
    (t, idx) => {
      const isLatest = latestIds.has(t.id) ? 18 : 0;
      const yearBonus = t.year >= 2025 ? 4 : 0;
      return isLatest + yearBonus + Math.min(8, scoreTrackForTaste(t) * 0.35) - idx * 0.015;
    },
  );

  const remixTracks = allocateDistinctMix(
    'infinite-remix-radio',
    pool,
    (t, idx) => {
      const explicitRemix = /remix|edit|mix|flip|club|dance|rework|bootleg/i.test(t.title) ? 20 : 0;
      const isEnergy = ENERGY_GENRE_RE.test(t.genre || '') ? 10 : 0;
      const isTopArtist = topArtists
        .slice(0, 4)
        .some((a) => normKey(a) === normKey(getPrimaryArtist(t)))
        ? 4
        : 0;
      return explicitRemix + isEnergy + isTopArtist + Math.min(8, scoreTrackForTaste(t) * 0.3) - idx * 0.01;
    },
  );

  const dailyMixTracks = allocateDistinctMix(
    'daily-mix-1',
    pool,
    (t, idx) => {
      const aKey = normKey(getPrimaryArtist(t));
      const anchorBonus =
        aKey === normKey(primaryArtist) ? 10 : aKey === normKey(secondArtist) ? 5 : 0;
      return scoreTrackForTaste(t) + anchorBonus - idx * 0.01;
    },
  );

  // Favorites Radio anchors strictly on explicit likes & top replays (claims remaining or leads with #1 liked track)
  const favoritesPool =
    liked.length > 0 ? mergeUniqueTracks(liked, params.recent, params.library, pool) : pool;
  const favoritesTracks = allocateDistinctMix(
    'xeno-essential-mix',
    favoritesPool,
    (t, idx) => {
      const key = getTrackDedupeKey(t);
      const explicitLike = likedKeys.has(key) ? 18 : 0;
      const replays = Math.min(8, trackPlayCount.get(key) || 0) * 2.5;
      return explicitLike + replays + scoreTrackForTaste(t) * 0.8 - idx * 0.01;
    },
    { claimTracks: false },
  );

  const uniqueTopArtists = [primaryArtist, secondArtist, thirdArtist].filter(
    (a, i, arr) => Boolean(a) && arr.indexOf(a) === i,
  );
  const genreTag = primaryGenre || 'Curated';

  const mixes: Array<{
    id: string;
    title: string;
    subtitle: string;
    description: string;
    tags: string[];
    seedQuery: string;
    mode: InfiniteMixMode;
    accentHex: string;
    tracks: Track[];
  }> = [
    {
      id: 'infinite-remix-radio',
      title: 'Infinite Remixes',
      subtitle: hasPersonalTaste
        ? `Tailored club edits & flips around ${primaryArtist}${primaryGenre ? ` · ${primaryGenre}` : ''}`
        : 'Non-stop club edits, dance flips & continuous remixes',
      description: hasPersonalTaste
        ? `An endless stream of dance edits, club flips, and high-tempo remixes curated from your affinity for ${uniqueTopArtists.join(', ')}.`
        : 'A non-stop remix radio tuned for momentum, crisp grooves, and fresh club edits.',
      tags: ['Remix Radio', genreTag, 'Non-Stop'].filter(Boolean),
      seedQuery: `${primaryArtist} remix`,
      mode: 'remix',
      accentHex: '#e5531a',
      tracks: remixTracks,
    },
    {
      id: 'daily-mix-1',
      title: 'Daily Mix 1',
      subtitle: hasPersonalTaste
        ? `Built for you · ${uniqueTopArtists.slice(0, 2).join(', ')}`
        : `${primaryArtist} and similar favorites`,
      description: hasPersonalTaste
        ? `Your personalized everyday rotation anchored in ${uniqueTopArtists.join(', ')} with hand-picked matches you haven't overplayed yet.`
        : 'A fresh daily playlist blending top picks with closely matched discoveries.',
      tags: ['Daily Mix', primaryArtist, secondaryGenre || genreTag].filter(Boolean),
      seedQuery: `${primaryArtist} radio`,
      mode: 'mix',
      accentHex: '#ea580c',
      tracks: dailyMixTracks,
    },
    {
      id: 'new-wave-mix',
      title: 'Fresh Drops For You',
      subtitle: primaryGenre
        ? `New ${primaryGenre} & releases matched to your taste`
        : 'Latest releases tuned to your listening habits',
      description: primaryGenre
        ? `Brand-new ${primaryGenre} releases and recent chart movers filtered specifically against your listening history.`
        : 'Fresh releases and breakout tracks selected to match your listening profile.',
      tags: ['New Releases', genreTag, 'Discovery'].filter(Boolean),
      seedQuery: primaryGenre ? `new ${primaryGenre} releases 2026` : 'new music releases 2026',
      mode: 'mix',
      accentHex: '#059669',
      tracks: freshTracks,
    },
    {
      id: 'energy-remix-session',
      title: 'High-Energy Remixes',
      subtitle: hasPersonalTaste
        ? `Upbeat flips inspired by ${secondArtist} & your top plays`
        : 'Upbeat electronic flips & nonstop festival tempo',
      description: `Fast-paced electronic cuts, bass edits, and upbeat anthems engineered to keep your energy high.`,
      tags: ['High Energy', 'Workout', 'Dance'].filter(Boolean),
      seedQuery: `${secondArtist} dance remix`,
      mode: 'remix',
      accentHex: '#e11d48',
      tracks: energyTracks,
    },
    {
      id: 'chill-focus-mix',
      title: 'Chill & Focus Mix',
      subtitle: hasPersonalTaste
        ? `Soft acoustics, lo-fi & late-night vibes near ${thirdArtist}`
        : 'Smooth lo-fi, indie synth & late-night acoustics',
      description: 'Mellow lo-fi textures, warm acoustics, and calm downtempo songs designed for focus and late-night sessions.',
      tags: ['Chill', 'Focus', 'Lo-Fi'].filter(Boolean),
      seedQuery: primaryGenre ? `${primaryGenre} chill mix` : 'lofi chill indie electronic mix',
      mode: 'mix',
      accentHex: '#4f46e5',
      tracks: chillTracks,
    },
    {
      id: 'xeno-essential-mix',
      title: liked.length > 0 ? 'Liked & Favorites Radio' : 'Library Radio',
      subtitle:
        liked.length > 0
          ? `Your ${liked.length} liked songs blended with matching discoveries`
          : 'Infinite flow inspired by your saved playlists',
      description:
        liked.length > 0
          ? `Built around the ${liked.length} songs you hearted, paired with closely matched recommendations and your most replayed gems.`
          : 'An endless radio session inspired directly by the artists and mood of your saved library.',
      tags: [liked.length > 0 ? 'Favorites' : 'Library', 'Personal Radio', genreTag].filter(Boolean),
      seedQuery: `${primaryArtist} top songs mix`,
      mode: 'mix',
      accentHex: '#d97706',
      tracks: favoritesTracks,
    },
  ];

  return mixes.map((m) => ({
    id: m.id,
    title: m.title,
    subtitle: m.subtitle,
    description: m.description,
    tags: m.tags,
    seedQuery: m.seedQuery,
    mode: m.mode,
    accentHex: m.accentHex,
    coverUrl: m.tracks[0]?.coverUrl || '/covers/solstice-drift.jpg',
    seedTracks: m.tracks,
  }));
}

export function shouldPrefetchInfiniteQueue(params: {
  queueLength: number;
  currentIndex: number;
  threshold?: number;
}): boolean {
  const threshold = params.threshold ?? 4;
  if (params.queueLength <= 0) return true;
  if (params.currentIndex < 0) return params.queueLength <= threshold;
  const remaining = params.queueLength - 1 - params.currentIndex;
  return remaining <= threshold;
}

export function pickNextInfiniteBatchQuery(params: {
  step: number;
  mode: InfiniteMixMode;
  recentArtists: string[];
  currentTrack?: Track | null;
}): { query: string; artistSeed?: string; offset: number } {
  const cleanArtists = Array.from(
    new Set(
      [
        params.currentTrack?.artist?.split(',')[0]?.trim(),
        ...params.recentArtists.map((a) => a.split(',')[0]?.trim()),
      ].filter((a): a is string => Boolean(a && a.length >= 2)),
    ),
  );

  const step = Math.max(0, Math.floor(params.step));
  const table = params.mode === 'remix' ? INFINITE_REMIX_QUERIES : INFINITE_DISCOVERY_QUERIES;

  if (cleanArtists.length > 0 && step % 2 === 0) {
    const artist = cleanArtists[Math.floor(step / 2) % cleanArtists.length];
    const suffix = params.mode === 'remix' ? 'remix' : 'hits';
    const cycle = Math.floor(step / (cleanArtists.length * 2));
    return {
      query: `${artist} ${suffix}`,
      artistSeed: artist,
      offset: (cycle % 4) * 16,
    };
  }

  const queryIdx = step % table.length;
  const cycle = Math.floor(step / table.length);
  return {
    query: table[queryIdx],
    artistSeed: cleanArtists[step % Math.max(1, cleanArtists.length)],
    offset: (cycle % 4) * 16,
  };
}

export function appendUniqueInfiniteTracks(
  existing: Track[],
  incoming: Track[],
  maxBuffer = 240,
): { queue: Track[]; addedCount: number } {
  const merged = mergeUniqueTracks(existing, incoming);
  const addedCount = Math.max(0, merged.length - existing.length);
  const capped = merged.length > maxBuffer ? merged.slice(merged.length - maxBuffer) : merged;
  return { queue: capped, addedCount };
}
