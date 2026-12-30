import type { AlbumSummary, AudioCodec, QualityMode, SynthPreset, Track } from './types';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
}

export function formatTotalDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0 min';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.round((totalSeconds % 3600) / 60);
  if (hrs === 0) return `${mins} min`;
  return `${hrs} hr ${mins} min`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx >= 3 ? 2 : idx >= 2 ? 1 : 0)} ${units[idx]}`;
}

/**
 * Formats file sizes using SI decimal units (1 MB = 1,000,000 bytes) with 2 decimal places
 * so APK sizes match Android Settings and GitHub Releases accurately without 1024-vs-1000 drift.
 */
export function formatExactFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1000) return `${Math.trunc(bytes)} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

export function formatExactBytesCount(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 bytes';
  return `${Math.trunc(bytes).toLocaleString('en-US')} bytes`;
}

export function isHiResTrack(track: Pick<Track, 'codec' | 'bitDepth' | 'sampleRateKhz'>): boolean {
  if (track.codec === 'DSD64' || track.codec === 'DSD128') return true;
  return (
    (track.codec === 'FLAC' || track.codec === 'ALAC' || track.codec === 'WAV' || track.codec === 'AIFF') &&
    (track.bitDepth >= 24 || track.sampleRateKhz > 48)
  );
}

export function formatCodecBadge(
  track: Pick<Track, 'codec' | 'bitDepth' | 'sampleRateKhz' | 'bitrateKbps'>,
  qualityMode: QualityMode = 'original',
): string {
  if (qualityMode === 'data_saver') return 'OPUS 160K · SAVER';
  if (qualityMode === 'high_320') return 'AAC 320K · VERY HIGH';
  if (qualityMode === 'lossless_16') return 'FLAC 16/44.1 · CD';
  if (track.codec === 'DSD64' || track.codec === 'DSD128') {
    return `${track.codec} 1/${track.sampleRateKhz >= 5000 ? '5.6M' : '2.8M'}`;
  }
  const sr = track.sampleRateKhz % 1 === 0 ? String(track.sampleRateKhz) : track.sampleRateKhz.toFixed(1);
  if (track.codec === 'MP3' || track.codec === 'AAC' || track.codec === 'OPUS') {
    return `${track.codec} ${track.bitrateKbps ?? 320}K`;
  }
  return `${track.codec} ${track.bitDepth}/${sr}`;
}

export function detectCodecFromFilename(filename: string): {
  codec: AudioCodec;
  bitDepth: number;
  sampleRateKhz: number;
  bitrateKbps: number;
} {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.flac')) return { codec: 'FLAC', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 2840 };
  if (lower.endsWith('.alac') || lower.endsWith('.m4a')) return { codec: 'ALAC', bitDepth: 24, sampleRateKhz: 48, bitrateKbps: 1620 };
  if (lower.endsWith('.wav')) return { codec: 'WAV', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 4608 };
  if (lower.endsWith('.aiff') || lower.endsWith('.aif')) return { codec: 'AIFF', bitDepth: 24, sampleRateKhz: 88.2, bitrateKbps: 4233 };
  if (lower.endsWith('.dsf') || lower.endsWith('.dff')) return { codec: 'DSD64', bitDepth: 1, sampleRateKhz: 2822.4, bitrateKbps: 5644 };
  if (lower.endsWith('.opus') || lower.endsWith('.ogg')) return { codec: 'OPUS', bitDepth: 16, sampleRateKhz: 48, bitrateKbps: 192 };
  if (lower.endsWith('.aac')) return { codec: 'AAC', bitDepth: 16, sampleRateKhz: 44.1, bitrateKbps: 256 };
  return { codec: 'MP3', bitDepth: 16, sampleRateKhz: 44.1, bitrateKbps: 320 };
}

export function parseArtistAndTitle(rawName: string): { artist: string; title: string } {
  const cleaned = rawName.replace(/\.[^/.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ').trim();
  const dashMatch = cleaned.split(/\s[-–—]\s/);
  if (dashMatch.length >= 2) {
    return {
      artist: dashMatch[0].trim() || 'Unknown Artist',
      title: dashMatch.slice(1).join(' - ').trim() || cleaned,
    };
  }
  return { artist: 'Local Master', title: cleaned || 'Untitled Master' };
}

export function detectHarvestProvider(input: string): 'spotify' | 'youtube' | 'search' {
  const trimmed = input.trim().toLowerCase();
  if (trimmed.includes('open.spotify.com') || trimmed.startsWith('spotify:')) return 'spotify';
  if (trimmed.includes('music.youtube.com') || trimmed.includes('youtube.com') || trimmed.includes('youtu.be')) {
    return 'youtube';
  }
  return 'search';
}

export function groupTracksIntoAlbums(tracks: Track[]): AlbumSummary[] {
  const map = new Map<string, AlbumSummary>();
  for (const t of tracks) {
    const key = `${t.album.toLowerCase()}::${t.artist.toLowerCase()}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        id: key,
        album: t.album,
        artist: t.artist,
        year: t.year,
        coverUrl: t.coverUrl,
        codec: t.codec,
        bitDepth: t.bitDepth,
        sampleRateKhz: t.sampleRateKhz,
        trackCount: 1,
        totalDurationSec: t.durationSec,
        totalSizeBytes: t.fileSizeBytes,
        tracks: [t],
        isHiRes: isHiResTrack(t),
      });
    } else {
      existing.trackCount += 1;
      existing.totalDurationSec += t.durationSec;
      existing.totalSizeBytes += t.fileSizeBytes;
      existing.tracks.push(t);
      if (isHiResTrack(t)) existing.isHiRes = true;
    }
  }
  return Array.from(map.values());
}

export function filterTracks(
  tracks: Track[],
  query: string,
  sourceFilter: 'all' | 'backend' | 'vault' | 'local' | 'spotify' | 'youtube' | 'external' | 'offline' | 'hires',
): Track[] {
  const q = query.trim().toLowerCase();
  return tracks.filter((t) => {
    if (sourceFilter === 'offline' && !t.offlineCached) return false;
    if (sourceFilter === 'hires' && !isHiResTrack(t)) return false;
    if (sourceFilter !== 'all' && sourceFilter !== 'offline' && sourceFilter !== 'hires' && t.source !== sourceFilter) {
      return false;
    }
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.codec.toLowerCase().includes(q) ||
      (t.genre?.toLowerCase().includes(q) ?? false)
    );
  });
}

export function pickCoverForSeed(seed: string): { coverUrl: string; preset: SynthPreset } {
  const options: Array<{ coverUrl: string; preset: SynthPreset }> = [
    { coverUrl: '/covers/solstice-drift.jpg', preset: 'solstice' },
    { coverUrl: '/covers/chrome-nocturne.jpg', preset: 'chrome' },
    { coverUrl: '/covers/velvet-static.jpg', preset: 'velvet' },
    { coverUrl: '/covers/mineral-echoes.jpg', preset: 'mineral' },
    { coverUrl: '/covers/glass-meridian.jpg', preset: 'meridian' },
    { coverUrl: '/covers/tape-study.jpg', preset: 'tape' },
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return options[hash % options.length];
}

export function computeStorageStats(tracks: Track[], quotaBytes: number) {
  const usedBytes = tracks.reduce((sum, t) => sum + (t.fileSizeBytes || 0), 0);
  const ratio = quotaBytes > 0 ? Math.min(1, usedBytes / quotaBytes) : 0;
  return {
    usedBytes,
    quotaBytes,
    percent: Math.round(ratio * 100),
    activeSegments: Math.max(1, Math.round(ratio * 24)),
  };
}
