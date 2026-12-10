import type { Playlist, Track } from './types';
import { pickCoverForSeed } from './audio-utils';

export interface SharedPlaylistTrackPayload {
  t: string; // title
  a: string; // artist
  al?: string; // album
  d?: number; // durationSec
  c?: string; // coverUrl
  y?: string; // youtubeVideoId
  u?: string; // externalUrl
}

export interface SharedPlaylistPayload {
  v: 1;
  n: string; // playlist name
  d?: string; // description
  c?: string; // coverUrl
  by: string; // creator label (always xeno)
  ext?: string; // external spotify url if synced
  tracks: SharedPlaylistTrackPayload[];
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const normalized = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function encodeSharedPlaylist(playlist: Playlist, tracks: Track[], maxTracks = 30): string {
  const payload: SharedPlaylistPayload = {
    v: 1,
    n: playlist.name.slice(0, 80),
    d: playlist.description?.slice(0, 140),
    c: playlist.coverUrl,
    by: 'xeno',
    ext: playlist.externalUrl,
    tracks: tracks.slice(0, maxTracks).map((tr) => ({
      t: tr.title.slice(0, 80),
      a: tr.artist.slice(0, 60),
      al: tr.album?.slice(0, 60),
      d: Math.round(tr.durationSec),
      c: tr.coverUrl,
      y: tr.youtubeVideoId,
      u: tr.externalUrl,
    })),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharedPlaylist(token: string): { playlist: Playlist; tracks: Track[] } | null {
  if (!token || token.length > 16000) return null;
  try {
    const json = fromBase64Url(token.trim());
    const parsed = JSON.parse(json) as Partial<SharedPlaylistPayload>;
    if (!parsed || parsed.v !== 1 || typeof parsed.n !== 'string' || !Array.isArray(parsed.tracks)) {
      return null;
    }
    const now = new Date().toISOString();
    const plId = `pl-shared-${Date.now().toString(36)}`;
    const tracks: Track[] = parsed.tracks
      .filter((item) => item && typeof item.t === 'string' && typeof item.a === 'string')
      .map((item, idx) => {
        const seed = `shared:${item.a}:${item.t}:${idx}`;
        const fallback = pickCoverForSeed(seed);
        const durationSec = typeof item.d === 'number' && item.d > 10 ? item.d : 210;
        return {
          id: `tr-shared-${idx}-${item.t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}`,
          title: item.t,
          artist: item.a,
          album: item.al || parsed.n || 'Shared Playlist',
          year: new Date().getFullYear(),
          durationSec,
          codec: 'FLAC',
          bitDepth: 24,
          sampleRateKhz: 96,
          bitrateKbps: 2800,
          fileSizeBytes: Math.round(((2800 * 1000) / 8) * durationSec),
          coverUrl: item.c || fallback.coverUrl,
          source: 'external',
          youtubeVideoId: item.y,
          youtubeVideoIds: item.y ? [item.y] : undefined,
          externalUrl: item.u,
          synthPreset: fallback.preset,
          liked: false,
          offlineCached: false,
          addedAt: now,
        };
      });

    const playlist: Playlist = {
      id: plId,
      name: parsed.n.trim() || 'Shared Playlist',
      description: parsed.d || 'Shared via KOVA link',
      coverUrl: parsed.c || tracks[0]?.coverUrl || '/covers/solstice-drift.webp',
      trackIds: tracks.map((t) => t.id),
      createdAt: now,
      updatedAt: now,
      externalUrl: parsed.ext,
    };

    return { playlist, tracks };
  } catch {
    return null;
  }
}

export function buildPlaylistShareUrl(origin: string, playlist: Playlist, tracks: Track[]): string {
  const token = encodeSharedPlaylist(playlist, tracks);
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?sharedPlaylist=${encodeURIComponent(token)}`;
}
