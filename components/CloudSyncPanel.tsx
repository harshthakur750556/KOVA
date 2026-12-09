'use client';

import React from 'react';
import { Cloud, LogIn, LogOut, Users, ShieldCheck } from 'lucide-react';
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
  return (
    <div className="space-y-7 max-w-4xl" data-testid="cloud-sync-panel">
      <header className="space-y-1.5 border-b border-[var(--kova-line)] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
          Multi-Device Cloud Sync
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)] leading-none">
          Cloud Sync
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Sign in with Google to synchronize your KOVA playlists, favorites, listening insights, and playback preferences across web, desktop, and mobile.
        </p>
      </header>

      {/* Firebase Auth & Sync Card */}
      <section className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-[var(--kova-text)]">
            <Cloud className="w-4 h-4 text-[var(--kova-signal)]" />
            <span>{user ? 'Cloud Sync Active · xeno' : 'Cloud Sync Not Connected'}</span>
          </div>
          <p className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
            {user
              ? `Firestore live sync enabled · ${tracks.length} songs · ${playlists.length} playlists · ${formatBytes(usedBytes)} / ${formatBytes(quotaBytes)}`
              : cloudConnected
                ? 'Firestore ready · Connect Google to keep your library synced across devices.'
                : 'Running in local offline-first mode until signed in.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={onForceSync}
                className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] hover:brightness-110 transition cursor-pointer"
              >
                Sync Now
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] font-mono text-xs uppercase tracking-[0.08em] text-[var(--kova-muted)] hover:text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.1em] hover:brightness-110 transition inline-flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Connect Google Cloud
            </button>
          )}
        </div>
      </section>

      {/* Household Sharing Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-muted)]">
            <Users className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Connected Devices & Access</span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)] inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            Private Sync Rules
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3.5">
          {HOUSEHOLD_MEMBERS.map((member) => (
            <div
              key={member.id}
              className="rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-[var(--kova-text)]">{member.name}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--kova-signal-text)]">
                  {member.access}
                </span>
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kova-muted)]">
                {member.role.replace(/Vault|Lossless/gi, 'Studio').trim()}
              </div>
              <div className="text-xs text-[var(--kova-muted)] pt-2 border-t border-[var(--kova-line)]/70">
                {member.device.replace(/Lossless/gi, 'Hi-Fi')}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
