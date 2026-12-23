'use client';

import React, { useEffect, useState } from 'react';
import { KovaWidgetCard } from './FloatingWidget';
import {
  getWidgetElectronBridge,
  readStoredWidgetState,
  sendWidgetCommand,
  subscribeWidgetState,
  type WidgetStateSnapshot,
} from '@/lib/widget-bridge';

const FALLBACK_SNAPSHOT: WidgetStateSnapshot = {
  updatedAt: 0,
  theme: 'dark',
  isPlaying: false,
  isBuffering: false,
  currentTimeSec: 0,
  durationSec: 0,
  qualityMode: 'original',
  activeLyric: '',
  activePlaylistId: null,
  activePlaylistName: 'KOVA',
  currentTrack: null,
  playlists: [],
  tracks: [],
  spectrum: new Array(16).fill(0.1),
};

export function DesktopWidgetView({ initialExpanded = false }: { initialExpanded?: boolean }) {
  const [snapshot, setSnapshot] = useState<WidgetStateSnapshot>(() => FALLBACK_SNAPSHOT);
  const [expanded, setExpanded] = useState(initialExpanded);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const stored = readStoredWidgetState();
    if (stored) queueMicrotask(() => setSnapshot(stored));
    const expandParam = new URLSearchParams(window.location.search).get('expand');
    if (expandParam === '1' || expandParam === 'playlist' || expandParam === 'true') {
      queueMicrotask(() => setExpanded(true));
    }
    return subscribeWidgetState((next) => {
      setSnapshot(next);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (snapshot.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [snapshot.theme]);

  useEffect(() => {
    const desktop = getWidgetElectronBridge();
    if (desktop?.resizeWidgetWindow) {
      void desktop.resizeWidgetWindow(expanded).catch(() => {});
    }
  }, [expanded]);

  const isElectronWidget = Boolean(getWidgetElectronBridge()?.resizeWidgetWindow);

  return (
    <main className="min-h-screen w-full flex items-center justify-center p-2 bg-transparent">
      <div className="w-full max-w-[392px]">
        <KovaWidgetCard
          theme={snapshot.theme}
          track={snapshot.currentTrack}
          isPlaying={snapshot.isPlaying}
          isBuffering={snapshot.isBuffering}
          currentTime={snapshot.currentTimeSec}
          durationSec={snapshot.durationSec}
          qualityMode={snapshot.qualityMode}
          spectrum={snapshot.spectrum}
          activeLyric={snapshot.activeLyric}
          playlists={snapshot.playlists}
          allTracks={snapshot.tracks}
          activePlaylistId={snapshot.activePlaylistId}
          activePlaylistName={snapshot.activePlaylistName}
          repeatMode={snapshot.repeatMode || 'off'}
          shuffle={Boolean(snapshot.shuffle)}
          activeSourceLabel={snapshot.activeSourceLabel || null}
          expandedPlaylist={expanded}
          onToggleExpandedPlaylist={setExpanded}
          compact={compact}
          onToggleCompact={() => setCompact((c) => !c)}
          showDragHandle={!isElectronWidget}
          electronDragRegion={isElectronWidget}
          showPopOutButton={false}
          onClose={() => {
            const desktop = getWidgetElectronBridge();
            if (desktop?.closeWidgetWindow) {
              void desktop.closeWidgetWindow().catch(() => {});
            } else if (typeof window !== 'undefined') {
              window.close();
            }
          }}
          onTogglePlay={() => sendWidgetCommand({ type: 'play-pause' })}
          onPrev={() => sendWidgetCommand({ type: 'prev' })}
          onNext={() => sendWidgetCommand({ type: 'next' })}
          onSeek={(sec) => sendWidgetCommand({ type: 'seek', sec })}
          onSelectTrack={(trackId, playlistId) =>
            sendWidgetCommand({ type: 'select-track', trackId, playlistId })
          }
          onPlayPlaylist={(playlistId, shuffle) =>
            sendWidgetCommand({ type: 'play-playlist', playlistId, shuffle })
          }
          onCyclePlaylist={() => sendWidgetCommand({ type: 'cycle-playlist' })}
          onToggleShuffle={() => sendWidgetCommand({ type: 'toggle-shuffle' })}
          onCycleRepeat={() => sendWidgetCommand({ type: 'toggle-repeat' })}
          onSwitchSource={(sourceId) => sendWidgetCommand({ type: 'switch-source', sourceId })}
          onOpenMainApp={() => sendWidgetCommand({ type: 'open-app', expandPlaylist: expanded })}
        />
      </div>
    </main>
  );
}
