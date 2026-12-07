import type { Track } from './types';

export type PlaylistSortOption =
  | 'default'
  | 'title_asc'
  | 'title_desc'
  | 'artist_asc'
  | 'date_desc'
  | 'date_asc'
  | 'duration_asc'
  | 'duration_desc';

export type PlaylistFilterOption = 'all' | 'liked' | 'offline' | 'hires';

export function filterAndSortPlaylistTracks(
  tracks: Track[],
  options: {
    query: string;
    filter: PlaylistFilterOption;
    sort: PlaylistSortOption;
  },
): Track[] {
  const q = options.query.trim().toLowerCase();

  let result = tracks.filter((t) => {
    if (options.filter === 'liked' && !t.liked) return false;
    if (options.filter === 'offline' && !t.offlineCached) return false;
    if (options.filter === 'hires' && !(t.bitDepth >= 24 || t.sampleRateKhz > 48)) return false;

    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q)
    );
  });

  if (options.sort === 'default') {
    return result;
  }

  result = [...result];
  switch (options.sort) {
    case 'title_asc':
      result.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
      break;
    case 'title_desc':
      result.sort((a, b) => b.title.localeCompare(a.title, undefined, { sensitivity: 'base' }));
      break;
    case 'artist_asc':
      result.sort((a, b) => {
        const cmp = a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      });
      break;
    case 'date_desc':
      result.sort((a, b) => parseAddedTime(b.addedAt) - parseAddedTime(a.addedAt));
      break;
    case 'date_asc':
      result.sort((a, b) => parseAddedTime(a.addedAt) - parseAddedTime(b.addedAt));
      break;
    case 'duration_asc':
      result.sort((a, b) => a.durationSec - b.durationSec);
      break;
    case 'duration_desc':
      result.sort((a, b) => b.durationSec - a.durationSec);
      break;
  }

  return result;
}

function parseAddedTime(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function formatShortDate(iso: string | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
