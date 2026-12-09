'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  RotateCcw,
  ListMusic,
  SlidersHorizontal,
  Play,
  Radio,
  MoonStar,
  Gauge,
  Keyboard,
  Shield,
  Headphones,
  Sparkles,
  AudioLines,
  Waves,
  Loader2,
} from 'lucide-react';
import type { EqBands, HeadphoneProfile, QualityMode, SleepTimerMode, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

interface EqQueueDrawerProps {
  open: boolean;
  onClose: () => void;
  qualityMode: QualityMode;
  onSelectQualityMode: (mode: QualityMode) => void;
  spatialAudio: boolean;
  onToggleSpatialAudio: () => void;
  headphoneProfile: HeadphoneProfile;
  onSelectHeadphoneProfile: (profile: HeadphoneProfile) => void;
  crossfadeSec: number;
  onChangeCrossfadeSec: (sec: number) => void;
  autoMix: boolean;
  onToggleAutoMix: () => void;
  eqEnabled: boolean;
  eqBands: EqBands;
  onToggleEqEnabled: () => void;
  onChangeEqBand: (band: keyof EqBands, db: number) => void;
  onApplyPreset: (bands: EqBands) => void;
  backgroundRunning: boolean;
  onToggleBackgroundRunning: () => void;
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  onSelectSleepTimer: (mode: SleepTimerMode) => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  loudnessNorm: boolean;
  onToggleLoudnessNorm: () => void;
  onOpenShortcuts: () => void;
  queue: Track[];
  currentTrackId: string | null;
  onSelectTrack: (track: Track) => void;
  queueSourceLabel?: string;
  autoplayQueue?: Track[];
  autoplayReasons?: Record<string, string>;
  autoplayEnabled?: boolean;
  autoplayLoading?: boolean;
  onToggleAutoplay?: () => void;
  onSelectAutoplayTrack?: (track: Track) => void;
}

const BAND_META: Array<{ key: keyof EqBands; label: string; hz: string }> = [
  { key: 'sub', label: 'SUB', hz: '60Hz' },
  { key: 'low', label: 'LOW', hz: '230Hz' },
  { key: 'mid', label: 'MID', hz: '910Hz' },
  { key: 'presence', label: 'PRES', hz: '3.6k' },
  { key: 'air', label: 'AIR', hz: '12k' },
];

const QUALITY_TIERS: Array<{ id: QualityMode; label: string; spec: string }> = [
  { id: 'original', label: 'Studio Master', spec: '24-bit · 192 kHz' },
  { id: 'lossless_16', label: 'Hi-Fi Studio', spec: '16-bit · 44.1 kHz' },
  { id: 'high_320', label: 'Very High', spec: '320 kbps AAC' },
  { id: 'data_saver', label: 'Data Saver', spec: '160 kbps OPUS' },
];

const HEADPHONE_PROFILES: Array<{ id: HeadphoneProfile; label: string }> = [
  { id: 'flat', label: 'Flat Ref' },
  { id: 'planar', label: 'Planar Mag' },
  { id: 'open_back', label: 'Open-Back' },
  { id: 'iem', label: 'Studio IEM' },
  { id: 'club_bass', label: 'Club Bass' },
  { id: 'vocal', label: 'Vocal Stage' },
];

const QUICK_EQ_PRESETS: Array<{ label: string; bands: EqBands }> = [
  { label: 'Flat', bands: { sub: 0, low: 0, mid: 0, presence: 0, air: 0 } },
  { label: 'Deep Bass', bands: { sub: 5.5, low: 3, mid: -0.5, presence: 1, air: 2 } },
  { label: 'Vocal', bands: { sub: -1, low: 0.5, mid: 3, presence: 3.5, air: 1.5 } },
  { label: 'Late Night', bands: { sub: 2.5, low: 1.5, mid: 0, presence: -1, air: -1.5 } },
];

const SLEEP_OPTIONS: Array<{ id: SleepTimerMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: '15', label: '15m' },
  { id: '30', label: '30m' },
  { id: '45', label: '45m' },
  { id: '60', label: '60m' },
  { id: 'track_end', label: 'End' },
];

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];

