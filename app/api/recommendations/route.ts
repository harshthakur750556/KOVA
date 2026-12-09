import { NextRequest, NextResponse } from 'next/server';
import type { ListeningEvent, Track } from '@/lib/types';
import { buildUserTasteProfile, rankSmartAutoplayQueue } from '@/lib/recommendation-engine';
import { fetchRecommendationCandidates } from '@/lib/music-backend';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      playlistTracks?: Track[];
      listeningHistory?: ListeningEvent[];
      likedTracks?: Track[];
      excludeTrackIds?: string[];
      limit?: number;
    };

    const playlistTracks = Array.isArray(body.playlistTracks) ? body.playlistTracks : [];
    const listeningHistory = Array.isArray(body.listeningHistory) ? body.listeningHistory : [];
    const likedTracks = Array.isArray(body.likedTracks) ? body.likedTracks : [];
    const excludeTrackIds = Array.isArray(body.excludeTrackIds) ? body.excludeTrackIds : [];
    const limit = Math.min(25, Math.max(4, Number(body.limit) || 16));

    const profile = buildUserTasteProfile({
      playlistTracks,
      listeningHistory,
      likedTracks,
      excludeTrackIds,
    });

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

    const reasons: Record<string, string> = {};
    for (const item of ranked) {
      reasons[item.track.id] = item.reason;
    }

    return NextResponse.json({
      ok: true,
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
