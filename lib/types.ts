export type AudioCodec = 'FLAC' | 'ALAC' | 'WAV' | 'AIFF' | 'DSD64' | 'DSD128' | 'MP3' | 'AAC' | 'OPUS';
export type TrackSource = 'backend' | 'vault' | 'local' | 'spotify' | 'youtube' | 'external';
export type QualityMode = 'original' | 'lossless_16' | 'high_320' | 'data_saver';
export type ThemeMode = 'dark' | 'light';
export type NavSection =
  | 'home'
  | 'discover'
  | 'insights'
  | 'albums'
  | 'songs'
  | 'playlists'
  | 'upload'
  | 'harvest'
  | 'sync'
  | 'platforms';
export type RightDockTab = 'now_playing' | 'lyrics' | 'queue';
export type SynthPreset = 'solstice' | 'chrome' | 'velvet' | 'mineral' | 'meridian' | 'tape';
export type ExternalPlaylistProvider = 'spotify' | 'youtube' | 'apple_music' | 'tidal' | 'soundcloud' | 'm3u';
export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track_end';
export type HeadphoneProfile = 'flat' | 'planar' | 'open_back' | 'iem' | 'club_bass' | 'vocal';
export type VideoQuality = 'auto' | 'hd1080' | 'hd720' | 'large' | 'medium' | 'small' | 'off';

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
  streamUrl?: string;
  youtubeVideoId?: string;
  youtubeVideoIds?: string[];
  youtubeAudioIds?: string[];
  videoStreamUrl?: string;
  videoThumbnailUrl?: string;
  genre?: string;
  bpm?: number;
  explicit?: boolean;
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
  coverUrl?: string;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
  sourceProvider?: ExternalPlaylistProvider;
  externalUrl?: string;
  autoSync?: boolean;
  lastSyncedAt?: string;
  isDefaultSet?: boolean;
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

export interface ListeningEvent {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  genre: string;
  codec: AudioCodec;
  qualityMode: QualityMode;
  durationListenedSec: number;
  playedAt: string;
}
