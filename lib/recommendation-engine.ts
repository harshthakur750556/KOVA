import type { ListeningEvent, Track } from './types';

export interface UserTasteProfile {
  artistWeights: Record<string, number>;
  genreWeights: Record<string, number>;
  topArtists: string[];
  topGenres: string[];
  targetBpm: number;
  targetYear: number;
  excludedTrackIds: Set<string>;
  excludedSignatures: Set<string>;
}

export interface ScoredRecommendation {
  track: Track;
  score: number;
  reason: string;
}

export function normalizeTextKey(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/\(feat\.?[^)]*\)|\[feat\.?[^\]]*\]|feat\.?.*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function extractPrimaryArtistName(artist: string): string {
  const first = (artist || '').split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0] || artist || '';
  return first.trim();
}

export function buildTrackSignature(title: string, artist: string): string {
  return `${normalizeTextKey(extractPrimaryArtistName(artist))}::${normalizeTextKey(title)}`;
}

/**
 * Spotify-style multi-signal taste vector builder:
 * Combines active playlist tracks (highest contextual weight), recent listening history
 * (with exponential time-decay & listen-duration weighting), and liked library tracks.
 */
export function buildUserTasteProfile(params: {
  playlistTracks: Track[];
  listeningHistory?: ListeningEvent[];
  likedTracks?: Track[];
  excludeTrackIds?: string[];
  nowMs?: number;
}): UserTasteProfile {
  const {
    playlistTracks,
    listeningHistory = [],
    likedTracks = [],
    excludeTrackIds = [],
    nowMs = Date.now(),
  } = params;

  const artistWeights: Record<string, number> = {};
  const genreWeights: Record<string, number> = {};
  const excludedTrackIds = new Set<string>(excludeTrackIds);
  const excludedSignatures = new Set<string>();

  let bpmWeightedSum = 0;
  let bpmWeightTotal = 0;
  let yearWeightedSum = 0;
  let yearWeightTotal = 0;

  const addSignal = (
    artistRaw: string,
    genreRaw: string | undefined,
    weight: number,
    bpm?: number,
    year?: number,
  ) => {
    const artist = normalizeTextKey(extractPrimaryArtistName(artistRaw));
    if (artist) {
      artistWeights[artist] = (artistWeights[artist] || 0) + weight;
    }
    const genre = normalizeTextKey(genreRaw || '');
    if (genre && genre !== 'music' && genre !== 'general' && genre !== 'studio') {
      genreWeights[genre] = (genreWeights[genre] || 0) + weight;
    }
    if (bpm && bpm >= 55 && bpm <= 210) {
      bpmWeightedSum += bpm * weight;
      bpmWeightTotal += weight;
    }
    if (year && year >= 1960 && year <= 2030) {
      yearWeightedSum += year * weight;
      yearWeightTotal += weight;
    }
  };

  // 1. Active playlist context (strongest signal for seamless continuation)
  for (const t of playlistTracks) {
    excludedTrackIds.add(t.id);
    excludedSignatures.add(buildTrackSignature(t.title, t.artist));
    addSignal(t.artist, t.genre, 3.0, t.bpm, t.year);
  }

  // 2. Liked songs in user library
  for (const t of likedTracks) {
    addSignal(t.artist, t.genre, 1.8, t.bpm, t.year);
  }

  // 3. Listening history with exponential recency decay (half-life = 14 days) + completion weight
  const halfLifeMs = 14 * 24 * 60 * 60 * 1000;
  for (const ev of listeningHistory) {
    const playedMs = Date.parse(ev.playedAt);
    const ageMs = Number.isFinite(playedMs) ? Math.max(0, nowMs - playedMs) : 0;
    const recencyFactor = Math.pow(0.5, ageMs / halfLifeMs);
    const completionBoost = Math.min(2.0, Math.max(0.4, (ev.durationListenedSec || 30) / 90));
    addSignal(ev.artist, ev.genre, 2.2 * recencyFactor * completionBoost);
  }

  const normalizeMap = (map: Record<string, number>): Record<string, number> => {
    const maxVal = Math.max(0, ...Object.values(map));
    if (maxVal <= 0) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(map)) {
      out[k] = Number((v / maxVal).toFixed(4));
    }
    return out;
  };

  const normArtists = normalizeMap(artistWeights);
  const normGenres = normalizeMap(genreWeights);

  const topArtists = Object.entries(normArtists)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k]) => k);

  const topGenres = Object.entries(normGenres)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);

  return {
    artistWeights: normArtists,
    genreWeights: normGenres,
    topArtists,
    topGenres,
    targetBpm: bpmWeightTotal > 0 ? Math.round(bpmWeightedSum / bpmWeightTotal) : 112,
    targetYear: yearWeightTotal > 0 ? Math.round(yearWeightedSum / yearWeightTotal) : new Date().getFullYear(),
    excludedTrackIds,
    excludedSignatures,
  };
}

/**
 * Computes Spotify-style taste match score for a candidate song outside the played playlist.
 */
