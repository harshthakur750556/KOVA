'use client';

import React, { useState } from 'react';
import { Cloud, LogIn, LogOut, Users, Download, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import { HOUSEHOLD_MEMBERS } from '@/lib/catalog';
import { formatBytes } from '@/lib/audio-utils';
import type { Playlist, Track } from '@/lib/types';

interface CloudSyncPanelProps {
  user: User | null;
  cloudConnected: boolean;
  tracks: Track[];
  playlists: Playlist[];
  usedBytes: number;
  quotaBytes: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onForceSync: () => void;
}

export function CloudSyncPanel({
  user,
  cloudConnected,
  tracks,
  playlists,
  usedBytes,
  quotaBytes,
  onSignIn,
  onSignOut,
  onForceSync,
}: CloudSyncPanelProps) {
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  function triggerDownload(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const payload = {
      vault: 'KOVA by xeno',
      exportedAt: new Date().toISOString(),
      trackCount: tracks.length,
      playlistCount: playlists.length,
      tracks,
      playlists,
    };
    triggerDownload('kova-library-export.json', JSON.stringify(payload, null, 2), 'application/json');
    setExportStatus(`Exported ${tracks.length} masters & ${playlists.length} playlists (JSON archive).`);
  }

  function handleExportM3u() {
    const lines = ['#EXTM3U'];
    for (const t of tracks) {
      lines.push(`#EXTINF:${Math.round(t.durationSec)},${t.artist} - ${t.title}`);
      lines.push(t.externalUrl || `${t.artist}/${t.album}/${t.title}.${t.codec.toLowerCase()}`);
    }
    triggerDownload('kova-master-playlist.m3u8', lines.join('\n'), 'audio/x-mpegurl');
    setExportStatus(`Exported portable M3U8 manifest for ${tracks.length} tracks.`);
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <header className="space-y-2 border-b border-[var(--kova-line)] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
          Multi-Device Cloud Vault & Sovereignty
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
          Cloud Sync, Household & Export
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Sign in with Google to synchronize your KOVA library, playlists, and quality settings across web, desktop, and mobile via Firestore. Leave anytime with one-click full library exports.
        </p>
      </header>

      {/* Firebase Auth & Sync Card */}
      <section className="border border-[var(--kova-line)] bg-[var(--kova-surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-text)]">
            <Cloud className="w-4 h-4 text-[#ff5a1f]" />
            <span>{user ? `Signed in as ${user.displayName || user.email}` : 'Cloud Vault Not Linked'}</span>
          </div>
          <p className="font-mono text-[11px] text-[var(--kova-muted)]">
            {user
              ? `Firestore real-time sync active · ${tracks.length} masters · ${playlists.length} playlists`
              : cloudConnected
                ? 'Firestore database ready · Sign in to replicate library across devices.'
                : 'Running in offline-first local storage mode until signed in.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={onForceSync}
                className="px-4 py-2 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] hover:brightness-110 transition cursor-pointer"
              >
                Sync Now
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="px-3.5 py-2 border border-[var(--kova-line)] font-mono text-xs uppercase tracking-[0.12em] text-[var(--kova-muted)] hover:text-[var(--kova-text)] flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] hover:brightness-110 transition flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Connect Google Cloud Vault
            </button>
          )}
        </div>
      </section>

      {/* Animated OLED Export Deck (signature ed-led-stretch animation) */}
      <section className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#ff7a49]">
              Zero Lock-In Export Deck
            </div>
            <h2 className="font-shoulders text-3xl uppercase tracking-wide mt-0.5">
              Own Every File Forever
            </h2>
          </div>
          <div className="font-mono text-xs text-[#8a8880] tabular-nums">
            {formatBytes(usedBytes)} / {formatBytes(quotaBytes)}
          </div>
        </div>

        {/* Recessed LED progress strip using ed-led-stretch animation */}
        <div className="h-3 w-full bg-[#141414] border border-[#262626] overflow-hidden relative">
          <div className="h-full bg-[#ff5a1f] kova-ed-led" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-4 py-2.5 bg-[#ff5a1f] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] hover:brightness-110 transition flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Vault (.JSON)
          </button>
          <button
            type="button"
            onClick={handleExportM3u}
            className="px-4 py-2.5 border border-[#2f2f2f] bg-[#121212] text-[#eeede6] hover:border-[#ff5a1f] font-mono text-xs uppercase tracking-[0.12em] transition flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#ff5a1f]" />
            Export Portable Playlist (.M3U8)
          </button>
        </div>

        {exportStatus && (
          <div className="font-mono text-xs text-[#ff7a49] flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{exportStatus}</span>
          </div>
        )}
      </section>

      {/* Household Listen-Only Sharing Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kova-muted)]">
            <Users className="w-3.5 h-3.5 text-[#ff5a1f]" />
            <span>Household Listen-Only Sharing</span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#ff5a1f]" />
            Private Vault Rules
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-px bg-[var(--kova-line)] border border-[var(--kova-line)]">
          {HOUSEHOLD_MEMBERS.map((member) => (
            <div key={member.id} className="bg-[var(--kova-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm text-[var(--kova-text)]">{member.name}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-signal-text)]">
                  {member.access}
                </span>
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
                {member.role}
              </div>
              <div className="text-xs text-[var(--kova-muted)] pt-1 border-t border-[var(--kova-line)]">
                {member.device}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
