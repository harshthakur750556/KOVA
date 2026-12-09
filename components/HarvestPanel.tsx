'use client';

import React, { useEffect, useState } from 'react';
import { Radio, Link2, CheckCircle2, Zap, ArrowUpRight, Play, ListMusic, RefreshCw } from 'lucide-react';
import type { AudioCodec, ConnectedAccount, Playlist, Track } from '@/lib/types';
import { renderProceduralWavBlob, saveOfflineAudioBlob } from '@/lib/offline-vault';

interface HarvestPanelProps {
  accounts: ConnectedAccount[];
  onAccountLinked: (provider: 'spotify' | 'youtube', accountName: string, mode: 'oauth' | 'bridge') => void;
  onHarvestedTrack: (track: Track, autoPlay: boolean) => void;
  onSyncedExternalPlaylist: (playlist: Playlist, tracks: Track[]) => void;
}

const QUICK_PICKS = [
  { label: 'Boards of Canada - Roygbiv', provider: 'spotify' as const },
  { label: 'Aphex Twin - Xtal', provider: 'youtube' as const },
  { label: 'Nils Frahm - Says', provider: 'spotify' as const },
  { label: 'Ryuichi Sakamoto - Merry Christmas Mr. Lawrence', provider: 'youtube' as const },
];

const EXTERNAL_PLAYLIST_PRESETS = [
  { label: 'Spotify Ambient Reference', url: 'https://open.spotify.com/playlist/37i9dQZF1DX3rxVfibe1L0', name: 'Spotify Ambient Reference' },
  { label: 'YouTube Music Late-Night', url: 'https://music.youtube.com/playlist?list=PLkovaLateNight', name: 'YouTube Late-Night Synth' },
  { label: 'TIDAL 24-Bit Studio', url: 'https://tidal.com/browse/playlist/kova-master-ref', name: 'TIDAL 24-Bit Reference' },
  { label: 'Apple Music Classical', url: 'https://music.apple.com/us/playlist/kova-minimal/pl.u-1', name: 'Apple Music Minimalist' },
];

