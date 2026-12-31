'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  ListEnd,
  ListMusic,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { QueueSourceInfo, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';

interface SpotifyQueuePanelProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  userQueue: Track[];
  upcomingContextTracks: Track[];
  earlierContextTracks?: Track[];
  queueSource: QueueSourceInfo;
  smartAutoplayEnabled: boolean;
  smartAutoplayTracks: Track[];
  smartAutoplayReasons?: Record<string, string>;
  onToggleSmartAutoplay: () => void;
  onSelectTrack: (track: Track) => void;
  onPlayFromUserQueue: (track: Track) => void;
  onRemoveFromUserQueue: (trackId: string) => void;
  onReorderUserQueue: (fromIndex: number, toIndex: number) => void;
  onClearUserQueue: () => void;
  onRemoveFromContextQueue: (trackId: string) => void;
  onReorderContextQueue: (fromIndex: number, toIndex: number) => void;
  onAddToUserQueue: (track: Track) => void;
  onOpenArtist?: (artistName: string) => void;
  compact?: boolean;
}

export function SpotifyQueuePanel({
  currentTrack,
  isPlaying,
  userQueue,
  upcomingContextTracks,
  earlierContextTracks = [],
  queueSource,
  smartAutoplayEnabled,
  smartAutoplayTracks,
  smartAutoplayReasons = {},
  onToggleSmartAutoplay,
  onSelectTrack,
  onPlayFromUserQueue,
  onRemoveFromUserQueue,
  onReorderUserQueue,
  onClearUserQueue,
  onRemoveFromContextQueue,
  onReorderContextQueue,
  onAddToUserQueue,
  onOpenArtist,
  compact = false,
}: SpotifyQueuePanelProps) {
  const [dragSection, setDragSection] = useState<'user' | 'context' | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const handleDrop = (section: 'user' | 'context', toIndex: number) => {
    if (dragSection === section && dragFromIdx !== null && dragFromIdx !== toIndex) {
      if (section === 'user') {
        onReorderUserQueue(dragFromIdx, toIndex);
      } else {
        onReorderContextQueue(dragFromIdx, toIndex);
      }
    }
    setDragSection(null);
    setDragFromIdx(null);
    setDragOverIdx(null);
  };

  return (
    <div
      data-testid="spotify-queue-panel"
      className={compact ? 'space-y-4' : 'space-y-5'}
    >
      {/* Queue Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[var(--kova-signal)]" />
          <h3 className="text-sm font-semibold tracking-tight text-[var(--kova-text)]">
            Play Queue
          </h3>
        </div>
        <span className="text-[11px] font-medium text-[var(--kova-muted)] tabular-nums">
          {userQueue.length + upcomingContextTracks.length + earlierContextTracks.length} in queue
        </span>
      </div>

      {/* 1. Now Playing */}
      {currentTrack && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)]">
            Now Playing
          </div>
          <div
            data-testid="queue-now-playing-row"
            className="flex items-center gap-3 p-2.5 rounded-2xl border border-[var(--kova-signal)]/55 bg-[var(--kova-surface-alt)]"
          >
            <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 shadow-sm">
              <AlbumArt src={currentTrack.coverUrl} alt={currentTrack.title} sizes="44px" />
              {isPlaying && (
                <div className="absolute inset-0 bg-black/35 flex items-end justify-center gap-[2px] pb-2">
                  <span className="w-[3px] h-2.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                  <span className="w-[3px] h-3.5 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                  <span className="w-[3px] h-2 bg-[var(--kova-signal)] rounded-full animate-pulse" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[var(--kova-signal)] truncate leading-snug">
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-[var(--kova-muted)] truncate leading-snug">
                <ArtistLinks artist={currentTrack.artist} onOpenArtist={onOpenArtist} />
              </div>
            </div>
            <span className="text-[11px] text-[var(--kova-muted)] tabular-nums shrink-0">
              {formatTime(currentTrack.durationSec)}
            </span>
          </div>
        </div>
      )}

      {/* 2. Next in Queue (User Priority Queue) */}
      {userQueue.length > 0 && (
        <div className="space-y-1.5" data-testid="queue-priority-section">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
              Next in Queue ({userQueue.length})
            </span>
            <button
              type="button"
              onClick={onClearUserQueue}
              data-testid="queue-clear-priority-btn"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--kova-muted)] hover:text-rose-400 transition cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear queue
            </button>
          </div>

          <div className="space-y-1">
            {userQueue.map((track, idx) => (
              <div
                key={`uq-${track.id}-${idx}`}
                draggable
                onDragStart={() => {
                  setDragSection('user');
                  setDragFromIdx(idx);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragSection === 'user') setDragOverIdx(idx);
                }}
                onDrop={() => handleDrop('user', idx)}
                onDragEnd={() => {
                  setDragSection(null);
                  setDragFromIdx(null);
                  setDragOverIdx(null);
                }}
                data-testid="queue-priority-item"
                className={`group flex items-center gap-2 p-2 rounded-xl border transition-all ${
                  dragSection === 'user' && dragOverIdx === idx
                    ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/10'
                    : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]'
                }`}
              >
                <span
                  className="text-[var(--kova-muted)]/60 cursor-grab active:cursor-grabbing shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                <button
                  type="button"
                  onClick={() => onPlayFromUserQueue(track)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    <AlbumArt src={track.coverUrl} alt={track.title} sizes="36px" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--kova-text)] truncate">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {track.artist}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderUserQueue(idx, idx - 1)}
                    aria-label={`Move ${track.title} up in queue`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === userQueue.length - 1}
                    onClick={() => onReorderUserQueue(idx, idx + 1)}
                    aria-label={`Move ${track.title} down in queue`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromUserQueue(track.id)}
                    aria-label={`Remove ${track.title} from queue`}
                    data-testid="queue-remove-priority-btn"
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Next From: [Active Playlist / Endless Mix / Artist] */}
      <div className="space-y-1.5" data-testid="queue-context-section">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)] truncate">
            Next From: <span className="text-[var(--kova-text)]">{queueSource.label}</span>
          </span>
        </div>

        {upcomingContextTracks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--kova-glass-border)] bg-[var(--kova-surface)] px-3 py-4 text-center text-xs text-[var(--kova-muted)]">
            No more tracks left in this list. Add songs to Queue or turn on Autoplay below.
          </div>
        ) : (
          <div className="space-y-1">
            {upcomingContextTracks.map((track, idx) => (
              <div
                key={`ctx-${track.id}-${idx}`}
                draggable
                onDragStart={() => {
                  setDragSection('context');
                  setDragFromIdx(idx);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragSection === 'context') setDragOverIdx(idx);
                }}
                onDrop={() => handleDrop('context', idx)}
                onDragEnd={() => {
                  setDragSection(null);
                  setDragFromIdx(null);
                  setDragOverIdx(null);
                }}
                data-testid="queue-context-item"
                className={`group flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                  dragSection === 'context' && dragOverIdx === idx
                    ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/10'
                    : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]'
                }`}
              >
                <span className="text-[11px] font-mono text-[var(--kova-muted)] w-4 text-center tabular-nums shrink-0 group-hover:hidden">
                  {idx + 1}
                </span>
                <span
                  className="hidden group-hover:flex text-[var(--kova-muted)] cursor-grab active:cursor-grabbing w-4 justify-center shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                <button
                  type="button"
                  onClick={() => onSelectTrack(track)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    <AlbumArt src={track.coverUrl} alt={track.title} sizes="36px" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--kova-text)] truncate">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {track.artist}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderContextQueue(idx, idx - 1)}
                    aria-label={`Move ${track.title} up`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === upcomingContextTracks.length - 1}
                    onClick={() => onReorderContextQueue(idx, idx + 1)}
                    aria-label={`Move ${track.title} down`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:bg-[var(--kova-surface-alt)] disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromContextQueue(track.id)}
                    aria-label={`Remove ${track.title} from upcoming`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--kova-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] text-[var(--kova-muted)] tabular-nums shrink-0 sm:group-hover:hidden">
                  {formatTime(track.durationSec)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3b. Earlier in Playlist (Full Active Context Visibility) */}
      {earlierContextTracks.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-[var(--kova-glass-border)]/60" data-testid="queue-earlier-section">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-muted)] truncate">
              Earlier in Playlist ({earlierContextTracks.length})
            </span>
          </div>
          <div className="space-y-1">
            {earlierContextTracks.map((track, idx) => (
              <div
                key={`ear-${track.id}-${idx}`}
                data-testid="queue-earlier-item"
                className="group flex items-center gap-2 p-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] transition-colors"
              >
                <span className="text-[11px] font-mono text-[var(--kova-muted)] w-5 text-center tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTrack(track)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    <AlbumArt src={track.coverUrl} alt={track.title} sizes="36px" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--kova-text)] truncate">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {track.artist}
                    </div>
                  </div>
                </button>
                <span className="text-[11px] text-[var(--kova-muted)] tabular-nums shrink-0">
                  {formatTime(track.durationSec)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Smart Autoplay */}
      <div className="pt-3 border-t border-[var(--kova-glass-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--kova-text)] truncate">
              Autoplay Similar Music
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={smartAutoplayEnabled}
            onClick={onToggleSmartAutoplay}
            className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 cursor-pointer border ${
              smartAutoplayEnabled
                ? 'bg-[var(--kova-signal)] border-[var(--kova-signal)]'
                : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                smartAutoplayEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {smartAutoplayEnabled && smartAutoplayTracks.length > 0 && (
          <div className="space-y-1">
            {smartAutoplayTracks.slice(0, 8).map((track) => (
              <div
                key={`ap-${track.id}`}
                className="group flex items-center gap-2.5 p-2 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] transition"
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(track)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    <AlbumArt src={track.coverUrl} alt={track.title} sizes="36px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--kova-text)] truncate">
                      {track.title}
                    </div>
                    <div className="text-[11px] text-[var(--kova-muted)] truncate">
                      {track.artist}
                      {smartAutoplayReasons[track.id] ? ` · ${smartAutoplayReasons[track.id]}` : ''}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onAddToUserQueue(track)}
                  aria-label={`Add ${track.title} to queue`}
                  title="Add to Queue"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] hover:bg-[var(--kova-glass-strong)] transition cursor-pointer shrink-0"
                >
                  <ListEnd className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
