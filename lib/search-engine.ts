import type { ArtistProfile, LiveAlbumCard, Track } from './types';

export type SearchMode = 'all' | 'songs' | 'artists' | 'albums';

/**
 * Normalizes a string for robust music search comparison:
 * strips accents, punctuation, featured/remaster/parenthetical tags, and collapses whitespace.
 */
export function normalizeSearchText(raw: string): string {
  return (raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|with|official[^)]*|remaster(?:ed)?|deluxe|explicit|radio edit|single version|audio|lyric video)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenize(norm: string): string[] {
  return norm.split(/\s+/).filter(Boolean);
}

/**
 * Scores a track's relevance to a search query with strict mode awareness:
 * - In `songs` mode: heavily prioritizes song TITLE matches (exact, prefix, full phrase, word overlap).
 *   Tracks that ONLY match the artist name and NOT the song title get a heavy penalty so selecting
 *   "Songs" never buries real song-name matches under unrelated tracks by a matching artist.
 * - In `all` mode: prioritizes song title matches first, while still allowing strong artist/combined matches.
 */
export function scoreSongSearchRelevance(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'durationSec'>,
  rawQuery: string,
  mode: SearchMode = 'all',
): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 0;

  const title = normalizeSearchText(track.title);
  const artist = normalizeSearchText(track.artist);
  const album = normalizeSearchText(track.album);
  const combined = `${title} ${artist}`.trim();

  const qTokens = tokenize(q);
  const titleTokens = new Set(tokenize(title));
  const artistTokens = new Set(tokenize(artist));

  let titleScore = 0;
  let artistScore = 0;

  // Title matching tiers
  if (title === q) {
    titleScore = 220;
  } else if (title.startsWith(`${q} `) || title.startsWith(q)) {
    titleScore = 165;
  } else if (title.includes(` ${q} `) || title.endsWith(` ${q}`)) {
    titleScore = 140;
  } else if (title.includes(q)) {
    titleScore = 115;
  } else if (qTokens.length > 0) {
    let matchedTitleTokens = 0;
    let prefixTitleTokens = 0;
    for (const qt of qTokens) {
      if (titleTokens.has(qt)) {
        matchedTitleTokens++;
      } else if (qt.length >= 2 && Array.from(titleTokens).some((tt) => tt.startsWith(qt))) {
        prefixTitleTokens++;
      }
    }
    const coverage = (matchedTitleTokens + prefixTitleTokens * 0.7) / qTokens.length;
    if (matchedTitleTokens === qTokens.length) {
      titleScore = 128;
    } else if (coverage >= 0.75) {
      titleScore = 88;
    } else if (coverage >= 0.5) {
      titleScore = 54;
    } else if (coverage > 0) {
      titleScore = Math.round(coverage * 34);
    }
  }

  // Artist matching tiers
  if (artist === q) {
    artistScore = 110;
  } else if (artist.startsWith(q)) {
    artistScore = 78;
  } else if (artist.includes(q)) {
    artistScore = 52;
  } else if (qTokens.length > 0) {
    let matchedArtistTokens = 0;
    for (const qt of qTokens) {
      if (artistTokens.has(qt)) matchedArtistTokens++;
    }
    if (matchedArtistTokens > 0) {
      artistScore = Math.round((matchedArtistTokens / qTokens.length) * 44);
    }
  }

  // Combined "Song Artist" query (e.g. "blinding lights weeknd" or "starboy daft punk")
  let combinedBonus = 0;
  if (qTokens.length >= 2 && titleScore > 0 && artistScore > 0) {
    const allTokensInCombined = qTokens.every(
      (qt) =>
        titleTokens.has(qt) ||
        artistTokens.has(qt) ||
        combined.includes(qt),
    );
    if (allTokensInCombined) {
      combinedBonus = 95;
    }
  }

  // Subtle album boost only in 'all' mode (never in 'songs' mode, otherwise cover singles outrank studio album originals)
  const albumBonus = mode !== 'songs' && album && album.includes(q) ? 16 : 0;

  // Prefer genuine full-length tracks over suspiciously short clips/skits (< 65s)
  const durationAdj =
    track.durationSec && track.durationSec > 0 && track.durationSec < 65
      ? -45
      : track.durationSec && track.durationSec >= 120 && track.durationSec <= 420
        ? 8
        : 0;

  // Penalize karaoke / slowed / reverb / Kidz Bop / tribute knockoffs unless explicitly requested
  const rawLower = `${track.title} ${track.artist}`.toLowerCase();
  const qLower = rawQuery.toLowerCase();
  const noisePenalty =
    /(karaoke|instrumental|tribute|8d audio|slowed\s*\+?\s*reverb|sped up|nightcore|ringtone|lullaby|piano cover|acoustic cover|music box|kidz bop|kids bop|parody|8-bit|vitamin string)/i.test(
      rawLower,
    ) && !/(karaoke|instrumental|slowed|reverb|sped up|nightcore|cover|piano|kidz|bop|lullaby)/i.test(qLower)
      ? -85
      : 0;

  if (mode === 'artists') {
    // In Artists mode: credited artist match is strictly required!
    // Never surface songs whose title merely contains the artist name when the artist didn't make them.
    if (artistScore === 0) {
      return 0;
    }
    return artistScore * 1.65 + Math.round(titleScore * 0.1) + durationAdj + noisePenalty;
  }

  if (mode === 'songs') {
    // In Songs mode: song title match is king!
    // If the song title did NOT match at all (only the artist matched), keep score very low
    // so real song-name matches ALWAYS rank strictly above artist-only results.
    if (titleScore === 0) {
      return Math.max(0, Math.round(artistScore * 0.12) + albumBonus + durationAdj + noisePenalty);
    }
    return titleScore * 1.45 + combinedBonus + Math.round(artistScore * 0.25) + albumBonus + durationAdj + noisePenalty;
  }

  // In 'all' mode: still favor exact/strong song title matches, while keeping strong artist hits useful
  return titleScore * 1.2 + combinedBonus + Math.round(artistScore * 0.75) + albumBonus + durationAdj + noisePenalty;
}

