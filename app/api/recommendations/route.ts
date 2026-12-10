import { NextRequest, NextResponse } from 'next/server';
import type { ListeningEvent, Track } from '@/lib/types';
import { buildUserTasteProfile, rankSmartAutoplayQueue } from '@/lib/recommendation-engine';
import { getTrackDedupeKey, mergeUniqueTracks } from '@/lib/queue-engine';
import {
  fetchDiscoverFeed,
  fetchRecommendationCandidates,
  searchRealMusicBackend,
} from '@/lib/music-backend';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      playlistTracks?: Track[];
      listeningHistory?: ListeningEvent[];
      likedTracks?: Track[];
      excludeTrackIds?: string[];
      excludeKeys?: string[];
      mode?: 'autoplay' | 'remix' | 'mix';
      seedQuery?: string;
      offset?: number;
      limit?: number;
    };

    const playlistTracks = Array.isArray(body.playlistTracks) ? body.playlistTracks : [];
    const listeningHistory = Array.isArray(body.listeningHistory) ? body.listeningHistory : [];
    const likedTracks = Array.isArray(body.likedTracks) ? body.likedTracks : [];
    const excludeTrackIds = Array.isArray(body.excludeTrackIds) ? body.excludeTrackIds : [];
    const excludeKeys = new Set<string>(
      Array.isArray(body.excludeKeys) ? body.excludeKeys.map(String) : [],
    );
    const excludeIdSet = new Set<string>(excludeTrackIds);
    const mode = body.mode === 'remix' || body.mode === 'mix' ? body.mode : 'autoplay';
    const seedQuery = typeof body.seedQuery === 'string' ? body.seedQuery.trim().slice(0, 120) : '';
    const offset = Math.max(0, Math.min(200, Number(body.offset) || 0));
    const limit = Math.min(25, Math.max(6, Number(body.limit) || 16));

    const profile = buildUserTasteProfile({
      playlistTracks,
      listeningHistory,
      likedTracks,
      excludeTrackIds,
    });

    const reasons: Record<string, string> = {};

    // Infinite Remix & Seeded Mix Mode: blend direct remix/query catalog searches + taste candidates + discover fallback
    if (mode === 'remix' || seedQuery) {
      const effectiveQuery =
        seedQuery ||
        (profile.topArtists[0] ? `${profile.topArtists[0]} remix` : 'club electronic dance remix');

      const [queryResults, tasteData] = await Promise.all([
        searchRealMusicBackend(effectiveQuery, limit + 10).catch(() => [] as Track[]),
        fetchRecommendationCandidates({
          topArtists: profile.topArtists,
          topGenres: profile.topGenres,
        }).catch(() => ({ candidates: [] as Track[], relatedArtistNames: new Set<string>() })),
      ]);

      let combined = mergeUniqueTracks(queryResults, tasteData.candidates).filter(
        (t) => !excludeIdSet.has(t.id) && !excludeKeys.has(getTrackDedupeKey(t)),
      );

      // Guarantee non-empty infinite stream by falling back to fresh Discover feed if query/exclusions were tight
      if (combined.length < Math.min(8, limit)) {
        const discoverFallback = await fetchDiscoverFeed({
          genreId: '0',
          genreLabel: mode === 'remix' ? 'Electronic Dance' : 'Global Top',
          vibeQuery: effectiveQuery,
          offset,
          limit: 20,
        }).catch(() => ({ tracks: [] as Track[] }));

        combined = mergeUniqueTracks(combined, discoverFallback.tracks).filter(
          (t) => !excludeIdSet.has(t.id) && !excludeKeys.has(getTrackDedupeKey(t)),
        );
      }

      // If still low (deep session), relax excludeKeys to guarantee continuous playback without ever stalling
      if (combined.length === 0) {
        combined = mergeUniqueTracks(queryResults, tasteData.candidates).filter(
          (t) => !excludeIdSet.has(t.id),
        );
      }

      const finalTracks = combined.slice(0, limit);
      for (const t of finalTracks) {
        reasons[t.id] =
          mode === 'remix'
            ? `Infinite Remix · ${effectiveQuery}`
            : `Continuous Mix · ${effectiveQuery}`;
      }

      return NextResponse.json({
        ok: true,
        mode,
        tracks: finalTracks,
        reasons,
        tasteSummary: {
          topArtists: profile.topArtists.slice(0, 4),
          topGenres: profile.topGenres.slice(0, 3),
          targetBpm: profile.targetBpm,
        },
      });
    }

    // Standard Smart Autoplay ranking
    const { candidates, relatedArtistNames } = await fetchRecommendationCandidates({
      topArtists: profile.topArtists,
      topGenres: profile.topGenres,
    });

    const ranked = rankSmartAutoplayQueue({
      candidates,
      profile,
      relatedArtistNames,
      limit,
    });

    for (const item of ranked) {
      reasons[item.track.id] = item.reason;
    }

    return NextResponse.json({
      ok: true,
      mode,
      tracks: ranked.map((r) => r.track),
      reasons,
      tasteSummary: {
        topArtists: profile.topArtists.slice(0, 4),
        topGenres: profile.topGenres.slice(0, 3),
        targetBpm: profile.targetBpm,
      },
    });
  } catch {
    return NextResponse.json({ ok: false, tracks: [], reasons: {} }, { status: 500 });
  }
}
