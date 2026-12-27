'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  ListMusic,
  ListPlus,
  Loader2,
  Music2,
  Play,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ConnectedAccount, Playlist, Track } from '@/lib/types';
import { getApiOrigin, resolveApiUrl } from '@/lib/api-url';
import { formatTime } from '@/lib/audio-utils';
import { isInstalledAppEnvironment, readBrowserPlatformSignals } from '@/lib/platform-env';
import { AlbumArt } from './AlbumArt';
import { PageTransition, RevealItem, ScrollReveal } from './ScrollReveal';

interface HarvestPanelProps {
  accounts: ConnectedAccount[];
  onAccountLinked: (provider: 'spotify' | 'youtube', accountName: string, mode: 'oauth' | 'bridge') => void;
  onHarvestedTrack: (track: Track, autoPlay: boolean) => void;
  onSyncedExternalPlaylist: (playlist: Playlist, tracks: Track[]) => void;
  onAddTrackToPlaylist?: (track: Track) => void;
  onOpenImportedPlaylist?: (playlistId: string) => void;
}

const QUICK_PLAYLIST_EXAMPLES = [
  {
    label: 'Spotify Global Top Hits',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
    name: "Today's Top Hits",
    service: 'Spotify',
  },
  {
    label: 'Spotify Chill & Focus',
    url: 'https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6',
    name: 'Chill Hits',
    service: 'Spotify',
  },
  {
    label: 'Electronic Late-Night',
    url: 'Fred again.. - Delilah\nBicep - Glue\nRÜFÜS DU SOL - Innerbloom\nDisclosure - Latch\nJamie xx - Loud Places',
    name: 'Late-Night Electronic',
    service: 'Tracklist',
  },
];

const QUICK_TRACK_SEARCHES = [
  'The Weeknd - Blinding Lights',
  'Daft Punk - Instant Crush',
  'Tame Impala - The Less I Know The Better',
  'Fred again.. - Delilah',
];