export function scoreRecommendationCandidate(
  candidate: Track,
  profile: UserTasteProfile,
  relatedArtistSet: Set<string> = new Set(),
): ScoredRecommendation {
  const artistKey = normalizeTextKey(extractPrimaryArtistName(candidate.artist));
  const genreKey = normalizeTextKey(candidate.genre || '');

  // Component 1: Direct Artist Affinity (0..40)
  const directArtistScore = (profile.artistWeights[artistKey] || 0) * 40;

  // Component 2: Collaborative Related-Artist Graph Proximity (0..28)
  const relatedScore = !directArtistScore && relatedArtistSet.has(artistKey) ? 28 : 0;

  // Component 3: Genre & Style Vector Overlap (0..25)
  let genreScore = 0;
  if (genreKey) {
    if (profile.genreWeights[genreKey]) {
      genreScore = profile.genreWeights[genreKey] * 25;
    } else {
      for (const [g, w] of Object.entries(profile.genreWeights)) {
        if (genreKey.includes(g) || g.includes(genreKey)) {
          genreScore = Math.max(genreScore, w * 18);
        }
      }
    }
  }

  // Component 4: Tempo / Energy Continuity (Gaussian decay around target BPM, 0..15)
  const candBpm = candidate.bpm || 112;
  const bpmDiff = Math.abs(candBpm - profile.targetBpm);
  const bpmScore = 15 * Math.exp(-(bpmDiff * bpmDiff) / (2 * 24 * 24));

  // Component 5: Era Proximity (0..10)
  const candYear = candidate.year || profile.targetYear;
  const yearDiff = Math.abs(candYear - profile.targetYear);
  const eraScore = 10 * Math.exp(-yearDiff / 8);

  // Quality bonus: real remote cover art & real streamable metadata
  const qualityBonus = candidate.coverUrl && !candidate.coverUrl.startsWith('/covers/') ? 4 : 0;

  const totalScore = Number(
    (directArtistScore + relatedScore + genreScore + bpmScore + eraScore + qualityBonus).toFixed(2),
  );

  let reason = 'Matched to your taste';
  if (directArtistScore >= 16) {
    reason = `More from ${extractPrimaryArtistName(candidate.artist)}`;
  } else if (relatedScore > 0) {
    reason = `Similar vibe to your artists`;
  } else if (genreScore >= 14 && candidate.genre) {
    reason = `${candidate.genre} match`;
  } else if (bpmScore >= 11) {
    reason = `Seamless tempo flow (${candBpm} BPM)`;
  }

  return { track: candidate, score: totalScore, reason };
}

/**
 * Maximal Marginal Relevance (MMR) reranker:
 * 1) Strictly excludes every track already inside the played playlist (by ID AND normalized artist+title).
 * 2) Deduplicates candidates.
 * 3) Spreads artists so consecutive songs are diverse (Spotify Radio / Autoplay feel).
 */
export function rankSmartAutoplayQueue(params: {
  candidates: Track[];
  profile: UserTasteProfile;
  relatedArtistNames?: string[];
  limit?: number;
}): ScoredRecommendation[] {
  const { candidates, profile, relatedArtistNames = [], limit = 16 } = params;
  const relatedSet = new Set(relatedArtistNames.map((n) => normalizeTextKey(n)).filter(Boolean));

  const seenIds = new Set<string>();
  const seenSigs = new Set<string>();
  const scoredPool: ScoredRecommendation[] = [];

  for (const cand of candidates) {
    if (!cand || !cand.id || !cand.title) continue;
    const sig = buildTrackSignature(cand.title, cand.artist);
    // Hard exclusion: NEVER include songs that are part of the played playlist
    if (profile.excludedTrackIds.has(cand.id) || profile.excludedSignatures.has(sig)) continue;
    if (seenIds.has(cand.id) || seenSigs.has(sig)) continue;
    seenIds.add(cand.id);
    seenSigs.add(sig);

    scoredPool.push(scoreRecommendationCandidate(cand, profile, relatedSet));
  }

  // MMR greedy selection with artist diversity penalty
  const selected: ScoredRecommendation[] = [];
  const artistCounts = new Map<string, number>();
  const remaining = [...scoredPool];

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestEffective = -Infinity;
    const prevArtist =
      selected.length > 0
        ? normalizeTextKey(extractPrimaryArtistName(selected[selected.length - 1].track.artist))
        : '';

    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const aKey = normalizeTextKey(extractPrimaryArtistName(item.track.artist));
      const count = artistCounts.get(aKey) || 0;
      const backToBackPenalty = aKey && aKey === prevArtist ? 26 : 0;
      const repeatArtistPenalty = count * 16;
      const effective = item.score - backToBackPenalty - repeatArtistPenalty;

      if (effective > bestEffective) {
        bestEffective = effective;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    const chosenArtist = normalizeTextKey(extractPrimaryArtistName(chosen.track.artist));
    artistCounts.set(chosenArtist, (artistCounts.get(chosenArtist) || 0) + 1);
    selected.push(chosen);
  }

  return selected;
}