/**
 * Deduplicates and ranks tracks according to the active search mode.
 * When `mode === 'songs'` and strong song-title matches exist, excludes pure artist-only noise.
 * When `mode === 'artists'`, strictly excludes tracks whose credited artist does not match the query.
 */
export function rankSearchTracks(
  tracks: Track[],
  rawQuery: string,
  mode: SearchMode = 'all',
  limit = 32,
): Track[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return tracks.slice(0, limit);

  // Dedupe by canonical artist::title while keeping the better-scored / higher-quality entry
  const scored = tracks
    .map((track, idx) => ({
      track,
      score: scoreSongSearchRelevance(track, rawQuery, mode),
      titleHit: hasTitleMatch(track.title, rawQuery),
      idx,
    }))
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  const hasEnoughTitleHits =
    mode === 'songs' && scored.filter((item) => item.titleHit && item.score >= 50).length >= 3;

  const deduped: Track[] = [];
  const seenKey = new Set<string>();
  const seenId = new Set<string>();

  for (const item of scored) {
    if (hasEnoughTitleHits && !item.titleHit) continue;
    if ((mode === 'songs' || mode === 'artists') && item.score <= 0) continue;

    const key = `${normalizeSearchText(item.track.artist).split(' ')[0] || ''}::${normalizeSearchText(item.track.title)}`;
    if (seenId.has(item.track.id) || (key !== '::' && seenKey.has(key))) continue;
    seenId.add(item.track.id);
    if (key !== '::') seenKey.add(key);
    deduped.push(item.track);
    if (deduped.length >= limit) break;
  }

  return deduped;
}

function hasTitleMatch(title: string, rawQuery: string): boolean {
  const q = normalizeSearchText(rawQuery);
  const t = normalizeSearchText(title);
  if (!q || !t) return false;
  if (t === q || t.includes(q)) return true;
  const qTokens = tokenize(q);
  const tTokens = tokenize(t);
  if (qTokens.length === 0) return false;
  const matched = qTokens.filter((qt) =>
    tTokens.some((tt) => tt === qt || (qt.length >= 2 && tt.startsWith(qt))),
  ).length;
  return matched / qTokens.length >= 0.5;
}

export function rankSearchArtists(
  artists: ArtistProfile[],
  rawQuery: string,
  limit = 16,
): ArtistProfile[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return artists.slice(0, limit);
  const qTokens = tokenize(q);

  const scored = artists
    .map((artist, idx) => {
      const name = normalizeSearchText(artist.name);
      let score = 0;
      if (name === q) score = 250;
      else if (name.startsWith(`${q} `) || name.startsWith(q)) score = 180;
      else if (name.includes(q)) score = 135;
      else if (qTokens.length > 0) {
        const nTokens = new Set(tokenize(name));
        const hits = qTokens.filter((t) => nTokens.has(t)).length;
        score = Math.round((hits / qTokens.length) * 100);
      }
      if (artist.fansCount && artist.fansCount > 0) {
        score += Math.min(25, Math.log10(artist.fansCount + 1) * 3.5);
      }
      return { artist, score, idx };
    })
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  const seen = new Set<string>();
  const out: ArtistProfile[] = [];
  for (const item of scored) {
    const key = normalizeSearchText(item.artist.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item.artist);
    if (out.length >= limit) break;
  }
  return out;
}

export function rankSearchAlbums(
  albums: LiveAlbumCard[],
  rawQuery: string,
  limit = 16,
): LiveAlbumCard[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return albums.slice(0, limit);
  const qTokens = tokenize(q);

  const scored = albums
    .map((album, idx) => {
      const title = normalizeSearchText(album.title);
      const artist = normalizeSearchText(album.artist);
      let score = 0;
      if (title === q) score = 220;
      else if (title.startsWith(q)) score = 165;
      else if (title.includes(q)) score = 125;
      else if (qTokens.length > 0) {
        const tTokens = new Set(tokenize(title));
        const hits = qTokens.filter((t) => tTokens.has(t)).length;
        score = Math.round((hits / qTokens.length) * 90);
      }
      if (artist === q) score += 60;
      else if (artist.includes(q)) score += 30;
      return { album, score, idx };
    })
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  const seen = new Set<string>();
  const out: LiveAlbumCard[] = [];
  for (const item of scored) {
    const key = `${normalizeSearchText(item.album.artist)}::${normalizeSearchText(item.album.title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.album);
    if (out.length >= limit) break;
  }
  return out;
}
