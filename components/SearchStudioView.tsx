'use client';

import React from 'react';
import {
  Search,
  X,
  Play,
  Pause,
  ListPlus,
  ListEnd,
  Loader2,
  Disc3,
  UserRound,
  Music2,
  Check,
} from 'lucide-react';
import type { ArtistProfile, LiveAlbumCard, Track } from '@/lib/types';
import type { SearchMode } from '@/lib/search-engine';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';
import { ArtistLinks } from './ArtistLinks';
import { RevealItem, ScrollReveal } from './ScrollReveal';

interface SearchStudioViewProps {
  query: string;
  onChangeQuery: (q: string) => void;
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;
  loading: boolean;
  tracks: Track[];
  artists: ArtistProfile[];
  albums: LiveAlbumCard[];
  currentTrackId: string | null;
  isPlaying: boolean;
  playlistTrackIdSet: Set<string>;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onAddToQueue: (track: Track) => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onSelectArtist: (artist: ArtistProfile) => void;
  onSelectAlbum: (album: LiveAlbumCard) => void;
}

const QUICK_SEARCH_SUGGESTIONS = [
  'Blinding Lights',
  'Starboy',
  'Die With A Smile',
  'The Weeknd',
  'Daft Punk',
  'Billie Eilish',
  'SZA',
  'Tame Impala',
];

