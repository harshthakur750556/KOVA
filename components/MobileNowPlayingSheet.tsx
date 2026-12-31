'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RepeatControlPopover } from './RepeatControlPopover';
import { RepeatHoldButton } from './RepeatHoldButton';
import { type RepeatCount, type RepeatMode } from '@/lib/repeat-logic';
import {
  Calendar,
  ChevronDown,
  Disc3,
  Download,
  HardDrive,
  Headphones,
  Heart,
  Info,
  Layers,
  List,
  ListMusic,
  ListPlus,
  Loader2,
  Mic2,
  Monitor,
  Music2,
  Pause,
  Play,
  RadioReceiver,
  Shuffle,
  SkipBack,
  SkipForward,
  User as UserIcon,
} from 'lucide-react';
import type {
  AudioSourceConfig,
  AudioSourceId,
  LyricLine,
  QueueSourceInfo,
  SeasonId,
  ThemeMode,
  Track,
} from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { getActiveLyricIndex, getLiveLyricStageSnapshot } from '@/lib/lyrics-engine';
import { useCoverPalette } from '@/lib/use-cover-palette';
import type { AudioWaveFrame } from '@/lib/audio-wave';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { ControllerAudioWaveBg } from './ControllerAudioWaveBg';
import { DecipherText } from './DecipherText';
import { DesktopSyncedLyricsPane } from './DesktopSyncedLyricsPane';
import { MusicCoverBackdrop } from './MusicCoverBackdrop';
import { QueueCoverGallery3D, type GalleryTrackItem } from './QueueCoverGallery3D';
import { SpotifyQueuePanel } from './SpotifyQueuePanel';
import {
  SourceAvailabilityPanel,
  TrackSourceSwitcher,
  type SourceAvailabilityStatus,
} from './TrackSourceSwitcher';
import { WinterSnowCap } from './WinterSnowCap';

type ControllerTab = 'player' | 'lyrics' | 'queue' | 'info';

interface MobileNowPlayingSheetProps {
  open: boolean;
  onClose: () => void;
  track: Track | null;
  isPlaying: boolean;
  isBuffering?: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  repeatCount?: RepeatCount;
  repeatsDone?: number;
  lyrics: LyricLine[];
  lyricsLoading: boolean;
  lyricsSource: string;
  userQueue: Track[];
  upcomingContextTracks: Track[];
  earlierContextTracks?: Track[];
  queueSource: QueueSourceInfo;
  smartAutoplayEnabled: boolean;
  smartAutoplayTracks: Track[];
  smartAutoplayReasons?: Record<string, string>;
  onToggleSmartAutoplay: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSetRepeatMode?: (mode: RepeatMode) => void;
  onSetRepeatCount?: (count: RepeatCount) => void;
  onToggleLike: (id: string) => void;
  onDownloadOffline: (track: Track) => void;
  onDownloadTrackFile?: (track: Track) => void;
  downloadingTrackFile?: boolean;
  onOpenPlaylistPicker: (track: Track) => void;
  onSelectTrack: (track: Track) => void;
  onPlayFromUserQueue: (track: Track) => void;
  onRemoveFromUserQueue: (trackId: string) => void;
  onReorderUserQueue: (fromIndex: number, toIndex: number) => void;
  onClearUserQueue: () => void;
  onRemoveFromContextQueue: (trackId: string) => void;
  onReorderContextQueue: (fromIndex: number, toIndex: number) => void;
  onAddToUserQueue: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
  onRetryLyrics?: () => void;
  streamSourceLabel?: string | null;
  audioSources?: AudioSourceConfig[];
  switchingSource?: boolean;
  sourceAvailability?: SourceAvailabilityStatus[];
  sourceAvailabilityLoading?: boolean;
  onProbeSourceAvailability?: () => void;
  onSwitchSource?: (target: AudioSourceId | 'next_match') => void;
  onOpenSourceSettings?: () => void;
  onPlayInWidgetBackground?: () => void;
  getWaveFrame?: (bars?: number) => AudioWaveFrame;
  theme?: ThemeMode;
  season?: SeasonId | null;
}

