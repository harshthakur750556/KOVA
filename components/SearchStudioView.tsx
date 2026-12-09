'use client';

import React, { useState } from 'react';
import {
  Search,
  X,
  Play,
  Pause,
  ListPlus,
  Loader2,
  Disc3,
  UserRound,
  Music2,
  Check,
} from 'lucide-react';
import type { ArtistProfile, LiveAlbumCard, Track } from '@/lib/types';
import { formatTime } from '@/lib/audio-utils';
import { AlbumArt } from './AlbumArt';

type SearchTab = 'all' | 'songs' | 'artists' | 'albums';

interface SearchStudioViewProps {
  query: string;
  onChangeQuery: (q: string) => void;
  loading: boolean;
  tracks: Track[];
  artists: ArtistProfile[];
  albums: LiveAlbumCard[];
  currentTrackId: string | null;
  isPlaying: boolean;
  playlistTrackIdSet: Set<string>;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onOpenAddToPlaylist: (track: Track) => void;
  onSelectArtist: (artist: ArtistProfile) => void;
  onSelectAlbum: (album: LiveAlbumCard) => void;
}

const QUICK_SEARCH_SUGGESTIONS = [
  'The Weeknd',
  'Daft Punk',
  'Tame Impala',
  'SZA',
  'Arctic Monkeys',
  'Fred again',
  'Billie Eilish',
  'Frank Ocean',
];