export function SearchStudioView({
  query,
  onChangeQuery,
  mode,
  onModeChange,
  loading,
  tracks,
  artists,
  albums,
  currentTrackId,
  isPlaying,
  playlistTrackIdSet,
  onPlayTrack,
  onAddToQueue,
  onOpenAddToPlaylist,
  onSelectArtist,
  onSelectAlbum,
}: SearchStudioViewProps) {
  const topTrack = tracks[0] || null;

  return (
    <div className="space-y-6 max-w-6xl" data-testid="search-results-view">
      {/* Frosted Glass Search Header */}
      <ScrollReveal immediate y={12} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-2xl p-4 sm:p-5 space-y-4 shadow-[0_12px_36px_rgba(0,0,0,0.12)]">
        <div className="relative flex items-center">
          <Search className="w-5 h-5 text-[var(--kova-signal)] absolute left-4 pointer-events-none" />
          <input
            type="search"
            data-testid="studio-search-input"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder={
              mode === 'songs'
                ? 'Search songs by title (e.g. Blinding Lights, Closer, Starboy)...'
                : mode === 'artists'
                  ? 'Search artists by name...'
                  : mode === 'albums'
                    ? 'Search albums by title...'
                    : 'Search songs, artists, or albums...'
            }
            aria-label="Search songs, artists, and albums"
            className="w-full h-12 pl-12 pr-24 rounded-2xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-sm sm:text-base text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
          />
          {loading ? (
            <Loader2 className="w-4 h-4 text-[var(--kova-signal)] animate-spin absolute right-16 pointer-events-none" />
          ) : null}
          {query && (
            <button
              type="button"
              onClick={() => onChangeQuery('')}
              className="absolute right-3 h-8 px-3 rounded-xl bg-[var(--kova-glass)] border border-[var(--kova-glass-border)] hover:text-[var(--kova-signal)] text-xs font-medium text-[var(--kova-muted)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Mode-Aware Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-glass-strong)] border border-[var(--kova-glass-border)]"
            role="tablist"
            aria-label="Search filter"
          >
            {(
              [
                ['all', 'All'],
                ['songs', `Songs${tracks.length ? ` (${tracks.length})` : ''}`],
                ['artists', `Artists${artists.length ? ` (${artists.length})` : ''}`],
                ['albums', `Albums${albums.length ? ` (${albums.length})` : ''}`],
              ] as Array<[SearchMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                data-testid={`search-mode-${id}`}
                onClick={() => onModeChange(id)}
                className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  mode === id
                    ? 'bg-[var(--kova-signal)] text-[var(--kova-on-signal)] shadow-xs'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'songs' && query.trim() && (
            <span className="text-xs text-[var(--kova-muted)]">
              Ranked strictly by song title match
            </span>
          )}
        </div>
      </ScrollReveal>

      {/* Empty Query / No Match States */}
      {!query.trim() ? (
        <ScrollReveal immediate delay={0.05} y={12} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--kova-text)]">Popular Searches</h2>
          <div className="flex flex-wrap gap-2">
            {QUICK_SEARCH_SUGGESTIONS.map((term, idx) => (
              <RevealItem key={term} index={idx} immediate y={8}>
                <button
                  type="button"
                  onClick={() => onChangeQuery(term)}
                  className="h-9 px-4 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] transition cursor-pointer"
                >
                  {term}
                </button>
              </RevealItem>
            ))}
          </div>
        </ScrollReveal>
      ) : tracks.length === 0 && artists.length === 0 && albums.length === 0 && !loading ? (
        <ScrollReveal immediate y={12} className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-12 text-center space-y-2">
          <Music2 className="w-8 h-8 text-[var(--kova-signal)] mx-auto opacity-80" />
          <div className="text-base font-semibold text-[var(--kova-text)]">
            No matches found for &ldquo;{query.trim()}&rdquo;
          </div>
          <p className="text-xs text-[var(--kova-muted)]">
            Try another song title, artist name, or album.
          </p>
        </ScrollReveal>
      ) : (
        <div className="space-y-8">
          {/* Songs & Top Result */}
          {(mode === 'all' || mode === 'songs') && tracks.length > 0 && (
            <section
              className={
                mode === 'all' && topTrack
                  ? 'grid lg:grid-cols-[330px_1fr] gap-5 items-start'
                  : 'space-y-3'
              }
            >
              {mode === 'all' && topTrack && (
                <ScrollReveal immediate y={14} className="space-y-3">
                  <h2 className="text-base font-semibold text-[var(--kova-text)]">Top Result</h2>
                  <div className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] backdrop-blur-xl p-5 space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="relative w-20 h-20 rounded-2xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0 shadow-md">
                        <AlbumArt src={topTrack.coverUrl} alt={topTrack.album} sizes="80px" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg font-bold text-[var(--kova-text)] line-clamp-2 leading-snug">
                          {topTrack.title}
                        </div>
                        <div className="text-xs text-[var(--kova-muted)] truncate mt-1">
                          <ArtistLinks
                            artist={topTrack.artist}
                            onOpenArtist={(artistName) => onSelectArtist({ name: artistName } as ArtistProfile)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(topTrack, tracks)}
                        className="flex-1 h-10 px-4 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 transition cursor-pointer"
                      >
                        {currentTrackId === topTrack.id && isPlaying ? (
                          <>
                            <Pause className="w-4 h-4 fill-current" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current" />
                            Play Now
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddToQueue(topTrack)}
                        title="Add to Queue"
                        aria-label={`Add ${topTrack.title} to queue`}
                        className="h-10 w-10 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer"
                      >
                        <ListEnd className="w-4 h-4" />
                      </button>

                      {!playlistTrackIdSet.has(topTrack.id) && (
                        <button
                          type="button"
                          data-testid="search-top-add-playlist"
                          onClick={() => onOpenAddToPlaylist(topTrack)}
                          title="Add to Playlist"
                          aria-label={`Add ${topTrack.title} to playlist`}
                          className="h-10 w-10 rounded-full border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] flex items-center justify-center text-[var(--kova-text)] transition cursor-pointer"
                        >
                          <ListPlus className="w-4 h-4 text-[var(--kova-signal)]" />
                        </button>
                      )}
                    </div>
                  </div>
                </ScrollReveal>
              )}

              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[var(--kova-text)]">Songs</h2>
                  <span className="text-xs text-[var(--kova-muted)] tabular-nums">
                    {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
                  </span>
                </div>

                <div className="space-y-1.5" data-testid="search-songs-list">
                  {(mode === 'all' ? tracks.slice(0, 10) : tracks).map((track, idx) => {
                    const active = track.id === currentTrackId;
                    const inPlaylist = playlistTrackIdSet.has(track.id);
                    return (
                      <RevealItem key={track.id} index={idx % 8} immediate={idx < 6} y={8} scale={0.994}>
                      <div
                        data-testid="search-song-row"
                        className={`rounded-2xl border backdrop-blur-xl transition flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                          active
                            ? 'border-[var(--kova-signal)]/55 bg-[var(--kova-signal)]/10'
                            : 'border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1 text-left">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, tracks)}
                            aria-label={`Play ${track.title}`}
                            className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-glass-border)] shrink-0 cursor-pointer"
                          >
                            <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onPlayTrack(track, tracks)}
                              className={`text-sm font-semibold truncate block max-w-full text-left cursor-pointer ${
                                active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
                              }`}
                            >
                              {track.title}
                            </button>
                            <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                              <ArtistLinks
                                artist={track.artist}
                                onOpenArtist={(artistName) => onSelectArtist({ name: artistName } as ArtistProfile)}
                              />
                              <span className="opacity-70"> · {track.album}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline text-xs font-mono text-[var(--kova-muted)] tabular-nums pr-1">
                            {formatTime(track.durationSec)}
                          </span>

                          <button
                            type="button"
                            onClick={() => onAddToQueue(track)}
                            aria-label={`Add ${track.title} to queue`}
                            title="Add to Queue"
                            data-testid="search-add-queue-btn"
                            className="h-9 w-9 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] hover:text-[var(--kova-signal)] text-[var(--kova-muted)] flex items-center justify-center transition cursor-pointer"
                          >
                            <ListEnd className="w-4 h-4" />
                          </button>

                          {inPlaylist ? (
                            <span className="h-9 px-3 rounded-xl border border-[var(--kova-glass-border)] text-xs font-medium text-[var(--kova-muted)] inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              Saved
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenAddToPlaylist(track)}
                              aria-label={`Add ${track.title} to playlist`}
                              className="h-9 px-3 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass-strong)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                            >
                              <ListPlus className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              <span className="hidden sm:inline">Playlist</span>
                            </button>
                          )}
                        </div>
                      </div>
                      </RevealItem>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Artists Results */}
          {(mode === 'all' || mode === 'artists') && artists.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3">
              <div className="flex items-center gap-2">
                <UserRound className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-base font-semibold text-[var(--kova-text)]">Artists</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-6 gap-3.5">
                {artists.map((artist, idx) => (
                  <RevealItem key={artist.id} index={idx}>
                    <button
                      type="button"
                      onClick={() => onSelectArtist(artist)}
                      className="group w-full h-full overflow-hidden rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] backdrop-blur-xl p-3.5 text-center transition cursor-pointer space-y-2.5"
                    >
                      <div className="relative w-full max-w-[84px] aspect-square mx-auto rounded-full overflow-hidden border border-[var(--kova-glass-border)]">
                        <AlbumArt
                          src={artist.imageUrl}
                          alt={artist.name}
                          sizes="96px"
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--kova-text)] truncate">{artist.name}</div>
                        <div className="text-[11px] text-[var(--kova-muted)] truncate">
                          {artist.monthlyLabel || artist.genre}
                        </div>
                      </div>
                    </button>
                  </RevealItem>
                ))}
              </div>
            </ScrollReveal>
          )}

          {/* Albums Results */}
          {(mode === 'all' || mode === 'albums') && albums.length > 0 && (
            <ScrollReveal as="section" y={16} className="space-y-3">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-base font-semibold text-[var(--kova-text)]">Albums</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {albums.map((album, idx) => (
                  <RevealItem key={album.id} index={idx}>
                    <button
                      type="button"
                      onClick={() => onSelectAlbum(album)}
                      className="group w-full h-full rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-glass)] hover:bg-[var(--kova-glass-strong)] backdrop-blur-xl p-3 text-left transition cursor-pointer space-y-2.5"
                    >
                      <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--kova-glass-border)]">
                        <AlbumArt
                          src={album.coverUrl}
                          alt={album.title}
                          sizes="180px"
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--kova-text)] truncate">{album.title}</div>
                        <div className="text-xs text-[var(--kova-muted)] truncate">
                          {album.artist} · {album.year}
                        </div>
                      </div>
                    </button>
                  </RevealItem>
                ))}
              </div>
            </ScrollReveal>
          )}
        </div>
      )}
    </div>
  );
}
