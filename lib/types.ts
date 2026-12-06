export type AudioCodec = 'FLAC' | 'ALAC' | 'WAV' | 'AIFF' | 'DSD64' | 'DSD128' | 'MP3' | 'AAC' | 'OPUS';
export type TrackSource = 'vault' | 'local' | 'spotify' | 'youtube' | 'external';
export type QualityMode = 'original' | 'data_saver';
export type ThemeMode = 'dark' | 'light';
export type NavSection = 'home' | 'albums' | 'songs' | 'playlists' | 'upload' | 'harvest' | 'sync' | 'platforms';
export type SynthPreset = 'solstice' | 'chrome' | 'velvet' | 'mineral' | 'meridian' | 'tape';
export type ExternalPlaylistProvider = 'spotify' | 'youtube' | 'apple_music' | 'tidal' | 'soundcloud' | 'm3u';
export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track_end';

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  durationSec: number;
  codec: AudioCodec;
  bitDepth: number;
  sampleRateKhz: number;
  bitrateKbps?: number;
  fileSizeBytes: number;
  coverUrl: string;
  source: TrackSource;
  externalUrl?: string;
  synthPreset: SynthPreset;
  liked?: boolean;
  offlineCached?: boolean;
  localObjectUrl?: string;
  addedAt: string;
  lrcText?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
  sourceProvider?: ExternalPlaylistProvider;
  externalUrl?: string;
  autoSync?: boolean;
  lastSyncedAt?: string;
}

export interface AlbumSummary {
  id: string;
  album: string;
  artist: string;
  year: number;
  coverUrl: string;
  codec: AudioCodec;
  bitDepth: number;
  sampleRateKhz: number;
  trackCount: number;
  totalDurationSec: number;
  totalSizeBytes: number;
  tracks: Track[];
  isHiRes: boolean;
}

export interface EqBands {
  sub: number;
  low: number;
  mid: number;
  presence: number;
  air: number;
}

export interface ConnectedAccount {
  provider: 'spotify' | 'youtube';
  connected: boolean;
  accountName?: string;
  mode: 'oauth' | 'bridge';
  syncedCount: number;
  lastSyncedAt?: string;
}