export function SearchStudioView({
  query,
  onChangeQuery,
  loading,
  tracks,
  artists,
  albums,
  currentTrackId,
  isPlaying,
  playlistTrackIdSet,
  onPlayTrack,
  onOpenAddToPlaylist,
  onSelectArtist,
  onSelectAlbum,
}: SearchStudioViewProps) {
  const [tab, setTab] = useState<SearchTab>('all');
  const topTrack = tracks[0] || null;

  return (
    <div className="space-y-6 max-w-6xl" data-testid="search-results-view">
      {/* Clean Studio Search Command Header */}
      <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-4 sm:p-5 space-y-4">
        <div className="relative flex items-center">
          <Search className="w-5 h-5 text-[var(--kova-signal)] absolute left-4 pointer-events-none" />
          <input
            type="search"
            data-testid="studio-search-input"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Search any song, artist, or album across Spotify & YouTube Music..."
            aria-label="Search songs, artists, and albums"
            className="w-full h-12 pl-12 pr-24 rounded-2xl bg-[var(--kova-bg)] border border-[var(--kova-line)] focus:border-[var(--kova-signal)] outline-none text-sm sm:text-base text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] transition"
          />
          {loading ? (
            <Loader2 className="w-4 h-4 text-[var(--kova-signal)] animate-spin absolute right-14 pointer-events-none" />
          ) : null}
          {query && (
            <button
              type="button"
              onClick={() => onChangeQuery('')}
              className="absolute right-3 h-8 px-3 rounded-xl bg-[var(--kova-surface-alt)] hover:text-[var(--kova-signal)] font-mono text-[10px] uppercase text-[var(--kova-muted)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-line)]">
            {(
              [
                ['all', 'All Results'],
                ['songs', `Songs (${tracks.length})`],
                ['artists', `Artists (${artists.length})`],
                ['albums', `Albums (${albums.length})`],
              ] as Array<[SearchTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`h-8 px-3 rounded-lg font-mono text-[11px] transition cursor-pointer whitespace-nowrap ${
                  tab === id
                    ? 'bg-[var(--kova-signal)] text-[#050505] font-semibold'
                    : 'text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--kova-muted)]">
            Live Scraper · Spotify · YouTube Music · Global Mirror
          </div>
        </div>
      </div>

      {/* Empty Query / No Match States */}
      {!query.trim() ? (
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--kova-text)]">Quick Searches</h2>
          <div className="flex flex-wrap gap-2">
            {QUICK_SEARCH_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => onChangeQuery(term)}
                className="h-9 px-4 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] transition cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : tracks.length === 0 && artists.length === 0 && albums.length === 0 && !loading ? (
        <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-12 text-center space-y-2">
          <Music2 className="w-8 h-8 text-[var(--kova-signal)] mx-auto opacity-80" />
          <div className="text-base font-semibold text-[var(--kova-text)]">
            No matches found for &ldquo;{query.trim()}&rdquo;
          </div>
          <p className="text-xs text-[var(--kova-muted)]">
            Try searching another artist name, track title, or album release.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Result + Top Songs Split Layout (when viewing All) */}
          {(tab === 'all' || tab === 'songs') && tracks.length > 0 && (
            <section className={tab === 'all' && topTrack ? 'grid lg:grid-cols-[340px_1fr] gap-5 items-start' : 'space-y-3'}>
              {tab === 'all' && topTrack && (
                <div className="space-y-3">
                  <h2 className="text-base font-semibold text-[var(--kova-text)]">Top Result</h2>
                  <div className="rounded-3xl border border-[var(--kova-line)] bg-[var(--kova-surface)] p-5 space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="relative w-20 h-20 rounded-2xl overflow-hidden border border-[var(--kova-line)] shrink-0 bg-[var(--kova-surface-alt)]">
                        <AlbumArt src={topTrack.coverUrl} alt={topTrack.album} sizes="80px" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg font-semibold text-[var(--kova-text)] line-clamp-2 leading-snug">
                          {topTrack.title}
                        </div>
                        <div className="text-xs text-[var(--kova-muted)] truncate mt-1">
                          {topTrack.artist} · {topTrack.album}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(topTrack, tracks)}
                        className="flex-1 h-10 px-4 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 hover:brightness-110 transition cursor-pointer"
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

                      {!playlistTrackIdSet.has(topTrack.id) && (
                        <button
                          type="button"
                          data-testid="search-top-add-playlist"
                          onClick={() => onOpenAddToPlaylist(topTrack)}
                          className="h-10 px-3.5 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        >
                          <ListPlus className="w-4 h-4 text-[var(--kova-signal)]" />
                          Playlist
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[var(--kova-text)]">Songs</h2>
                  <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
                    {tracks.length} matches
                  </span>
                </div>

                <div className="space-y-1.5">
                  {(tab === 'all' ? tracks.slice(0, 8) : tracks).map((track) => {
                    const active = track.id === currentTrackId;
                    const inPlaylist = playlistTrackIdSet.has(track.id);
                    return (
                      <div
                        key={track.id}
                        className={`rounded-2xl border transition flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                          active
                            ? 'border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/[0.07]'
                            : 'border-[var(--kova-line)]/70 bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)]/75'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, tracks)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--kova-line)]/80 shrink-0 bg-[var(--kova-surface-alt)]">
                            <AlbumArt src={track.coverUrl} alt={track.album} sizes="48px" />
                          </div>
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium truncate ${
                                active ? 'text-[var(--kova-signal)]' : 'text-[var(--kova-text)]'
                              }`}
                            >
                              {track.title}
                            </div>
                            <div className="text-xs text-[var(--kova-muted)] truncate mt-0.5">
                              {track.artist} · {track.album}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="hidden sm:inline font-mono text-xs text-[var(--kova-muted)] tabular-nums">
                            {formatTime(track.durationSec)}
                          </span>

                          {inPlaylist ? (
                            <span className="h-9 px-3 rounded-xl border border-[var(--kova-line)] font-mono text-[10px] uppercase text-[var(--kova-muted)] inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              Saved
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenAddToPlaylist(track)}
                              aria-label={`Add ${track.title} to playlist`}
                              className="h-9 px-3 rounded-xl border border-[var(--kova-line)] bg-[var(--kova-surface-alt)] hover:border-[var(--kova-signal)] text-xs font-medium text-[var(--kova-text)] inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                            >
                              <ListPlus className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
                              <span className="hidden sm:inline">Add to Playlist</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Artists Results */}
          {(tab === 'all' || tab === 'artists') && artists.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <UserRound className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-base font-semibold text-[var(--kova-text)]">Artists</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3.5">
                {artists.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() => onSelectArtist(artist)}
                    className="group rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] p-3.5 text-center transition cursor-pointer space-y-2.5"
                  >
                    <div className="relative w-24 h-24 mx-auto rounded-full overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]">
                      <AlbumArt
                        src={artist.imageUrl}
                        alt={artist.name}
                        sizes="96px"
                        className="group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--kova-text)] truncate">{artist.name}</div>
                      <div className="text-[11px] text-[var(--kova-muted)] truncate">
                        {artist.monthlyLabel || artist.genre}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Albums Results */}
          {(tab === 'all' || tab === 'albums') && albums.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-[var(--kova-signal)]" />
                <h2 className="text-base font-semibold text-[var(--kova-text)]">Albums</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
                {albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => onSelectAlbum(album)}
                    className="group rounded-2xl border border-[var(--kova-line)] bg-[var(--kova-surface)] hover:bg-[var(--kova-surface-alt)] p-3 text-left transition cursor-pointer space-y-2.5"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--kova-line)] bg-[var(--kova-surface-alt)]">
                      <AlbumArt
                        src={album.coverUrl}
                        alt={album.title}
                        sizes="180px"
                        className="group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--kova-text)] truncate">{album.title}</div>
                      <div className="text-xs text-[var(--kova-muted)] truncate">
                        {album.artist} · {album.year}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
