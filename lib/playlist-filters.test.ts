import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from './types';
import { filterAndSortPlaylistTracks, formatShortDate } from './playlist-filters';

const SAMPLE_TRACKS: Track[] = [
  {
    id: 't1',
    title: 'Midnight City',
    artist: 'M83',
    album: 'Hurry Up, We Are Dreaming',
    year: 2011,
    durationSec: 243,
    codec: 'FLAC',
    bitDepth: 24,
    sampleRateKhz: 96,
    fileSizeBytes: 50_000_000,
    coverUrl: '/covers/chrome-nocturne.webp',
    source: 'spotify',
    synthPreset: 'chrome',
    liked: true,
    offlineCached: false,
    addedAt: '2025-01-15T10:00:00.000Z',
  },
  {
    id: 't2',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    year: 2020,
    durationSec: 200,
    codec: 'FLAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 30_000_000,
    coverUrl: '/covers/solstice-drift.webp',
    source: 'spotify',
    synthPreset: 'solstice',
    liked: false,
    offlineCached: true,
    addedAt: '2025-03-20T12:00:00.000Z',
  },
  {
    id: 't3',
    title: 'Afterglow',
    artist: 'Ed Sheeran',
    album: 'Afterglow Single',
    year: 2020,
    durationSec: 185,
    codec: 'ALAC',
    bitDepth: 24,
    sampleRateKhz: 192,
    fileSizeBytes: 60_000_000,
    coverUrl: '/covers/velvet-static.webp',
    source: 'spotify',
    synthPreset: 'velvet',
    liked: true,
    offlineCached: true,
    addedAt: '2024-11-02T08:30:00.000Z',
  },
];

test('filters strictly within playlist tracks by title, artist, or album', () => {
  const byTitle = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: 'blinding',
    filter: 'all',
    sort: 'default',
  });
  assert.deepEqual(
    byTitle.map((t) => t.id),
    ['t2'],
  );

  const byArtist = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: 'm83',
    filter: 'all',
    sort: 'default',
  });
  assert.deepEqual(
    byArtist.map((t) => t.id),
    ['t1'],
  );

  const none = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: 'nonexistent song xyz',
    filter: 'all',
    sort: 'default',
  });
  assert.equal(none.length, 0);
});

test('sorts playlist tracks by name, artist, date added, and duration', () => {
  const titleAsc = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'all',
    sort: 'title_asc',
  });
  assert.deepEqual(
    titleAsc.map((t) => t.title),
    ['Afterglow', 'Blinding Lights', 'Midnight City'],
  );

  const titleDesc = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'all',
    sort: 'title_desc',
  });
  assert.deepEqual(
    titleDesc.map((t) => t.title),
    ['Midnight City', 'Blinding Lights', 'Afterglow'],
  );

  const dateDesc = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'all',
    sort: 'date_desc',
  });
  assert.deepEqual(
    dateDesc.map((t) => t.id),
    ['t2', 't1', 't3'],
  );

  const dateAsc = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'all',
    sort: 'date_asc',
  });
  assert.deepEqual(
    dateAsc.map((t) => t.id),
    ['t3', 't1', 't2'],
  );

  const durationAsc = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'all',
    sort: 'duration_asc',
  });
  assert.deepEqual(
    durationAsc.map((t) => t.id),
    ['t3', 't2', 't1'],
  );
});

test('applies liked, offline, and hi-res filters accurately', () => {
  const liked = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'liked',
    sort: 'default',
  });
  assert.deepEqual(
    liked.map((t) => t.id),
    ['t1', 't3'],
  );

  const offline = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'offline',
    sort: 'default',
  });
  assert.deepEqual(
    offline.map((t) => t.id),
    ['t2', 't3'],
  );

  const hires = filterAndSortPlaylistTracks(SAMPLE_TRACKS, {
    query: '',
    filter: 'hires',
    sort: 'default',
  });
  assert.deepEqual(
    hires.map((t) => t.id),
    ['t1', 't3'],
  );
});

test('formats ISO dates concisely', () => {
  assert.equal(formatShortDate('2025-03-20T12:00:00.000Z'), 'Mar 20, 2025');
  assert.equal(formatShortDate(undefined), '—');
});