export function EqQueueDrawer({
  open,
  onClose,
  qualityMode,
  onSelectQualityMode,
  spatialAudio,
  onToggleSpatialAudio,
  headphoneProfile,
  onSelectHeadphoneProfile,
  crossfadeSec,
  onChangeCrossfadeSec,
  autoMix,
  onToggleAutoMix,
  eqEnabled,
  eqBands,
  onToggleEqEnabled,
  onChangeEqBand,
  onApplyPreset,
  backgroundRunning,
  onToggleBackgroundRunning,
  sleepTimerMode,
  sleepRemainingSec,
  onSelectSleepTimer,
  playbackRate,
  onChangePlaybackRate,
  loudnessNorm,
  onToggleLoudnessNorm,
  onOpenShortcuts,
  queue,
  currentTrackId,
  onSelectTrack,
  queueSourceLabel = 'Active Playback Queue',
  autoplayQueue = [],
  autoplayReasons = {},
  autoplayEnabled = true,
  autoplayLoading = false,
  onToggleAutoplay,
  onSelectAutoplayTrack,
}: EqQueueDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'studio' | 'queue'>('studio');

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 z-40"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            data-testid="eq-drawer"
            className="fixed top-0 right-0 bottom-0 w-full max-w-[420px] z-50 bg-[var(--kova-bg)] text-[var(--kova-text)] border-l border-[var(--kova-line)] flex flex-col"
            aria-label="Platinum Audio Studio, DSP Equalizer, and Queue"
          >
            {/* Redesigned Studio Header */}
            <div className="px-5 pt-4 pb-3.5 bg-[var(--kova-surface)] border-b border-[var(--kova-line)] space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--kova-signal)]/12 border border-[var(--kova-signal)]/30 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-[var(--kova-signal)]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[var(--kova-text)] tracking-tight truncate">
                      Platinum Audio Studio
                    </h2>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)] truncate">
                      Real-Time Web Audio DSP Console
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close audio studio"
                  className="w-9 h-9 rounded-xl flex items-center justify-center border border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] hover:border-[var(--kova-signal)] transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Clean Segmented Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
                <button
                  type="button"
                  onClick={() => setDrawerTab('studio')}
                  className={`h-8 rounded-lg font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    drawerTab === 'studio'
                      ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5" />
                  DSP Rack
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('queue')}
                  className={`h-8 rounded-lg font-mono text-[11px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    drawerTab === 'queue'
                      ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                      : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  Queue ({queue.length})
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {drawerTab === 'studio' ? (
                <>
                  {/* Card 1: Audio Quality Tier */}
                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        Output Resolution
                      </span>
                      <span className="font-mono text-[10px] text-[var(--kova-signal-text)] uppercase">
                        {QUALITY_TIERS.find((t) => t.id === qualityMode)?.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {QUALITY_TIERS.map((tier) => {
                        const active = qualityMode === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => onSelectQualityMode(tier.id)}
                            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)]/10 text-[var(--kova-text)]'
                                : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)] hover:border-[var(--kova-signal)]/50 hover:text-[var(--kova-text)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-[var(--kova-text)]">{tier.label}</span>
                              {active && <span className="w-2 h-2 rounded-sm bg-[var(--kova-signal)] shrink-0" />}
                            </div>
                            <div className="font-mono text-[10px] text-[var(--kova-muted)] mt-1">{tier.spec}</div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Card 2: 5-Band Parametric EQ */}
                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-text)] font-semibold">
                          5-Band Equalizer
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplyPreset({ sub: 0, low: 0, mid: 0, presence: 0, air: 0 })}
                          className="h-7 px-2 rounded-lg border border-[var(--kova-line)] bg-[var(--kova-bg)] font-mono text-[10px] uppercase text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={onToggleEqEnabled}
                          className={`h-7 px-2.5 rounded-lg font-mono text-[10px] uppercase tracking-[0.08em] border transition cursor-pointer ${
                            eqEnabled
                              ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                              : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                          }`}
                        >
                          {eqEnabled ? 'ON' : 'BYPASS'}
                        </button>
                      </div>
                    </div>

                    {/* Quick Presets */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {QUICK_EQ_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onApplyPreset(preset.bands)}
                          className="h-7 px-2 rounded-lg border border-[var(--kova-line)] bg-[var(--kova-bg)] hover:border-[var(--kova-signal)] font-mono text-[10px] text-[var(--kova-text)] transition cursor-pointer truncate"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {/* Recessed Fader Deck */}
                    <div className="rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] p-3.5 space-y-2.5">
                      {BAND_META.map((band) => {
                        const val = eqBands[band.key];
                        return (
                          <div key={band.key} className="grid grid-cols-[52px_1fr_46px] items-center gap-3">
                            <div className="leading-tight">
                              <div className="font-mono text-[10px] font-semibold text-[var(--kova-text)]">
                                {band.label}
                              </div>
                              <div className="font-mono text-[9px] text-[var(--kova-muted)]">{band.hz}</div>
                            </div>
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={0.5}
                              disabled={!eqEnabled}
                              value={val}
                              onChange={(e) => onChangeEqBand(band.key, Number(e.target.value))}
                              aria-label={`${band.label} ${band.hz} gain`}
                              className="w-full accent-[var(--kova-signal)] cursor-pointer disabled:opacity-40"
                            />
                            <span className="font-mono text-[11px] tabular-nums text-right text-[var(--kova-signal-text)] font-medium">
                              {val > 0 ? `+${val}` : val}dB
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Card 3: Spatial Stage & Headphone Tuning */}
                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        <div>
                          <div className="text-xs font-semibold text-[var(--kova-text)]">3D Spatial Soundstage</div>
                          <div className="text-[11px] text-[var(--kova-muted)]">Wide stereo imaging & room depth</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="spatial-audio-toggle"
                        onClick={onToggleSpatialAudio}
                        className={`h-8 px-3 rounded-lg font-mono text-[10px] uppercase border transition cursor-pointer shrink-0 ${
                          spatialAudio
                            ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                            : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                        }`}
                      >
                        {spatialAudio ? '3D ON' : 'STEREO'}
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[var(--kova-line)] space-y-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                        <Headphones className="w-3 h-3 text-[var(--kova-signal)]" />
                        <span>Headphone Tuning</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {HEADPHONE_PROFILES.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSelectHeadphoneProfile(p.id)}
                            className={`h-8 px-2 rounded-lg border font-mono text-[10px] transition cursor-pointer truncate ${
                              headphoneProfile === p.id
                                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                                : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--kova-line)] space-y-2">
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                        <span>Seamless Crossfade</span>
                        <span className="text-[var(--kova-signal-text)] tabular-nums font-semibold">
                          {crossfadeSec}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={1}
                        value={crossfadeSec}
                        onChange={(e) => onChangeCrossfadeSec(Number(e.target.value))}
                        aria-label="Crossfade duration seconds"
                        className="w-full accent-[var(--kova-signal)] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={onToggleAutoMix}
                        className={`w-full h-8 rounded-lg border font-mono text-[10px] uppercase transition cursor-pointer ${
                          autoMix
                            ? 'border-[var(--kova-signal)]/60 bg-[var(--kova-signal)]/10 text-[var(--kova-signal-text)] font-medium'
                            : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                        }`}
                      >
                        AutoMix Transitions: {autoMix ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </section>

                  {/* Card 4: Playback Engine, Sleep Timer & Speed */}
                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-text)]">
                        <Radio className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        <span>Background Engine</span>
                      </div>
                      <button
                        type="button"
                        data-testid="bg-running-toggle"
                        onClick={onToggleBackgroundRunning}
                        className={`h-7 px-3 rounded-lg font-mono text-[10px] uppercase border transition cursor-pointer ${
                          backgroundRunning
                            ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                            : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                        }`}
                      >
                        {backgroundRunning ? 'ACTIVE' : 'OFF'}
                      </button>
                    </div>

                    {/* Sleep Timer */}
                    <div className="pt-3 border-t border-[var(--kova-line)] space-y-2">
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                        <span className="flex items-center gap-1.5">
                          <MoonStar className="w-3 h-3 text-[var(--kova-signal)]" />
                          Sleep Timer
                        </span>
                        <span className="text-[var(--kova-signal-text)] tabular-nums">
                          {sleepTimerMode === 'track_end'
                            ? 'TRACK END'
                            : sleepRemainingSec !== null
                              ? formatTime(sleepRemainingSec)
                              : 'OFF'}
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {SLEEP_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onSelectSleepTimer(opt.id)}
                            className={`h-7 rounded-lg font-mono text-[10px] border transition cursor-pointer ${
                              sleepTimerMode === opt.id
                                ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                                : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Speed & ReplayGain */}
                    <div className="pt-3 border-t border-[var(--kova-line)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[var(--kova-muted)]">
                          <Gauge className="w-3 h-3 text-[var(--kova-signal)]" />
                          Speed
                        </span>
                        <div className="flex gap-1">
                          {SPEED_OPTIONS.map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => onChangePlaybackRate(spd)}
                              className={`h-7 px-2.5 rounded-lg border font-mono text-[10px] cursor-pointer transition ${
                                playbackRate === spd
                                  ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                                  : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={onToggleLoudnessNorm}
                          className={`h-9 rounded-xl border font-mono text-[10px] uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                            loudnessNorm
                              ? 'border-[var(--kova-signal)] text-[var(--kova-signal-text)] bg-[var(--kova-signal)]/10 font-medium'
                              : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                          }`}
                        >
                          <Shield className="w-3 h-3" />
                          ReplayGain {loudnessNorm ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenShortcuts();
                          }}
                          className="h-9 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-bg)] font-mono text-[10px] uppercase text-[var(--kova-text)] hover:border-[var(--kova-signal)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Keyboard className="w-3 h-3 text-[var(--kova-signal)]" />
                          Hotkeys
                        </button>
                      </div>
                    </div>
                  </section>
                </>
              ) : (
                /* Queue Tab */
                <div className="space-y-4">
                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3 space-y-2">
                    <div className="px-1.5 py-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                      <span className="flex items-center gap-1.5 truncate text-[var(--kova-signal-text)]">
                        <ListMusic className="w-3.5 h-3.5 text-[var(--kova-signal)] shrink-0" />
                        <span className="truncate">{queueSourceLabel}</span>
                      </span>
                      <span className="tabular-nums shrink-0">{queue.length} songs</span>
                    </div>
                    <div className="space-y-1">
                      {queue.slice(0, 40).map((item, idx) => {
                        const active = item.id === currentTrackId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectTrack(item)}
                            className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition cursor-pointer border ${
                              active
                                ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/10 text-[var(--kova-text)]'
                                : 'border-transparent hover:bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono text-[10px] tabular-nums w-5 text-center text-[var(--kova-signal-text)] shrink-0">
                                {active ? <Play className="w-3 h-3 fill-current mx-auto" /> : String(idx + 1).padStart(2, '0')}
                              </span>
                              <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-bg)]">
                                <AlbumArt src={item.coverUrl} alt={item.album} sizes="36px" />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className={`text-xs truncate ${
                                    active ? 'font-semibold text-[var(--kova-signal-text)]' : 'text-[var(--kova-text)]'
                                  }`}
                                >
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-[var(--kova-muted)] truncate">{item.artist}</div>
                              </div>
                            </div>
                            <span className="font-mono text-[10px] tabular-nums shrink-0 text-[var(--kova-muted)]">
                              {formatTime(item.durationSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-text)] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                        Smart Autoplay · Matched to Taste
                      </span>
                      {onToggleAutoplay && (
                        <button
                          type="button"
                          onClick={onToggleAutoplay}
                          className={`h-6 px-2.5 rounded-lg border font-mono text-[10px] uppercase transition cursor-pointer ${
                            autoplayEnabled
                              ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                              : 'border-[var(--kova-line)] bg-[var(--kova-bg)] text-[var(--kova-muted)]'
                          }`}
                        >
                          {autoplayEnabled ? 'ON' : 'OFF'}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--kova-muted)] leading-snug">
                      Non-playlist recommendations queued automatically after this set finishes.
                    </p>
                    {autoplayLoading ? (
                      <div className="py-4 flex items-center gap-2 font-mono text-xs text-[var(--kova-muted)]">
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--kova-signal)]" />
                        <span>Finding taste-matched songs...</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {autoplayQueue.slice(0, 12).map((item) => (
                          <button
                            key={`eq-auto-${item.id}`}
                            type="button"
                            onClick={() => (onSelectAutoplayTrack ? onSelectAutoplayTrack(item) : onSelectTrack(item))}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left hover:bg-[var(--kova-surface-alt)] transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-bg)]">
                                <AlbumArt src={item.coverUrl} alt={item.album} sizes="36px" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[var(--kova-text)] truncate">{item.title}</div>
                                <div className="text-[11px] text-[var(--kova-muted)] truncate">
                                  {item.artist}
                                  {autoplayReasons[item.id] ? ` · ${autoplayReasons[item.id]}` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-[10px] tabular-nums shrink-0 text-[var(--kova-muted)]">
                              {formatTime(item.durationSec)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