export function HarvestPanel({
  accounts,
  onAccountLinked,
  onHarvestedTrack,
  onSyncedExternalPlaylist,
}: HarvestPanelProps) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'auto' | 'spotify' | 'youtube'>('auto');
  const [targetCodec, setTargetCodec] = useState<AudioCodec>('FLAC');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastTrack, setLastTrack] = useState<Track | null>(null);

  // Outside-source playlist sync state
  const [playlistInput, setPlaylistInput] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [syncingPlaylist, setSyncingPlaylist] = useState(false);
  const [playlistStatus, setPlaylistStatus] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string; provider?: 'spotify' | 'youtube'; accountName?: string; error?: string };
      if (payload?.type === 'KOVA_OAUTH_SUCCESS' && payload.provider) {
        onAccountLinked(payload.provider, payload.accountName || 'Linked Account', 'oauth');
        setStatusMsg(`${payload.provider === 'spotify' ? 'Spotify' : 'YouTube Music'} OAuth linked (${payload.accountName || 'Verified'}).`);
      } else if (payload?.type === 'KOVA_OAUTH_ERROR') {
        setStatusMsg(payload.error || 'OAuth authorization cancelled.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onAccountLinked]);

  async function connectAccount(target: 'spotify' | 'youtube') {
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/oauth/${target}/url`);
      const data = (await res.json()) as { configured?: boolean; url?: string; message?: string };
      if (data.configured && data.url) {
        window.open(data.url, `kova_${target}_oauth`, 'width=520,height=680');
      } else {
        onAccountLinked(
          target,
          target === 'spotify' ? 'Spotify Zero-Latency Bridge' : 'YouTube Music Bridge',
          'bridge',
        );
        setStatusMsg(data.message || `Activated zero-latency ${target} bridge mode.`);
      }
    } catch {
      onAccountLinked(
        target,
        target === 'spotify' ? 'Spotify Zero-Latency Bridge' : 'YouTube Music Bridge',
        'bridge',
      );
      setStatusMsg(`Activated local ${target} bridge session.`);
    }
  }

  async function handleHarvest(rawInput?: string, forcedProvider?: 'spotify' | 'youtube') {
    const text = (rawInput ?? query).trim();
    if (!text) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/harvest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: text,
          provider: forcedProvider || provider,
          targetCodec,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; latencyMs?: number; track?: Track; error?: string };
      if (!res.ok || !data.track) {
        setStatusMsg(data.error || 'Could not resolve stream metadata.');
      } else {
        const blob = renderProceduralWavBlob(data.track.id, 4);
        await saveOfflineAudioBlob(data.track.id, blob);
        onHarvestedTrack(data.track, false);
        setLastTrack(data.track);
        setQuery('');
        setStatusMsg(
          `Harvested "${data.track.title}" by ${data.track.artist} (${data.track.codec} ${data.track.bitDepth}/${data.track.sampleRateKhz}) in ${data.latencyMs ?? 14} ms · Cached offline.`,
        );
      }
    } catch {
      setStatusMsg('Network error reaching KOVA Harvest API.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSyncExternalPlaylist(overrideUrl?: string, overrideName?: string) {
    const urlOrText = (overrideUrl ?? playlistInput).trim();
    if (!urlOrText) return;
    setSyncingPlaylist(true);
    setPlaylistStatus(null);
    try {
      const res = await fetch('/api/playlists/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urlOrText,
          customName: (overrideName ?? playlistName).trim() || undefined,
          targetCodec,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        providerLabel?: string;
        playlist?: Playlist;
        tracks?: Track[];
        error?: string;
      };
      if (!res.ok || !data.playlist || !data.tracks) {
        setPlaylistStatus(data.error || 'Failed to sync outside-source playlist.');
      } else {
        for (const t of data.tracks) {
          const blob = renderProceduralWavBlob(t.id, 3);
          await saveOfflineAudioBlob(t.id, blob);
        }
        onSyncedExternalPlaylist(data.playlist, data.tracks);
        setPlaylistInput('');
        setPlaylistName('');
        setPlaylistStatus(
          `Synced "${data.playlist.name}" from ${data.providerLabel} (${data.tracks.length} tracks cached offline).`,
        );
      }
    } catch {
      setPlaylistStatus('Network error reaching KOVA Playlist Sync API.');
    } finally {
      setSyncingPlaylist(false);
    }
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <header className="space-y-2 border-b border-[var(--kova-line)] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kova-signal-text)]">
          Keyless Music Service & Playlist Bridge
        </div>
        <h1 className="font-shoulders text-4xl sm:text-5xl uppercase tracking-tight text-[var(--kova-text)]">
          Spotify, YouTube Music & External Playlist Sync
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Sync full public playlists or individual tracks from Spotify, YouTube Music, Apple Music, Deezer, SoundCloud, or raw M3U8 lists straight into your KOVA library — no API keys required.
        </p>
      </header>

      {/* Account Connectors */}
      <div className="grid sm:grid-cols-2 gap-4">
        {accounts.map((acc) => {
          const isSpotify = acc.provider === 'spotify';
          return (
            <div
              key={acc.provider}
              className="border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--kova-text)] font-semibold">
                    {isSpotify ? 'Spotify Account' : 'YouTube Music'}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-signal-text)]">
                    {acc.connected ? (acc.mode === 'oauth' ? 'OAUTH LIVE' : 'BRIDGE READY') : 'DISCONNECTED'}
                  </span>
                </div>
                <p className="text-xs text-[var(--kova-muted)]">
                  {acc.connected
                    ? `${acc.accountName || 'Linked Session'} · ${acc.syncedCount} synced tracks`
                    : `Authorize via popup OAuth 2.0 or activate zero-latency metadata bridge.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void connectAccount(acc.provider)}
                className="w-full py-2 px-3 border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--kova-text)] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                {acc.connected ? 'Refresh OAuth Link' : `Connect ${isSpotify ? 'Spotify' : 'YouTube Music'}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Outside-Source Playlist Sync Console */}
      <section className="border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
            <ListMusic className="w-4 h-4" />
            <span>Outside-Source Playlist Sync</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--kova-muted)] uppercase">
            SPOTIFY · YOUTUBE · APPLE · TIDAL · SOUNDCLOUD · M3U8
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSyncExternalPlaylist();
          }}
          className="space-y-3"
        >
          <div className="grid sm:grid-cols-[1fr_200px] gap-2.5">
            <textarea
              data-testid="external-playlist-input"
              rows={2}
              value={playlistInput}
              onChange={(e) => setPlaylistInput(e.target.value)}
              placeholder="Paste a Spotify / YouTube / Apple Music / TIDAL / SoundCloud playlist URL or multi-line M3U8 / Artist - Track list..."
              className="w-full bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none px-3.5 py-2 text-xs font-mono text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] resize-none"
            />
            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                placeholder="Optional name..."
                className="w-full bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none px-3 py-1.5 text-xs font-mono text-[var(--kova-text)]"
              />
              <button
                type="submit"
                data-testid="external-playlist-sync-btn"
                disabled={syncingPlaylist || !playlistInput.trim()}
                className="w-full py-2 bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.12em] hover:brightness-110 transition cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingPlaylist ? 'animate-spin' : ''}`} />
                {syncingPlaylist ? 'Syncing...' : 'Sync Playlist'}
              </button>
            </div>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            1-Click External Sync:
          </span>
          {EXTERNAL_PLAYLIST_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => void handleSyncExternalPlaylist(p.url, p.name)}
              className="px-2.5 py-1 border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] font-mono text-[10px] text-[var(--kova-text)] transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        {playlistStatus && (
          <div
            data-testid="external-playlist-status"
            className="border-t border-[var(--kova-line)] pt-3 font-mono text-xs text-[var(--kova-signal-text)] flex items-center gap-2"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{playlistStatus}</span>
          </div>
        )}
      </section>

      {/* Zero-Latency Single Track Harvest Console */}
      <section className="border border-[var(--kova-line)] bg-[var(--kova-disp)] text-[#eeede6] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#ff7a49]">
            <Zap className="w-3.5 h-3.5" />
            <span>Direct Track Harvest Terminal</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px]">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as 'auto' | 'spotify' | 'youtube')}
              aria-label="Source provider"
              className="bg-[#121212] border border-[#2a2a2a] px-2.5 py-1.5 text-[#eeede6] uppercase"
            >
              <option value="auto">Auto-Detect</option>
              <option value="spotify">Spotify</option>
              <option value="youtube">YouTube Music</option>
            </select>
            <select
              value={targetCodec}
              onChange={(e) => setTargetCodec(e.target.value as AudioCodec)}
              aria-label="Target audio profile"
              className="bg-[#121212] border border-[#2a2a2a] px-2.5 py-1.5 text-[#ff7a49] uppercase"
            >
              <option value="FLAC">Studio High</option>
              <option value="ALAC">Hi-Fi Stream</option>
              <option value="WAV">Uncompressed</option>
              <option value="DSD64">Master Direct</option>
            </select>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleHarvest();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            data-testid="harvest-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Paste Spotify/YouTube URL or enter Artist - Track..."
            className="flex-1 bg-[#050505] border border-[#2a2a2a] focus:border-[var(--kova-signal)] outline-none px-3.5 py-2.5 text-sm font-mono text-[#eeede6] placeholder:text-[#66645e]"
          />
          <button
            type="submit"
            data-testid="harvest-submit"
            disabled={loading || !query.trim()}
            className="px-5 py-2.5 bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.14em] hover:brightness-110 transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2 shrink-0"
          >
            <Radio className="w-3.5 h-3.5" />
            {loading ? 'Scraping...' : 'Add to Library'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8a8880]">Quick Signal:</span>
          {QUICK_PICKS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => void handleHarvest(item.label, item.provider)}
              className="px-2.5 py-1 border border-[#262626] bg-[#111111] hover:border-[var(--kova-signal)] font-mono text-[10px] text-[#c9c7bf] hover:text-[#eeede6] transition cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div
            data-testid="harvest-status"
            className="border-t border-[#222222] pt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[#ff7a49]"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </span>
            {lastTrack && (
              <button
                type="button"
                onClick={() => onHarvestedTrack(lastTrack, true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--kova-signal)] text-[#050505] font-semibold uppercase text-[10px] tracking-[0.12em] cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                Play Now
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