export function HarvestPanel({
  accounts,
  onAccountLinked,
  onHarvestedTrack,
  onSyncedExternalPlaylist,
  onAddTrackToPlaylist,
  onOpenImportedPlaylist,
}: HarvestPanelProps) {
  const [activeTab, setActiveTab] = useState<'playlists' | 'tracks'>('playlists');
  const [connectingProvider, setConnectingProvider] = useState<'spotify' | 'youtube' | null>(null);
  const [serviceNotice, setServiceNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Playlist Import State
  const [playlistInput, setPlaylistInput] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [syncingPlaylist, setSyncingPlaylist] = useState(false);
  const [importedResult, setImportedResult] = useState<{
    playlist: Playlist;
    tracks: Track[];
    providerLabel: string;
  } | null>(null);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  // Direct Song Import / Resolver State
  const [query, setQuery] = useState('');
  const [searchingTrack, setSearchingTrack] = useState(false);
  const [resolvedMatches, setResolvedMatches] = useState<Track[]>([]);
  const [trackNotice, setTrackNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const allowedApiOrigin = getApiOrigin();
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin && (!allowedApiOrigin || event.origin !== allowedApiOrigin)) {
        return;
      }
      const payload = event.data as {
        type?: string;
        provider?: 'spotify' | 'youtube';
        accountName?: string;
        error?: string;
      };
      if (payload?.type === 'KOVA_OAUTH_SUCCESS' && payload.provider) {
        onAccountLinked(payload.provider, payload.accountName || 'Linked Account', 'oauth');
        setServiceNotice({
          tone: 'ok',
          text: `${payload.provider === 'spotify' ? 'Spotify' : 'YouTube Music'} connected (${payload.accountName || 'Verified'}).`,
        });
      } else if (payload?.type === 'KOVA_OAUTH_ERROR') {
        setServiceNotice({ tone: 'err', text: payload.error || 'Authorization was cancelled.' });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onAccountLinked]);

  async function connectAccount(target: 'spotify' | 'youtube') {
    setConnectingProvider(target);
    setServiceNotice(null);
    const inInstalledApp = isInstalledAppEnvironment(readBrowserPlatformSignals());
    try {
      const res = await fetch(resolveApiUrl(`/api/oauth/${target}/url`));
      const data = (await res.json()) as { configured?: boolean; url?: string; message?: string };
      if (data.configured && data.url && !inInstalledApp) {
        const popup = window.open(data.url, `kova_${target}_oauth`, 'width=520,height=680');
        if (!popup) {
          setServiceNotice({
            tone: 'err',
            text: 'Popup blocked by browser. Allow popups or use public playlist URL import below.',
          });
        }
      } else {
        onAccountLinked(
          target,
          target === 'spotify' ? 'Spotify Public Web Bridge' : 'YouTube Music Live Bridge',
          'bridge',
        );
        setServiceNotice({
          tone: 'ok',
          text:
            target === 'spotify'
              ? 'Spotify public web bridge active — paste any public Spotify playlist or song URL below.'
              : 'YouTube Music live bridge active — paste any YouTube Music URL or song query below.',
        });
      }
    } catch {
      onAccountLinked(
        target,
        target === 'spotify' ? 'Spotify Public Web Bridge' : 'YouTube Music Live Bridge',
        'bridge',
      );
      setServiceNotice({
        tone: 'ok',
        text: `${target === 'spotify' ? 'Spotify' : 'YouTube Music'} public bridge activated.`,
      });
    } finally {
      setConnectingProvider(null);
    }
  }

  async function handleSyncExternalPlaylist(overrideUrl?: string, overrideName?: string) {
    const urlOrText = (overrideUrl ?? playlistInput).trim();
    if (!urlOrText) return;
    setSyncingPlaylist(true);
    setPlaylistError(null);
    setImportedResult(null);
    try {
      const res = await fetch(resolveApiUrl('/api/playlists/sync'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urlOrText,
          customName: (overrideName ?? playlistName).trim() || undefined,
          targetCodec: 'AAC',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        providerLabel?: string;
        playlist?: Playlist;
        tracks?: Track[];
        error?: string;
      };
      if (!res.ok || !data.playlist || !data.tracks || data.tracks.length === 0) {
        setPlaylistError(data.error || 'Could not import that playlist. Check that the link is public.');
      } else {
        onSyncedExternalPlaylist(data.playlist, data.tracks);
        setImportedResult({
          playlist: data.playlist,
          tracks: data.tracks,
          providerLabel: data.providerLabel || 'External Service',
        });
        setPlaylistInput('');
        setPlaylistName('');
      }
    } catch {
      setPlaylistError('Network error while importing playlist. Please try again.');
    } finally {
      setSyncingPlaylist(false);
    }
  }

  async function handleResolveSong(overrideQuery?: string) {
    const text = (overrideQuery ?? query).trim();
    if (!text) return;
    setSearchingTrack(true);
    setTrackNotice(null);
    try {
      const res = await fetch(resolveApiUrl('/api/harvest'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: text,
          provider: 'auto',
          targetCodec: 'AAC',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        track?: Track;
        matches?: Track[];
        error?: string;
      };
      if (!res.ok || !data.track) {
        setResolvedMatches([]);
        setTrackNotice({ tone: 'err', text: data.error || 'No matching track found.' });
      } else {
        const list = data.matches && data.matches.length > 0 ? data.matches : [data.track];
        setResolvedMatches(list);
        setTrackNotice({
          tone: 'ok',
          text: `Found ${list.length} playable ${list.length === 1 ? 'match' : 'matches'} for "${text}".`,
        });
      }
    } catch {
      setTrackNotice({ tone: 'err', text: 'Network error searching music services.' });
    } finally {
      setSearchingTrack(false);
    }
  }

  return (
    <div className="space-y-7 max-w-5xl" data-testid="services-hub-view">
      {/* Clean Consumer Header */}
      <ScrollReveal as="header" immediate y={12} className="space-y-1.5 border-b border-[var(--kova-line)] pb-5">
        <div className="text-xs font-medium text-[var(--kova-signal-text)]">
          Music Services &amp; Importer
        </div>
        <h1 className="font-editorial text-[36px] sm:text-[44px] font-normal tracking-[-0.025em] text-[var(--kova-text)] leading-none">
          Services
        </h1>
        <p className="text-sm text-[var(--kova-muted)] max-w-2xl">
          Connect Spotify or YouTube Music, import public playlists from any streaming link or tracklist, and pull real full-length songs straight into KOVA.
        </p>
      </ScrollReveal>

      {/* Connected Music Services Cards */}
      <ScrollReveal as="section" immediate delay={0.04} y={14} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--kova-text)]">Connected Platforms</h2>
          <span className="text-xs text-[var(--kova-muted)]">Public links work without API keys</span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {accounts.map((acc, idx) => {
            const isSpotify = acc.provider === 'spotify';
            const busy = connectingProvider === acc.provider;
            return (
              <RevealItem
                key={acc.provider}
                index={idx}
                immediate
                data-testid={`service-card-${acc.provider}`}
                className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                        isSpotify
                          ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/12 border-rose-500/25 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      <Radio className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--kova-text)]">
                        {isSpotify ? 'Spotify' : 'YouTube Music'}
                      </h3>
                      <p className="text-xs text-[var(--kova-muted)] truncate">
                        {acc.connected
                          ? `${acc.accountName || 'Bridge Active'} · ${acc.syncedCount} synced`
                          : isSpotify
                            ? 'Public playlists, charts & track metadata'
                            : 'Full-length catalog & playlist resolver'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      acc.connected
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--kova-muted)]'
                    }`}
                  >
                    {acc.connected ? (acc.mode === 'oauth' ? 'Connected' : 'Bridge Active') : 'Ready'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void connectAccount(acc.provider)}
                  className="w-full h-10 px-4 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--kova-signal)]" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                  )}
                {acc.connected ? 'Refresh Connection' : `Connect ${isSpotify ? 'Spotify' : 'YouTube Music'}`}
                </button>
              </RevealItem>
            );
          })}
        </div>

        {serviceNotice && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs flex items-center gap-2 ${
              serviceNotice.tone === 'ok'
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{serviceNotice.text}</span>
          </div>
        )}
      </ScrollReveal>

      {/* Interactive Mode Switcher: Import Playlist vs Find & Import Song */}
      <ScrollReveal as="section" y={16} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kova-line)] pb-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-surface-alt)] border border-[var(--kova-glass-border)]">
            <button
              type="button"
              data-testid="services-tab-playlists"
              onClick={() => setActiveTab('playlists')}
              className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'playlists'
                  ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-xs'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Import Playlist
            </button>
            <button
              type="button"
              data-testid="services-tab-tracks"
              onClick={() => setActiveTab('tracks')}
              className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'tracks'
                  ? 'bg-[var(--kova-surface)] text-[var(--kova-text)] shadow-xs'
                  : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
              }`}
            >
              <Music2 className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
              Resolve Song Link
            </button>
          </div>

          <span className="text-xs text-[var(--kova-muted)]">
            Spotify · YouTube Music · Apple Music · SoundCloud · M3U
          </span>
        </div>

        <PageTransition transitionKey={`harvest-tab-${activeTab}`} y={8}>
        {activeTab === 'playlists' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSyncExternalPlaylist();
              }}
              className="space-y-3"
            >
              <div className="grid md:grid-cols-[1fr_240px] gap-3">
                <textarea
                  data-testid="external-playlist-input"
                  rows={3}
                  value={playlistInput}
                  onChange={(e) => setPlaylistInput(e.target.value)}
                  placeholder="Paste a public Spotify or YouTube Music playlist URL, or paste lines of Artist - Song..."
                  className="w-full rounded-2xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none px-4 py-3 text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] resize-none"
                />
                <div className="flex flex-col gap-2.5">
                  <input
                    type="text"
                    value={playlistName}
                    onChange={(e) => setPlaylistName(e.target.value)}
                    placeholder="Custom playlist name (optional)"
                    aria-label="Custom playlist name"
                    className="w-full h-10 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none px-3.5 text-xs text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                  />
                  <button
                    type="submit"
                    data-testid="external-playlist-sync-btn"
                    disabled={syncingPlaylist || !playlistInput.trim()}
                    className="w-full h-11 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingPlaylist ? 'animate-spin' : ''}`} />
                    {syncingPlaylist ? 'Importing Playlist…' : 'Import to Library'}
                  </button>
                </div>
              </div>
            </form>

            {/* 1-Click Live Examples */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-[var(--kova-muted)] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                Quick import:
              </span>
              {QUICK_PLAYLIST_EXAMPLES.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={syncingPlaylist}
                  onClick={() => void handleSyncExternalPlaylist(p.url, p.name)}
                  className="h-8 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] transition cursor-pointer disabled:opacity-50"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {playlistError && (
              <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                {playlistError}
              </div>
            )}

            {importedResult && (
              <div
                data-testid="external-playlist-status"
                className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                    <AlbumArt
                      src={importedResult.playlist.coverUrl || importedResult.tracks[0]?.coverUrl || '/covers/solstice-drift.jpg'}
                      alt={importedResult.playlist.name}
                      sizes="48px"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                      Imported &ldquo;{importedResult.playlist.name}&rdquo;
                    </div>
                    <div className="text-xs text-[var(--kova-muted)] tabular-nums">
                      {importedResult.tracks.length} playable tracks synced from {importedResult.providerLabel}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onHarvestedTrack(importedResult.tracks[0], true)}
                    className="h-9 px-3.5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Now
                  </button>
                  {onOpenImportedPlaylist && (
                    <button
                      type="button"
                      onClick={() => onOpenImportedPlaylist(importedResult.playlist.id)}
                      className="h-9 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface)] text-xs font-semibold text-[var(--kova-text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Open Playlist
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleResolveSong();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--kova-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="harvest-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Paste a Spotify/YouTube song URL or type Artist - Track..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
                />
              </div>
              <button
                type="submit"
                data-testid="harvest-submit"
                disabled={searchingTrack || !query.trim()}
                className="h-11 px-5 rounded-xl bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold hover:brightness-105 transition cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-2 shrink-0"
              >
                {searchingTrack ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {searchingTrack ? 'Resolving…' : 'Find & Resolve'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[var(--kova-muted)]">Try:</span>
              {QUICK_TRACK_SEARCHES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setQuery(sample);
                    void handleResolveSong(sample);
                  }}
                  className="h-8 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs text-[var(--kova-text)] transition cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {trackNotice && (
              <div
                data-testid="harvest-status"
                className={`text-xs font-medium ${
                  trackNotice.tone === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {trackNotice.text}
              </div>
            )}

            {resolvedMatches.length > 0 && (
              <div className="divide-y divide-[var(--kova-line)] rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-bg)] overflow-hidden">
                {resolvedMatches.map((track, idx) => (
                  <RevealItem
                    key={track.id}
                    index={idx % 8}
                    immediate
                    y={8}
                    scale={0.994}
                    className="p-3 flex items-center justify-between gap-3 hover:bg-[var(--kova-surface-alt)]/60 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0">
                        <AlbumArt src={track.coverUrl} alt={track.title} sizes="44px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--kova-text)] truncate">
                          {track.title}
                        </div>
                        <div className="text-xs text-[var(--kova-muted)] truncate">
                          {track.artist} · {track.album}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs tabular-nums text-[var(--kova-muted)] hidden sm:inline">
                        {formatTime(track.durationSec)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onHarvestedTrack(track, true)}
                        className="h-8 px-3 rounded-lg bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Play
                      </button>
                      {onAddTrackToPlaylist && (
                        <button
                          type="button"
                          onClick={() => onAddTrackToPlaylist(track)}
                          aria-label={`Add ${track.title} to playlist`}
                          className="h-8 w-8 rounded-lg border border-[var(--kova-line)] bg-[var(--kova-surface)] flex items-center justify-center text-[var(--kova-muted)] hover:text-[var(--kova-signal)] cursor-pointer"
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </RevealItem>
                ))}
              </div>
            )}
          </div>
        )}
        </PageTransition>
      </ScrollReveal>
    </div>
  );
}
