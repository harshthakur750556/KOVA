'use client';

import React from 'react';
import {
  Sun,
  Moon,
  MonitorSmartphone,
  Cloud,
  Radio,
  SlidersHorizontal,
  Keyboard,
  ArrowUpRight,
  HardDrive,
} from 'lucide-react';
import type {
  AudioSourceId,
  AudioSourcesState,
  NavSection,
  ThemeMode,
} from '@/lib/types';
import { formatBytes } from '@/lib/audio-utils';
import type { FeedbackCategory } from '@/lib/feedback';
import { CreatorProfileCard } from './CreatorProfileCard';
import { FeedbackSectionCard } from './FeedbackSectionCard';
import { AudioSourcesPanel } from './AudioSourcesPanel';

interface SettingsHubViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  sourcesState: AudioSourcesState;
  onToggleSource: (id: AudioSourceId) => void;
  onMoveSource: (id: AudioSourceId, direction: 'up' | 'down') => void;
  onAddAddon: (name: string, url: string) => string | null;
  onToggleAddon: (id: string) => void;
  onRemoveAddon: (id: string) => void;
  backgroundRunning: boolean;
  onToggleBackgroundRunning: () => void;
  cloudUserName: string | null;
  totalTracks: number;
  offlineCount: number;
  usedBytes: number;
  githubHandle: string;
  onNavigate: (nav: NavSection) => void;
  onOpenAudioStudio: () => void;
  onOpenShortcuts: () => void;
  onPersistFeedback?: (entry: {
    id: string;
    rating: number;
    category: FeedbackCategory;
    message: string;
    senderAlias: string;
    createdAt: string;
  }) => Promise<void>;
}

export function SettingsHubView({
  theme,
  onToggleTheme,
  sourcesState,
  onToggleSource,
  onMoveSource,
  onAddAddon,
  onToggleAddon,
  onRemoveAddon,
  backgroundRunning,
  onToggleBackgroundRunning,
  cloudUserName,
  totalTracks,
  offlineCount,
  usedBytes,
  githubHandle,
  onNavigate,
  onOpenAudioStudio,
  onOpenShortcuts,
  onPersistFeedback,
}: SettingsHubViewProps) {
  return (
    <div className="space-y-7 max-w-6xl" data-testid="settings-hub-view">
      {/* Settings Header */}
      <header className="space-y-1.5 border-b border-[var(--kova-line)] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-signal-text)]">
          Sources · Playback · Appearance · Apps · Services · Feedback
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
          Settings
        </h1>
        <p className="text-xs sm:text-sm text-[var(--kova-muted)]">
          Manage full-track audio sources, background running, appearance, native installers, and feedback. Seasonal atmosphere adapts automatically.
        </p>
      </header>

      {/* BitChord-Style Ordered Full-Track Audio Sources Manager */}
      <AudioSourcesPanel
        state={sourcesState}
        onToggleSource={onToggleSource}
        onMoveSource={onMoveSource}
        onAddAddon={onAddAddon}
        onToggleAddon={onToggleAddon}
        onRemoveAddon={onRemoveAddon}
      />

      {/* Subsection Cards Grid (Clean tactile cards, zero Dev/Repo links) */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Playback & Background Running */}
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center">
                <SlidersHorizontal className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <button
                type="button"
                onClick={onOpenAudioStudio}
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-signal-text)] hover:underline cursor-pointer"
              >
                Open Audio Studio
              </button>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Playback & Background</h2>

            {/* Web Background Running Toggle Switch */}
            <div className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)]/80 px-3 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--kova-text)]">Background Running</div>
                <div className="text-[11px] text-[var(--kova-muted)] leading-snug">
                  Keep playing in background tabs & hold last song on reload
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={backgroundRunning}
                data-testid="settings-bg-running-toggle"
                onClick={onToggleBackgroundRunning}
                aria-label="Toggle Web Background Running"
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                  backgroundRunning
                    ? 'bg-emerald-500 border-emerald-400/50'
                    : 'bg-[var(--kova-surface-alt)] border-[var(--kova-line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                    backgroundRunning ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
              Full-length verified audio streams with crisp song cover art and synced lyrics — zero distracting video overlays.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--kova-line)]/70">
            <span className="font-mono text-[10px] uppercase text-[var(--kova-muted)]">
              Media Session: <span className="text-[var(--kova-signal-text)]">{backgroundRunning ? 'Active' : 'Standard'}</span>
            </span>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              Hotkeys
            </button>
          </div>
        </div>

        {/* Card 2: Appearance & Theme */}
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center">
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5 text-[var(--kova-signal)]" />
                ) : (
                  <Sun className="w-5 h-5 text-[var(--kova-signal)]" />
                )}
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                {theme === 'dark' ? 'Obsidian Dark' : 'Braun Light'}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Appearance</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Every hero element, wave visualizer, card, and drawer adapts seamlessly between dark and light studios, with automatic seasonal mood accents.
            </p>
          </div>

          <button
            type="button"
            data-testid="settings-theme-toggle"
            onClick={onToggleTheme}
            className="w-full h-10 rounded-xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase tracking-[0.08em] text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--kova-signal)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--kova-signal)]" />}
            Switch to {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        {/* Card 3: Native Apps & Installers */}
        <button
          type="button"
          data-testid="settings-card-apps"
          onClick={() => onNavigate('platforms')}
          className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/30 flex items-center justify-center">
                <MonitorSmartphone className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Apps & Downloads</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Download native Android APK, iOS, and Windows EXE installers directly from the latest KOVA release.
            </p>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
            APK · iOS · EXE
          </div>
        </button>

        {/* Card 4: Music Services & Scraper Sync */}
        <button
          type="button"
          data-testid="settings-card-services"
          onClick={() => onNavigate('harvest')}
          className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center">
                <Radio className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Music Services & Sync</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Import and scrape playlists directly from Spotify, YouTube Music, Apple Music, or SoundCloud links.
            </p>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
            Keyless Multi-Service Scraper
          </div>
        </button>

        {/* Card 5: Cloud Sync */}
        <button
          type="button"
          data-testid="settings-card-cloud"
          onClick={() => onNavigate('sync')}
          className="group rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:border-[var(--kova-signal)] p-5 text-left transition cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center">
                <Cloud className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--kova-muted)] group-hover:text-[var(--kova-signal)] transition" />
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Cloud Sync</h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              Keep playlists, listening insights, and playback preferences synced across devices via Firestore.
            </p>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
            {cloudUserName ? `Linked · ${cloudUserName}` : 'Ready to Connect'}
          </div>
        </button>

        {/* Card 6: Offline Cache & Audio Engine */}
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-[var(--kova-surface-alt)] border border-[var(--kova-line)] flex items-center justify-center">
                <HardDrive className="w-5 h-5 text-[var(--kova-signal)]" />
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[var(--kova-muted)]">
                {formatBytes(usedBytes)}
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--kova-text)]">Offline Cache & Engine</h2>
            <p className="text-xs text-[var(--kova-muted)] tabular-nums">
              {offlineCount} of {totalTracks} synced songs cached locally for zero-latency playback.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAudioStudio}
            className="w-full h-10 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] font-mono text-xs uppercase text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Configure Audio Engine
          </button>
        </div>
      </section>

      {/* Creator Card ("About xeno" with live GitHub Profile) */}
      <CreatorProfileCard githubHandle={githubHandle} />

      {/* Private Star Rating & Feedback Section */}
      <FeedbackSectionCard onPersistCloud={onPersistFeedback} />
    </div>
  );
}
