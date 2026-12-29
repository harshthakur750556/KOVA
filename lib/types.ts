export type AudioCodec = 'FLAC' | 'ALAC' | 'WAV' | 'AIFF' | 'DSD64' | 'DSD128' | 'MP3' | 'AAC' | 'OPUS';
export type TrackSource = 'backend' | 'vault' | 'local' | 'spotify' | 'youtube' | 'external';
export type QualityMode = 'original' | 'lossless_16' | 'high_320' | 'data_saver';
export type ThemeMode = 'dark' | 'light';
export type MoodThemeId =
  | 'studio'
  | 'chill'
  | 'focus'
  | 'energetic'
  | 'melancholy'
  | 'euphoria';
export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn';
export type SeasonMode = 'auto' | SeasonId | 'none';
export type InterfaceSkinId =
  | 'xeno'
  | 'velvet_vinyl'
  | 'kyoto_silk'
  | 'swiss_monolith'
  | 'nocturne_prism';
export type AudioSourceId =
  | 'jiosaavn'
  | 'saavn_mirror'
  | 'audius'
  | 'archive_org'
  | 'soundcloud'
  | 'invidious'
  | 'piped'
  | 'jamendo'
  | 'youtube_music';

export interface AudioAddonServer {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

export interface AudioSourceConfig {
  id: AudioSourceId;
  name: string;
  subtitle: string;
  badge: string;
  enabled: boolean;
  alwaysOn?: boolean;
  warning?: string;
}

export interface AudioSourcesState {
  sources: AudioSourceConfig[];
  addons: AudioAddonServer[];
}

export interface PersistedPlaybackState {
  track: Track;
  currentTime: number;
  durationSec: number;
  queue: Track[];
  queueSource: QueueSourceInfo;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  repeatCount?: 1 | 3 | 5 | 10 | 15 | 'infinite';
  volume: number;
  savedAt: string;
}
export type NavSection =
  | 'home'
  | 'discover'
  | 'insights'
  | 'albums'
  | 'songs'
  | 'playlists'
  | 'artist'
  | 'harvest'
  | 'signin'
  | 'sync'
  | 'platforms'
  | 'settings'
  | 'creator';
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
  directFullAudioUrl?: string;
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
  matchVersion?: number;
}

export interface ArtistProfile {
  id: string;
  name: string;
  imageUrl: string;
  genre: string;
  monthlyLabel?: string;
  fansCount?: number;
  albumCount?: number;
  source: 'spotify' | 'youtube_music' | 'deezer' | 'itunes';
  externalUrl?: string;
  topTracks?: Track[];
}

export interface LiveAlbumCard {
  id: string;
  title: string;
  artist: string;
  year: number;
  coverUrl: string;
  trackCount: number;
  releaseDate?: string;
  recordType?: string;
  source: 'spotify' | 'youtube_music' | 'deezer' | 'itunes';
  externalUrl?: string;
  tracks?: Track[];
}

export interface ArtistPageData {
  artist: ArtistProfile;
  latestReleases: Track[];
  topTracks: Track[];
  albums: LiveAlbumCard[];
  relatedArtists: ArtistProfile[];
  sources: string[];
  syncedAt: string;
}

export interface DiscoverGenreTab {
  id: string;
  label: string;
  pictureUrl?: string;
}

export interface QueueSourceInfo {
  type: 'playlist' | 'album' | 'artist' | 'endless_mix' | 'remix' | 'general' | 'autoplay';
  playlistId?: string;
  label: string;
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
  aiPrompt?: string;
  isDefaultSet?: boolean;
  cacheEnabled?: boolean;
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

export type ReleaseTargetId = 'windows_exe' | 'linux_deb' | 'android_apk' | 'android_beta_apk';

export interface RankedArtistEntry {
  rank: number;
  year: number;
  artist: ArtistProfile;
  topSongs: Track[];
  sourceLabel: string;
}

export interface AndroidReleaseVersionInfo {
  versionName: string;
  versionCode: number | null;
  buildDate: string | null;
  fileName: string;
  downloadUrl: string;
  persistentKeystore?: boolean;
  packageName?: string | null;
  isBetaClone?: boolean;
  sizeBytes?: number | null;
  sha256?: string | null;
  signingCertSha256?: string | null;
  minSdkVersion?: number | null;
  releaseNotes?: string | null;
}

export interface GitHubReleaseTarget {
  id: ReleaseTargetId;
  platform: string;
  format: string;
  fileName: string;
  downloadUrl: string;
  sizeBytes: number | null;
  downloadCount: number;
  available: boolean;
  source?: 'local' | 'env_override' | 'github_release' | 'github_latest_canonical' | 'pending_release';
  releasesUrl?: string;
  workflowUrl?: string;
  versionLabel?: string | null;
  notes: string;
}

export interface GitHubReleaseInfo {
  tagName: string;
  releaseName: string;
  publishedAt: string | null;
  liveFromGitHub: boolean;
  repoUrl?: string;
  actionsUrl?: string;
  androidVersion?: AndroidReleaseVersionInfo | null;
  androidBetaVersion?: AndroidReleaseVersionInfo | null;
  targets: GitHubReleaseTarget[];
}

