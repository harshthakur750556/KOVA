'use client';

import React from 'react';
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
} from 'lucide-react';
import type { EqBands, SleepTimerMode, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';

interface EqQueueDrawerProps {
  open: boolean;
  onClose: () => void;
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
}

const BAND_META: Array<{ key: keyof EqBands; label: string; hz: string }> = [
  { key: 'sub', label: 'SUB', hz: '60 Hz' },
  { key: 'low', label: 'LOW', hz: '230 Hz' },
  { key: 'mid', label: 'MID', hz: '910 Hz' },
  { key: 'presence', label: 'PRES', hz: '3.6 kHz' },
  { key: 'air', label: 'AIR', hz: '12 kHz' },
];

const EQ_PRESETS: Array<{ name: string; bands: EqBands }> = [
  { name: 'Flat Reference', bands: { sub: 0, low: 0, mid: 0, presence: 0, air: 0 } },
  { name: 'Planar Warm', bands: { sub: 3, low: 2, mid: 0, presence: -1, air: 2 } },
  { name: 'Studio Monitor', bands: { sub: 1, low: 0, mid: 1, presence: 2, air: 1 } },
  { name: 'Late Night', bands: { sub: 4, low: 2, mid: -2, presence: 1, air: 3 } },
];

const SLEEP_OPTIONS: Array<{ id: SleepTimerMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: '15', label: '15m' },
  { id: '30', label: '30m' },
  { id: '45', label: '45m' },
  { id: '60', label: '60m' },
  { id: 'track_end', label: 'Track End' },
];

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];

export function EqQueueDrawer({
  open,
  onClose,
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
}: EqQueueDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 z-40"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            data-testid="eq-drawer"
            className="fixed top-0 right-0 bottom-0 w-full max-w-[390px] z-50 bg-[var(--kova-surface)] text-[var(--kova-text)] border-l border-[var(--kova-line)] flex flex-col"
            aria-label="DSP Equalizer, Background Engine, and Playback Queue"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--kova-line)] flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#ff5a1f]" />
                <span>DSP · Background · Queue</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="w-8 h-8 flex items-center justify-center border border-[var(--kova-line)] text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Background Engine & Hardware Utilities */}
              <section className="space-y-3 border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-text)]">
                    <Radio className="w-3.5 h-3.5 text-[#ff5a1f]" />
                    <span>Background Engine (Spotify-Style)</span>
                  </div>
                  <button
                    type="button"
                    data-testid="bg-running-toggle"
                    onClick={onToggleBackgroundRunning}
                    className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] border transition cursor-pointer ${
                      backgroundRunning
                        ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                        : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
                    }`}
                  >
                    {backgroundRunning ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--kova-muted)] leading-relaxed">
                  Keeps playback running across tab switches, lockscreen Media Session controls, Wake Lock, and Electron System Tray on close.
                </p>

                {/* Sleep Timer */}
                <div className="pt-2 border-t border-[var(--kova-line)] space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                    <span className="flex items-center gap-1.5">
                      <MoonStar className="w-3 h-3 text-[#ff5a1f]" />
                      Sleep Timer
                    </span>
                    <span className="text-[var(--kova-signal-text)] tabular-nums">
                      {sleepTimerMode === 'track_end'
                        ? 'END OF TRACK'
                        : sleepRemainingSec !== null
                          ? formatTime(sleepRemainingSec)
                          : 'OFF'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {SLEEP_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelectSleepTimer(opt.id)}
                        className={`py-1 font-mono text-[10px] uppercase border transition cursor-pointer ${
                          sleepTimerMode === opt.id
                            ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                            : 'border-[var(--kova-line)] bg-[var(--kova-surface)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Speed + ReplayGain + Hotkeys */}
                <div className="pt-2 border-t border-[var(--kova-line)] space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
                    <span className="flex items-center gap-1.5">
                      <Gauge className="w-3 h-3 text-[#ff5a1f]" />
                      Playback Speed
                    </span>
                    <div className="flex gap-1">
                      {SPEED_OPTIONS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => onChangePlaybackRate(spd)}
                          className={`px-2 py-0.5 border font-mono text-[10px] cursor-pointer ${
                            playbackRate === spd
                              ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                              : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={onToggleLoudnessNorm}
                      className={`flex-1 py-1.5 px-2.5 border font-mono text-[10px] uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        loudnessNorm
                          ? 'border-[#ff5a1f] text-[var(--kova-signal-text)] bg-[#ff5a1f]/10'
                          : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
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
                      className="py-1.5 px-2.5 border border-[var(--kova-line)] font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-text)] hover:border-[#ff5a1f] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Keyboard className="w-3 h-3 text-[#ff5a1f]" />
                      Hotkeys
                    </button>
                  </div>
                </div>
              </section>

              {/* DSP EQ Controls */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={onToggleEqEnabled}
                    className={`px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] border transition cursor-pointer ${
                      eqEnabled
                        ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                        : 'border-[var(--kova-line)] text-[var(--kova-muted)]'
                    }`}
                  >
                    {eqEnabled ? '5-BAND DSP ACTIVE' : 'BYPASS (BIT-DIRECT)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyPreset({ sub: 0, low: 0, mid: 0, presence: 0, air: 0 })}
                    className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)] hover:text-[var(--kova-text)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {EQ_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => onApplyPreset(p.bands)}
                      className="px-2.5 py-1.5 border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--kova-text)] hover:border-[#ff5a1f] transition text-left cursor-pointer"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                <div className="space-y-3 border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-4">
                  {BAND_META.map((band) => {
                    const val = eqBands[band.key];
                    return (
                      <div key={band.key} className="grid grid-cols-[54px_1fr_42px] items-center gap-3">
                        <div className="leading-tight">
                          <div className="font-mono text-[10px] text-[#eeede6]">{band.label}</div>
                          <div className="font-mono text-[9px] text-[#8a8880]">{band.hz}</div>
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
                          className="w-full accent-[#ff5a1f] cursor-pointer disabled:opacity-40"
                        />
                        <span className="font-mono text-[11px] tabular-nums text-right text-[#ff7a49]">
                          {val > 0 ? `+${val}` : val} dB
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Queue */}
              <section className="space-y-3">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
                  <span className="flex items-center gap-1.5">
                    <ListMusic className="w-3.5 h-3.5 text-[#ff5a1f]" />
                    Up Next Queue
                  </span>
                  <span className="tabular-nums">{queue.length} Masters</span>
                </div>
                <div className="divide-y divide-[var(--kova-line)] border border-[var(--kova-line)]">
                  {queue.map((item, idx) => {
                    const active = item.id === currentTrackId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTrack(item)}
                        className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                          active
                            ? 'bg-[var(--kova-surface-alt)] text-[var(--kova-text)]'
                            : 'hover:bg-[var(--kova-surface-alt)]/50 text-[var(--kova-muted)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[10px] tabular-nums w-5 text-[var(--kova-signal-text)]">
                            {active ? <Play className="w-3 h-3 fill-current" /> : String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <div className={`text-xs truncate ${active ? 'font-medium text-[var(--kova-text)]' : ''}`}>
                              {item.title}
                            </div>
                            <div className="font-mono text-[10px] text-[var(--kova-muted)] truncate">
                              {item.artist} · {item.codec}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[10px] tabular-nums shrink-0">
                          {formatTime(item.durationSec)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
