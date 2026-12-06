'use client';

import React from 'react';
import Image from 'next/image';
import {
  Monitor,
  Smartphone,
  Watch,
  Cpu,
  Download,
  GitBranch,
  Play,
  Pause,
  PictureInPicture2,
  ExternalLink,
  Radio,
  Mic2,
} from 'lucide-react';
import type { QualityMode, Track } from '@/lib/types';
import { formatCodecBadge, formatTime } from '@/lib/audio-utils';

interface DeviceShowcasePanelProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  qualityMode: QualityMode;
  spectrum: number[];
  activeLyric: string;
  backgroundRunning: boolean;
  onTogglePlay: () => void;
  onLaunchWidget: () => void;
  onPopOutDocumentPip: () => void;
  onToggleBackgroundRunning: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const BUILD_TARGETS = [
  { os: 'macOS (Apple Silicon & Intel)', artifact: 'KOVA-mac.dmg', engine: 'Electron + System Tray + CoreAudio' },
  { os: 'Windows 11 / 10 (x64)', artifact: 'KOVA-Setup.exe', engine: 'Electron + Background Tray + WASAPI' },
  { os: 'Linux (x64 / ARM64)', artifact: 'KOVA.AppImage', engine: 'Electron + PipeWire + Global Keys' },
  { os: 'Android & Lossless DAPs', artifact: 'KOVA-android.apk', engine: 'Capacitor + Home Widget + USB-DAC' },
  { os: 'iOS / CarPlay / Watch', artifact: 'KOVA-ios.ipa', engine: 'Capacitor + Lockscreen + Live Widget' },
  { os: 'Web Browser (Zero Install)', artifact: 'PWA Service Worker', engine: 'Document PiP Widget + Background Daemon' },
];