export function MobileNowPlayingSheet({
  open,
  onClose,
  track,
  isPlaying,
  isBuffering = false,
  currentTime,
  duration,
  shuffle,
  repeat,
  repeatCount = 'infinite',
  repeatsDone = 0,
  lyrics,
  lyricsLoading,
  lyricsSource,
  userQueue,
  upcomingContextTracks,
  earlierContextTracks = [],
  queueSource,
  smartAutoplayEnabled,
  smartAutoplayTracks,
  smartAutoplayReasons = {},
  onToggleSmartAutoplay,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onSetRepeatMode,
  onSetRepeatCount,
  onToggleLike,
  onDownloadOffline,
  onDownloadTrackFile,
  downloadingTrackFile = false,
  onOpenPlaylistPicker,
  onSelectTrack,
  onPlayFromUserQueue,
  onRemoveFromUserQueue,
  onReorderUserQueue,
  onClearUserQueue,
  onRemoveFromContextQueue,
  onReorderContextQueue,
  onAddToUserQueue,
  onOpenArtist,
  onRetryLyrics,
  streamSourceLabel,
  audioSources = [],
  switchingSource = false,
  sourceAvailability,
  sourceAvailabilityLoading = false,
  onProbeSourceAvailability,
  onSwitchSource,
  onOpenSourceSettings,
  onPlayInWidgetBackground,
  getWaveFrame,
  season = null,
}: MobileNowPlayingSheetProps) {
  const [activeTab, setActiveTab] = useState<ControllerTab>('player');
  const [desktopSideTab, setDesktopSideTab] = useState<'lyrics' | 'queue' | 'info'>('lyrics');
  const [queueSourceTab, setQueueSourceTab] = useState<'playlist' | 'matching'>('playlist');
  const [queueViewMode, setQueueViewMode] = useState<'3d' | 'list'>('3d');
  const [repeatPopoverOpen, setRepeatPopoverOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const adaptiveBackdrop = useCoverPalette(track?.coverUrl, 'dark', track?.title || '');

  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(lyrics, currentTime),
    [lyrics, currentTime],
  );
  const liveLyricStage = useMemo(
    () => getLiveLyricStageSnapshot(lyrics, currentTime),
    [lyrics, currentTime],
  );

  // Auto-probe source availability when opening Info tab or switching tracks
  useEffect(() => {
    if (!open || !track || !onProbeSourceAvailability) return;
    if (activeTab === 'info' || desktopSideTab === 'info') {
      onProbeSourceAvailability();
    }
  }, [activeTab, desktopSideTab, open, track?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open && activeTab === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, activeTab, open]);

  const isCollectionContext =
    queueSource?.type === 'playlist' || queueSource?.type === 'album';
  const collectionTabLabel = useMemo(() => {
    const raw = (queueSource?.label || '').replace(/\s*·\s*Shuffled$/i, '').trim();
    if (raw) return raw;
    return queueSource?.type === 'album' ? 'Album' : 'Playlist';
  }, [queueSource?.label, queueSource?.type]);

  // Keep active queue tab strictly synced with playback context:
  // standalone tracks hide the collection tab and show Matching Songs only.
  useEffect(() => {
    if (!isCollectionContext) {
      setQueueSourceTab('matching');
    } else {
      setQueueSourceTab('playlist');
    }
  }, [isCollectionContext, queueSource?.playlistId, queueSource?.label]);

  // Full playlist/album in true playback order: previously played (earlier) -> currently playing -> userQueue -> upcoming
  const fullPlaylistGalleryItems = useMemo<GalleryTrackItem<{ track: Track; source: 'user' | 'context' }>[]>(() => {
    if (!isCollectionContext) return [];
    const out: GalleryTrackItem<{ track: Track; source: 'user' | 'context' }>[] = [];
    const seen = new Set<string>();
    const push = (item: Track | null, source: 'user' | 'context') => {
      if (!item || seen.has(item.id)) return;
      seen.add(item.id);
      out.push({ key: `${source}-${item.id}`, track: item, payload: { track: item, source } });
    };
    for (const t of earlierContextTracks) push(t, 'context');
    if (track) push(track, 'context');
    for (const t of userQueue) push(t, 'user');
    for (const t of upcomingContextTracks) push(t, 'context');
    return out;
  }, [isCollectionContext, earlierContextTracks, track, userQueue, upcomingContextTracks]);

  // Matching / recommended songs from other sources
  const matchingGalleryItems = useMemo<GalleryTrackItem<{ track: Track; source: 'matching' }>[]>(() => {
    const out: GalleryTrackItem<{ track: Track; source: 'matching' }>[] = [];
    const seen = new Set<string>();
    if (!isCollectionContext && track) {
      seen.add(track.id);
      out.push({ key: `match-cur-${track.id}`, track, payload: { track, source: 'matching' } });
    } else if (track) {
      seen.add(track.id);
    }
    for (const t of smartAutoplayTracks) {
      if (!t || seen.has(t.id)) continue;
      seen.add(t.id);
      out.push({ key: `match-${t.id}`, track: t, payload: { track: t, source: 'matching' } });
    }
    return out;
  }, [smartAutoplayTracks, track, isCollectionContext]);

  const totalUpNextCount = isCollectionContext ? fullPlaylistGalleryItems.length : matchingGalleryItems.length;
  const safeDuration = Math.max(1, duration || track?.durationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const activeIsEmbed = Boolean(streamSourceLabel && /fg only|embed/i.test(streamSourceLabel));

  const renderInfoPanel = () => {
    if (!track) return null;
    const releaseText = track.year ? String(track.year) : 'Unknown';
    const qualityParts = [
      track.codec,
      track.bitrateKbps ? `${track.bitrateKbps} kbps` : null,
      track.sampleRateKhz ? `${track.sampleRateKhz} kHz` : null,
      track.bitDepth ? `${track.bitDepth}-bit` : null,
    ].filter(Boolean);

    const metaRows = [
      { icon: UserIcon, label: 'Artist / Singer', value: track.artist || 'Unknown Artist' },
      { icon: Disc3, label: 'Album / Release', value: track.album || 'Single' },
      { icon: Calendar, label: 'Release Year', value: releaseText },
      { icon: Music2, label: 'Genre', value: track.genre || 'Music' },
      {
        icon: HardDrive,
        label: 'Audio Spec',
        value: qualityParts.length > 0 ? qualityParts.join(' · ') : 'Adaptive Full Stream',
      },
      {
        icon: activeIsEmbed ? Monitor : Headphones,
        label: 'Background Play',
        value: activeIsEmbed
          ? 'Foreground only (YouTube Embed stops when closed)'
          : 'Supported (runs in background when app closes)',
      },
    ];

    const isInfoVisible = activeTab === 'info' || desktopSideTab === 'info';
    const infoKey = `${track.id}-${isInfoVisible ? 'on' : 'off'}`;

    return (
      <div className="space-y-5 pb-6" data-testid="player-info-panel">
        {/* Track Identity Card */}
        <div className="rounded-2xl border border-white/10 bg-[#0d0d10] p-4 flex items-center gap-3.5">
          <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-white/10 bg-black shrink-0">
            <AlbumArt src={track.coverUrl} alt={track.album || track.title} sizes="64px" />
          </div>
          <div className="min-w-0 flex-1">
            <DecipherText
              as="h3"
              text={track.title}
              triggerKey={infoKey}
              durationMs={1080}
              enabled={isInfoVisible}
              className="text-[15px] font-normal text-[#f5f4f0] truncate"
            />
            <DecipherText
              as="p"
              text={track.artist}
              triggerKey={infoKey}
              durationMs={880}
              enabled={isInfoVisible}
              className="text-[12.5px] font-normal text-[#a6a5b0] truncate mt-0.5"
            />
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-[#f5f4f0]">
                {formatTime(duration || track.durationSec || 0)}
              </span>
              {track.offlineCached && (
                <span className="px-2 py-0.5 rounded-full bg-[#e86f3f]/18 border border-[#e86f3f]/35 text-[10px] font-semibold text-[#f08b5f]">
                  Saved Offline
                </span>
              )}
              {track.explicit && (
                <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-bold text-white">E</span>
              )}
            </div>
          </div>
        </div>

        {/* Credits & Release Metadata */}
        <div className="rounded-2xl border border-white/10 bg-[#0d0d10] divide-y divide-white/8">
          {metaRows.map((row, rowIdx) => {
            const Icon = row.icon;
            return (
              <div key={row.label} className="px-4 py-3 flex items-start gap-3">
                <Icon className="w-4 h-4 text-[#f08b5f] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#8d8c94] font-normal">
                    {row.label}
                  </div>
                  <DecipherText
                    as="div"
                    text={row.value}
                    triggerKey={`${infoKey}-${rowIdx}`}
                    durationMs={Math.min(1220, 780 + rowIdx * 55)}
                    enabled={isInfoVisible}
                    className="text-[13px] text-[#e8e7e2] font-normal mt-0.5 leading-snug break-words"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Source Availability Panel */}
        {audioSources.length > 0 && onSwitchSource && (
          <div className="rounded-2xl border border-white/10 bg-[#141416] p-4">
            <SourceAvailabilityPanel
              sources={audioSources}
              activeSourceLabel={streamSourceLabel || null}
              switching={switchingSource}
              availability={sourceAvailability}
              availabilityLoading={sourceAvailabilityLoading}
              onProbeAvailability={onProbeSourceAvailability}
              onSwitchSource={onSwitchSource}
            />
          </div>
        )}

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onDownloadOffline(track)}
            className="h-9 px-4 rounded-full border border-white/14 bg-[#1e1e24] hover:bg-[#2a2a32] text-xs font-medium text-[#f5f4f0] inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            {track.offlineCached ? 'Cached Offline' : 'Cache Offline'}
          </button>
          {onDownloadTrackFile && (
            <button
              type="button"
              disabled={downloadingTrackFile}
              onClick={() => onDownloadTrackFile(track)}
              className="h-9 px-4 rounded-full border border-white/14 bg-[#1e1e24] hover:bg-[#2a2a32] text-xs font-medium text-[#f5f4f0] inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              {downloadingTrackFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Save File
            </button>
          )}
          {onPlayInWidgetBackground && (
            <button
              type="button"
              onClick={onPlayInWidgetBackground}
              className="h-9 px-4 rounded-full border border-[#e86f3f]/45 bg-[#2a1a14] hover:bg-[#38221a] text-xs font-medium text-[#f08b5f] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <RadioReceiver className="w-3.5 h-3.5" />
              Hand off to Widget
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderQueuePanel = (galleryVisible: boolean) => {
    if (!track) return null;
    const showingCollection = isCollectionContext && queueSourceTab === 'playlist';
    const isListMode = queueViewMode === 'list';

    return (
      <div
        className="flex flex-col items-center justify-between w-full h-full min-h-0 bg-black py-2 sm:py-4 gap-3"
        data-testid="player-queue-panel"
      >
        {/* Top Row: Context-aware Source Tabs + 3D / List Queue Style Switch (3D is default) */}
        <div className="shrink-0 w-full flex flex-col items-center gap-2 px-4 max-w-full">
          <div className="flex items-center justify-center gap-2 flex-wrap max-w-full">
            {!isListMode && (
              <div
                role="tablist"
                aria-label="Queue source tabs"
                className="flex items-center gap-1 p-1 rounded-full border border-white/10 bg-[#0a0a0c] max-w-full"
              >
                {isCollectionContext && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={showingCollection}
                    data-testid="queue-tab-playlist"
                    onClick={() => setQueueSourceTab('playlist')}
                    className={`h-8.5 px-4 rounded-full text-[12px] font-normal transition-colors cursor-pointer whitespace-nowrap max-w-[180px] truncate ${
                      showingCollection
                        ? 'bg-[#e9e8e3] text-[#09090b]'
                        : 'text-[#8e8e96] hover:text-white'
                    }`}
                  >
                    {collectionTabLabel} ({fullPlaylistGalleryItems.length})
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showingCollection}
                  data-testid="queue-tab-matching"
                  onClick={() => setQueueSourceTab('matching')}
                  className={`h-8.5 px-4 rounded-full text-[12px] font-normal transition-colors cursor-pointer whitespace-nowrap ${
                    !showingCollection
                      ? 'bg-[#e9e8e3] text-[#09090b]'
                      : 'text-[#8e8e96] hover:text-white'
                  }`}
                >
                  Matching Songs ({matchingGalleryItems.length})
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid={isListMode ? 'queue-fallback-3d-btn' : 'queue-view-mode-toggle'}
              aria-label={isListMode ? 'Switch back to 3D queue view' : 'Switch to classic queue list view'}
              title={isListMode ? 'Back to 3D Queue' : 'List View'}
              onClick={() => setQueueViewMode((m) => (m === '3d' ? 'list' : '3d'))}
              className={`h-10 px-3.5 rounded-full border inline-flex items-center gap-1.5 text-[12px] font-normal transition-colors cursor-pointer shrink-0 active:scale-95 ${
                isListMode
                  ? 'border-white/25 bg-[#e9e8e3] text-[#09090b] hover:bg-white'
                  : 'border-white/12 bg-[#0a0a0c] text-[#c4c3ca] hover:text-white hover:border-white/25'
              }`}
            >
              {isListMode ? (
                <>
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>3D Mode</span>
                </>
              ) : (
                <>
                  <List className="w-3.5 h-3.5 shrink-0" />
                  <span>List</span>
                </>
              )}
            </button>
          </div>

          <div className="text-[10.5px] font-mono font-normal uppercase tracking-[0.14em] text-[#6d6d75] truncate max-w-full">
            {isListMode
              ? 'Classic list queue · tap 3D Mode to return'
              : showingCollection
                ? `${queueSource?.type === 'album' ? 'Full album' : 'Full playlist'} · includes earlier played`
                : 'Recommended from other sources'}
          </div>
        </div>

        {/* Full-page pure-black Queue Stage: 3D Cover Gallery (default) or Classic List View */}
        {isListMode ? (
          <div
            data-testid="full-queue-list-view"
            className="w-full flex-1 min-h-0 overflow-y-auto bg-black px-4 pb-8 pt-1"
          >
            <div className="max-w-xl mx-auto">
              <SpotifyQueuePanel
                currentTrack={track}
                isPlaying={isPlaying}
                userQueue={userQueue}
                upcomingContextTracks={upcomingContextTracks}
                earlierContextTracks={earlierContextTracks}
                queueSource={queueSource}
                smartAutoplayEnabled={smartAutoplayEnabled}
                smartAutoplayTracks={smartAutoplayTracks}
                smartAutoplayReasons={smartAutoplayReasons}
                onToggleSmartAutoplay={onToggleSmartAutoplay}
                onSelectTrack={onSelectTrack}
                onPlayFromUserQueue={onPlayFromUserQueue}
                onRemoveFromUserQueue={onRemoveFromUserQueue}
                onReorderUserQueue={onReorderUserQueue}
                onClearUserQueue={onClearUserQueue}
                onRemoveFromContextQueue={onRemoveFromContextQueue}
                onReorderContextQueue={onReorderContextQueue}
                onAddToUserQueue={onAddToUserQueue}
                onOpenArtist={onOpenArtist}
                compact
              />
            </div>
          </div>
        ) : (
          <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center bg-black">
            {showingCollection ? (
              <QueueCoverGallery3D
                key="gallery-playlist"
                items={fullPlaylistGalleryItems}
                activeTrackId={track.id}
                aspectRatio={1.34}
                responsiveWidthPct={0.64}
                minSize={192}
                maxSize={286}
                showCenteredTitle
                realisticReflection
                isPlaying={isPlaying}
                isVisible={open && galleryVisible && showingCollection && !isListMode}
                ariaLabel={`${collectionTabLabel} 3D cover gallery`}
                testId="full-queue-cover-gallery"
                onSelect={(picked) => {
                  if (picked.source === 'user') onPlayFromUserQueue(picked.track);
                  else onSelectTrack(picked.track);
                }}
              />
            ) : matchingGalleryItems.length > 0 ? (
              <QueueCoverGallery3D
                key="gallery-matching"
                items={matchingGalleryItems}
                activeTrackId={track.id}
                aspectRatio={1.34}
                responsiveWidthPct={0.64}
                minSize={192}
                maxSize={286}
                showCenteredTitle
                realisticReflection
                isPlaying={isPlaying}
                isVisible={open && galleryVisible && !showingCollection && !isListMode}
                ariaLabel="Matching songs 3D cover gallery"
                testId="full-queue-matching-gallery"
                onSelect={(picked) => {
                  onSelectTrack(picked.track);
                }}
              />
            ) : (
              <div className="py-12 px-6 text-center space-y-3">
                <p className="text-[13px] font-normal text-[#8b8b93]">
                  {smartAutoplayEnabled
                    ? 'No matching songs ready yet for this track.'
                    : 'Matching songs are currently turned off.'}
                </p>
                <button
                  type="button"
                  onClick={onToggleSmartAutoplay}
                  className="h-9 px-4 rounded-full bg-[#e86f3f] text-[#111113] text-[12px] font-medium cursor-pointer active:scale-95 transition"
                >
                  {smartAutoplayEnabled ? 'Refresh Matching' : 'Enable Matching Songs'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderLyricsPanel = () => (
    <div className="rounded-2xl border border-white/12 bg-[#101013] p-4 pb-6" data-testid="player-lyrics-panel">
      {lyricsLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-[#9d9ca3]">
          <Loader2 className="w-6 h-6 animate-spin text-[#e86f3f]" />
          <span className="text-xs font-medium">Loading synced lyrics…</span>
        </div>
      ) : lyrics.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-center px-6">
          <Mic2 className="w-7 h-7 text-[#9d9ca3]/60" />
          <div className="text-sm font-semibold text-[#f5f4f0]">No synced lyrics found</div>
          <p className="text-xs text-[#9d9ca3] max-w-xs">
            This track doesn&apos;t have time-synced lyrics yet.
          </p>
          {onRetryLyrics && (
            <button
              type="button"
              onClick={onRetryLyrics}
              className="mt-1 h-9 px-4 rounded-full border border-white/14 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-[#f5f4f0] cursor-pointer transition"
            >
              Retry Lyrics
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          {lyricsSource && (
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9d9ca3] mb-3 px-1">
              Source · {lyricsSource}
            </div>
          )}
          {lyrics.map((line, i) => {
            const isActive = i === activeLyricIdx;
            const isPast = activeLyricIdx >= 0 && i < activeLyricIdx;
            return (
              <button
                key={`${line.timeSec}-${i}`}
                ref={isActive ? activeLyricRef : null}
                type="button"
                onClick={() => onSeek(line.timeSec)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                  isActive
                    ? 'border-white/18 bg-[#212128] text-[#ffffff] text-[19px] sm:text-[21px] font-bold leading-snug'
                    : isPast
                      ? 'border-transparent text-[#b8b8c2] text-[15px] font-medium hover:text-[#f5f4f0] hover:bg-[#19191f]'
                      : 'border-transparent text-[#e2e2ea] text-[15px] font-medium hover:text-[#f5f4f0] hover:bg-[#19191f]'
                }`}
              >
                {line.text}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const playerControls = track && (
    <div className="rounded-[24px] border border-white/14 bg-[#101013] px-4 sm:px-5 pt-4 pb-4 space-y-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.72)]">
      {/* Crisp high-contrast Track Title + Artist + Like */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[#f5f4f0] truncate leading-tight">
            {track.title}
          </h2>
          <div className="text-[13.5px] text-[#c4c3bd] truncate mt-1">
            <ArtistLinks artist={track.artist} onOpenArtist={onOpenArtist} />
          </div>
          {liveLyricStage.currentLine && isPlaying && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('lyrics');
                setDesktopSideTab('lyrics');
              }}
              className="mt-1.5 text-[11.5px] text-[#f08b5f] truncate block max-w-full text-left cursor-pointer hover:underline"
            >
              {liveLyricStage.currentLine.text}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleLike(track.id)}
          aria-label={track.liked ? 'Unlike track' : 'Like track'}
          className="w-10 h-10 rounded-full border border-white/14 bg-[#1a1a20] hover:bg-[#24242c] flex items-center justify-center text-[#f5f4f0] active:scale-90 transition cursor-pointer shrink-0"
        >
          <Heart className={`w-[18px] h-[18px] ${track.liked ? 'fill-[#e86f3f] text-[#e86f3f]' : ''}`} />
        </button>
      </div>

      {/* Live Source Status Row + Interactive Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
              activeIsEmbed
                ? 'border-[#e86f3f]/50 bg-[#2a1a14] text-[#f8d2c1]'
                : 'border-white/16 bg-[#1e1e24] text-[#f5f4f0]'
            }`}
          >
            {activeIsEmbed ? <Monitor className="w-2.5 h-2.5 text-[#f08b5f]" /> : <Headphones className="w-2.5 h-2.5 text-[#f08b5f]" />}
            {activeIsEmbed ? 'FG Embed' : 'BG Play'}
          </span>
          {streamSourceLabel && (
            <span className="text-[11px] font-mono text-[#9d9ca3] truncate">
              {streamSourceLabel}
            </span>
          )}
        </div>

        {audioSources.length > 0 && onSwitchSource && (
          <TrackSourceSwitcher
            sources={audioSources}
            activeSourceLabel={streamSourceLabel || null}
            switching={switchingSource}
            compact
            usePortal
            availability={sourceAvailability}
            availabilityLoading={sourceAvailabilityLoading}
            onProbeAvailability={onProbeSourceAvailability}
            onSwitchSource={onSwitchSource}
            onOpenSettings={onOpenSourceSettings}
          />
        )}
      </div>

      {/* Crisp Seek Bar */}
      <div className="space-y-1.5 pt-0.5">
        <div className="relative h-5 flex items-center">
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#e86f3f] rounded-full transition-[width] duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.5}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek track position"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-[#9d9ca3]">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(safeDuration)}</span>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center justify-between px-1 pt-0.5">
        <button
          type="button"
          onClick={onToggleShuffle}
          aria-label="Toggle shuffle"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
            shuffle ? 'text-[#f08b5f] bg-[#e86f3f]/14' : 'text-[#9d9ca3] hover:text-white'
          }`}
        >
          <Shuffle className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track"
          className="w-11 h-11 rounded-full flex items-center justify-center text-[#f5f4f0] hover:bg-white/[0.08] active:scale-90 transition cursor-pointer"
        >
          <SkipBack className="w-5 h-5 fill-current" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="relative w-[62px] h-[62px] rounded-full bg-[#f5f4f0] text-[#111113] flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)] hover:bg-white active:scale-95 transition cursor-pointer"
        >
          <WinterSnowCap season={season} variant="circle" />
          {isBuffering && !isPlaying ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-6 h-6 fill-current" />
          ) : (
            <Play className="w-6 h-6 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label="Next track"
          className="w-11 h-11 rounded-full flex items-center justify-center text-[#f5f4f0] hover:bg-white/[0.08] active:scale-90 transition cursor-pointer"
        >
          <SkipForward className="w-5 h-5 fill-current" />
        </button>

        <div className="relative">
          <RepeatHoldButton
            mode={repeat}
            count={repeatCount}
            popoverOpen={repeatPopoverOpen}
            supportsSlider={Boolean(onSetRepeatMode && onSetRepeatCount)}
            onFallbackClick={onCycleRepeat}
            onTapRepeatOnce={() => {
              if (!onSetRepeatMode || !onSetRepeatCount) return;
              if (repeat === 'one' && repeatCount === 1) {
                onSetRepeatMode('off');
              } else {
                onSetRepeatMode('one');
                onSetRepeatCount(1);
              }
            }}
            onHoldOpenSlider={() => setRepeatPopoverOpen(true)}
            sizeClassName="w-10 h-10"
            iconClassName="w-[18px] h-[18px]"
            activeClassName="text-[var(--kova-signal)] bg-[var(--kova-signal)]/16"
            inactiveClassName="text-[#9d9ca3] hover:text-white"
          />
          {onSetRepeatMode && onSetRepeatCount && (
            <RepeatControlPopover
              open={repeatPopoverOpen}
              mode={repeat}
              count={repeatCount}
              repeatsDone={repeatsDone}
              onChangeMode={onSetRepeatMode}
              onChangeCount={onSetRepeatCount}
              onClose={() => setRepeatPopoverOpen(false)}
              align="right"
              placement="sheet"
            />
          )}
        </div>
      </div>
    </div>
  );

  const MOBILE_PILL_TABS: Array<{
    id: ControllerTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'player', label: 'Player', icon: Disc3 },
    { id: 'lyrics', label: 'Lyrics', icon: Mic2 },
    { id: 'queue', label: 'Queue', icon: ListMusic, badge: totalUpNextCount || undefined },
    { id: 'info', label: 'Info', icon: Info },
  ];

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          data-testid="mobile-now-playing-sheet"
          style={adaptiveBackdrop.surfaceCssVars}
          className={`fixed inset-0 z-50 flex flex-col text-[#f5f4f0] overflow-hidden ${
            activeTab === 'player' ? 'bg-[#0b0b0c]' : 'bg-black lg:bg-[#0b0b0c]'
          }`}
        >
          {/* Poster background image & audio wave show ONLY on the main home player view (never behind Queue, Lyrics, or Info) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className={`absolute inset-0 ${activeTab === 'player' ? 'bg-[#0b0b0c]' : 'bg-black'}`} />
            <div
              className={`absolute inset-x-0 top-0 lg:right-1/2 ${
                activeTab === 'player' ? 'block' : 'hidden lg:block'
              }`}
            >
              <MusicCoverBackdrop
                coverUrl={track.coverUrl}
                alt={track.title}
                variant="sheet"
                palette={adaptiveBackdrop}
                isPlaying={isPlaying}
                testId="mobile-sheet-cover-art"
              />
            </div>
            <div
              className={`absolute inset-0 lg:right-1/2 ${
                activeTab === 'player' ? 'block' : 'hidden lg:block'
              }`}
            >
              {activeTab === 'player' && (
                <ControllerAudioWaveBg
                  isPlaying={isPlaying}
                  getWaveFrame={getWaveFrame}
                  variant="sheet"
                />
              )}
            </div>
            {/* Solid pure black backing strictly behind the desktop right side panes (Lyrics / Queue / Info) */}
            <div className="hidden lg:block absolute inset-y-0 left-1/2 right-0 bg-black" />
          </div>

          {/* Top Bar */}
          <div className="relative z-20 flex items-center justify-between gap-3 px-4 lg:px-8 pt-3.5 pb-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Minimize Now Playing"
              className="w-10 h-10 rounded-full border border-white/16 bg-[#121216] hover:bg-[#1e1e24] flex items-center justify-center text-[#f5f4f0] cursor-pointer transition shrink-0"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            <div className="text-center min-w-0 flex-1 rounded-2xl border border-white/10 bg-[#101013] px-3 py-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c8c8d0]">
                {queueSource?.label || 'Now Playing'}
              </div>
              <div className="text-[12px] font-medium text-[#f5f4f0] truncate max-w-[240px] mx-auto">
                {activeTab === 'lyrics' ? 'Synced Lyrics' : activeTab === 'queue' ? 'Up Next' : activeTab === 'info' ? 'Track Info & Sources' : track.album || 'Single'}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onPlayInWidgetBackground && (
                <button
                  type="button"
                  onClick={onPlayInWidgetBackground}
                  aria-label="Hand off to background widget"
                  title="Hand off to widget"
                  className="hidden sm:flex w-10 h-10 rounded-full border border-white/16 bg-[#121216] hover:bg-[#1e1e24] items-center justify-center text-[#f5f4f0] cursor-pointer transition"
                >
                  <RadioReceiver className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPlaylistPicker(track)}
                aria-label="Add song to playlist"
                className="w-10 h-10 rounded-full border border-white/16 bg-[#121216] hover:bg-[#1e1e24] flex items-center justify-center text-[#f5f4f0] cursor-pointer transition"
              >
                <ListPlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Body — Desktop Split / Mobile Tabbed (NO scroll-past-cover needed!) */}
          <div
            className={`relative z-10 flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(360px,460px)_1fr] lg:gap-8 lg:px-10 max-w-6xl w-full mx-auto overflow-hidden ${
              activeTab === 'queue' ? 'px-0' : 'px-4'
            }`}
          >
            {/* LEFT / MOBILE PLAYER STAGE */}
            <div
              className={`min-h-0 flex-1 flex flex-col justify-between pb-2 lg:pb-6 overflow-y-auto no-scrollbar ${
                activeTab !== 'player' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {/* Open Upper Stage: crisp background cover + animated blur seam shines directly with no redundant boxed cover */}
              <div
                aria-hidden="true"
                className="flex-1 min-h-[220px] sm:min-h-[280px] lg:min-h-[340px]"
              />

              {/* Dedicated Frosted Control Plate (100% readable against ANY cover art!) */}
              <div className="shrink-0 mt-1">{playerControls}</div>
            </div>

            {/* MOBILE NON-PLAYER TABS (Lyrics / Queue / Info) */}
            {activeTab !== 'player' && (
              <div
                className={
                  activeTab === 'queue'
                    ? 'lg:hidden flex-1 min-h-0 flex flex-col overflow-hidden'
                    : 'lg:hidden flex-1 min-h-0 overflow-y-auto no-scrollbar pt-2 pb-4'
                }
              >
                {activeTab === 'lyrics' && renderLyricsPanel()}
                {activeTab === 'queue' && renderQueuePanel(activeTab === 'queue')}
                {activeTab === 'info' && renderInfoPanel()}
              </div>
            )}

            {/* DESKTOP RIGHT PANE (Lyrics / Queue / Info Tabbed) */}
            <div className="hidden lg:flex flex-col min-h-0 pb-6 overflow-hidden">
              <div className="flex items-center gap-1.5 p-1 rounded-full border border-white/10 bg-[#141416] w-fit mb-4 shrink-0">
                {(
                  [
                    { id: 'lyrics', label: 'Lyrics', icon: Mic2 },
                    { id: 'queue', label: `Queue${totalUpNextCount ? ` (${totalUpNextCount})` : ''}`, icon: ListMusic },
                    { id: 'info', label: 'Info & Sources', icon: Info },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const isAct = desktopSideTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDesktopSideTab(t.id)}
                      className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isAct
                          ? 'bg-[#f5f4f0] text-[#111113]'
                          : 'text-[#9d9ca3] hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div
                className={
                  desktopSideTab === 'queue'
                    ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
                    : 'flex-1 min-h-0 overflow-y-auto rounded-2xl border border-white/12 bg-[#0e0e11] p-2'
                }
              >
                {desktopSideTab === 'lyrics' && (
                  <DesktopSyncedLyricsPane
                    track={track}
                    lyrics={lyrics}
                    lyricsLoading={lyricsLoading}
                    lyricsSource={lyricsSource}
                    activeLyricIdx={activeLyricIdx}
                    isPlaying={isPlaying}
                    onSeek={onSeek}
                    onRetryLyrics={onRetryLyrics}
                  />
                )}
                {desktopSideTab === 'queue' && renderQueuePanel(desktopSideTab === 'queue')}
                {desktopSideTab === 'info' && renderInfoPanel()}
              </div>
            </div>
          </div>

          {/* MOBILE BOTTOM PILL NAVIGATION BAR INSIDE MUSIC CONTROLLER */}
          <div
            className={`lg:hidden relative z-20 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0 border-t border-white/10 ${
              activeTab === 'player' ? 'bg-[#0b0b0c]' : 'bg-black'
            }`}
          >
            <div
              role="tablist"
              aria-label="Music controller views"
              data-testid="player-bottom-pill-bar"
              className="relative flex items-center justify-between gap-1 p-1.5 rounded-full border border-white/12 bg-[#161618] shadow-[0_12px_32px_rgba(0,0,0,0.6)] max-w-[400px] mx-auto"
            >
              <WinterSnowCap season={season} variant="bar" />
              {MOBILE_PILL_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`player-tab-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex-1 h-[40px] rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[#f5f4f0] text-[#111113]'
                        : 'text-[#9d9ca3] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                    {tab.badge && !active && (
                      <span className="text-[9px] font-mono opacity-80">{tab.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