export function DeviceShowcasePanel({
  track,
  isPlaying,
  currentTime,
  qualityMode,
  spectrum,
  activeLyric,
  backgroundRunning,
  onTogglePlay,
  onLaunchWidget,
  onPopOutDocumentPip,
  onToggleBackgroundRunning,
  canInstallPwa,
  onInstallPwa,
}: DeviceShowcasePanelProps) {
  return (
    <div className="space-y-8 max-w-5xl">
      <header className="space-y-2 border-b border-[var(--kova-line)] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
            Web · Desktop Tray · Mobile · DAP · Mini-Widget
          </div>
          <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
            Cross-Platform Hardware, Widgets & Background Daemon
          </h1>
          <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
            One lossless catalog by xeno running across browsers, Electron background tray apps, Capacitor mobile builds, and floating hardware widgets. Every preview mirrors your live audio deck.
          </p>
        </div>
        {canInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="px-4 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Install Web App Now
          </button>
        )}
      </header>

      {/* Live Widget Studio & Background Daemon Control Strip */}
      <section className="grid md:grid-cols-2 gap-4">
        {/* Live 4x2 Desktop/Home-Screen Widget Preview */}
        <div className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-5 space-y-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#ff7a49]">
            <span className="flex items-center gap-1.5">
              <PictureInPicture2 className="w-3.5 h-3.5" />
              Live 4x2 Hardware Widget
            </span>
            <span className="text-[#8a8880]">DESKTOP / iOS / ANDROID</span>
          </div>

          <div className="border border-[#2b2b2b] bg-[#050505] p-3.5 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="relative w-14 h-14 shrink-0 border border-[#262626] bg-[#111111]">
                {track && (
                  <Image
                    src={track.coverUrl}
                    alt={track.album}
                    fill
                    sizes="56px"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{track?.title || 'Solstice Drift'}</div>
                <div className="font-mono text-[10px] text-[#8a8880] truncate">{track?.artist || 'Klara Vey'}</div>
                <div className="font-mono text-[10px] text-[#ff7a49] tabular-nums mt-0.5">
                  {track ? formatCodecBadge(track, qualityMode) : 'FLAC 24/96'} · {formatTime(currentTime)}
                </div>
              </div>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label="Widget preview play pause"
                className="w-9 h-9 bg-[#ff5a1f] text-[#050505] flex items-center justify-center shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-[#c9c7bf] border-t border-[#1e1e1e] pt-2 truncate">
              <Mic2 className="w-3 h-3 text-[#ff5a1f] shrink-0" />
              <span className="truncate">{activeLyric || 'Bit-perfect synced lyrics active'}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onLaunchWidget}
              className="px-3.5 py-2 bg-[#ff5a1f] text-[#050505] font-mono text-[11px] font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              Launch Floating Widget
            </button>
            <button
              type="button"
              onClick={onPopOutDocumentPip}
              className="px-3.5 py-2 border border-[#2f2f2f] bg-[#121212] text-[#eeede6] hover:border-[#ff5a1f] font-mono text-[11px] uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#ff5a1f]" />
              Pop-Out OS Mini-Player
            </button>
          </div>
        </div>

        {/* Spotify-Style Background Daemon Card */}
        <div className="border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em]">
              <span className="flex items-center gap-1.5 text-[var(--kova-signal-text)]">
                <Radio className="w-3.5 h-3.5" />
                Background Daemon (Like Spotify)
              </span>
              <span className="text-[var(--kova-text)]">{backgroundRunning ? 'ENABLED' : 'PAUSED'}</span>
            </div>
            <h2 className="font-shoulders text-3xl uppercase tracking-wide text-[var(--kova-text)]">
              Zero-Interrupt Background Playback
            </h2>
            <p className="text-xs text-[var(--kova-muted)] leading-relaxed">
              On Web & Mobile, KOVA maintains a silent keep-alive anchor, Screen Wake Lock, and OS lockscreen Media Session position controls across tab switches. On Desktop (Electron), closing the window minimizes KOVA cleanly to your System Tray with global media keys active.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kova-line)] pt-3">
            <span className="font-mono text-[10px] text-[var(--kova-muted)]">
              TRAY + WAKE LOCK + LOCKSCREEN SCRUBBER
            </span>
            <button
              type="button"
              onClick={onToggleBackgroundRunning}
              className={`px-4 py-2 font-mono text-xs uppercase tracking-[0.12em] border transition cursor-pointer ${
                backgroundRunning
                  ? 'border-[#ff5a1f] bg-[#ff5a1f] text-[#050505] font-semibold'
                  : 'border-[var(--kova-line)] text-[var(--kova-text)]'
              }`}
            >
              {backgroundRunning ? 'Background Running: ON' : 'Enable Background Mode'}
            </button>
          </div>
        </div>
      </section>

      {/* Live-Synced Hardware Previews */}
      <section className="grid md:grid-cols-3 gap-5">
        <div className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-5 space-y-4 relative overflow-hidden kova-os-rise">
          <div className="kova-os-sweep pointer-events-none" />
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8a8880]">
            <span className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#ff5a1f]" />
              iOS / Android Phone
            </span>
            <span className="text-[#ff7a49]">LIVE SYNC</span>
          </div>

          <div className="mx-auto w-[196px] border-2 border-[#2c2c2c] bg-[#050505] p-3 space-y-3">
            <div className="relative aspect-square w-full border border-[#222222] bg-[#111111]">
              {track && (
                <Image
                  src={track.coverUrl}
                  alt={track.album}
                  fill
                  sizes="172px"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              )}
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-medium truncate">{track?.title || 'Solstice Drift'}</div>
              <div className="font-mono text-[9px] text-[#8a8880] truncate">{track?.artist || 'Klara Vey'}</div>
              <div className="font-mono text-[9px] text-[#ff7a49] tabular-nums">
                {track ? formatCodecBadge(track, qualityMode) : 'FLAC 24/96'}
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-[9px] tabular-nums text-[#8a8880]">{formatTime(currentTime)}</span>
              <button
                type="button"
                onClick={onTogglePlay}
                className="w-7 h-7 bg-[#ff5a1f] text-[#050505] flex items-center justify-center cursor-pointer"
                aria-label="Toggle playback from phone preview"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
              </button>
              <span className="font-mono text-[9px] tabular-nums text-[#8a8880]">
                {track ? formatTime(track.durationSec) : '4:08'}
              </span>
            </div>
          </div>
        </div>

        <div className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-5 space-y-4 relative overflow-hidden kova-os-pop">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8a8880]">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#ff5a1f]" />
              Lossless Hardware DAP
            </span>
            <span className="text-[#ff7a49]">4.4MM BAL</span>
          </div>

          <div className="mx-auto w-[196px] border-2 border-[#353535] bg-[#0b0b0b] p-3 space-y-3">
            <div className="flex items-center justify-between font-mono text-[9px] text-[#8a8880] border-b border-[#222222] pb-1.5">
              <span>DAC · DIRECT</span>
              <span className="text-[#ff5a1f]">HI-GAIN</span>
            </div>
            <div className="h-20 bg-[#050505] border border-[#222222] p-2 flex items-end gap-1">
              {spectrum.slice(0, 12).map((lvl, idx) => (
                <span
                  key={idx}
                  className="flex-1 bg-[#ff5a1f]"
                  style={{ height: `${Math.max(15, Math.round(lvl * 100))}%`, opacity: isPlaying ? 0.95 : 0.35 }}
                />
              ))}
            </div>
            <div className="font-mono text-[10px] space-y-1">
              <div className="truncate text-[#eeede6]">{track?.title || 'Solstice Drift'}</div>
              <div className="flex justify-between text-[#8a8880] tabular-nums">
                <span>{track?.codec || 'FLAC'}</span>
                <span className="text-[#ff7a49]">{track ? `${track.bitDepth}b/${track.sampleRateKhz}k` : '24b/96k'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-5 space-y-4 relative overflow-hidden kova-os-rise">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8a8880]">
            <span className="flex items-center gap-1.5">
              <Watch className="w-3.5 h-3.5 text-[#ff5a1f]" />
              Wrist Remote
            </span>
            <span className="text-[#ff7a49]">OFFLINE</span>
          </div>

          <div className="mx-auto w-[168px] h-[196px] border-4 border-[#2f2f2f] rounded-[24px] bg-[#050505] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between font-mono text-[9px] text-[#ff7a49]">
              <span>KOVA</span>
              <span className="tabular-nums">{formatTime(currentTime)}</span>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium leading-tight line-clamp-2">
                {track?.title || 'Solstice Drift'}
              </div>
              <div className="font-mono text-[9px] text-[#8a8880] truncate">{track?.artist || 'Klara Vey'}</div>
            </div>
            <button
              type="button"
              onClick={onTogglePlay}
              className="w-full py-1.5 bg-[#ff5a1f] text-[#050505] font-mono text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer"
            >
              {isPlaying ? 'PAUSE' : 'PLAY'}
            </button>
          </div>
        </div>
      </section>

      {/* GitHub Actions Executable Matrix */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-muted)]">
            <GitBranch className="w-3.5 h-3.5 text-[#ff5a1f]" />
            <span>GitHub Actions Executable Pipeline (.github/workflows/build-executables.yml)</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--kova-signal-text)] uppercase">
            ELECTRON TRAY + CAPACITOR READY
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--kova-line)] border border-[var(--kova-line)]">
          {BUILD_TARGETS.map((t) => (
            <div key={t.os} className="bg-[var(--kova-surface)] p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--kova-text)]">{t.os}</span>
                <Monitor className="w-3.5 h-3.5 text-[#ff5a1f] shrink-0" />
              </div>
              <div className="font-mono text-[11px] text-[var(--kova-signal-text)]">{t.artifact}</div>
              <div className="font-mono text-[10px] text-[var(--kova-muted)]">{t.engine}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
