import {
  artistNamesMatchForLookup,
  isNoiseTributeTrack,
  normalizeArtistLookupKey,
  stripArtistChannelSuffix,
} from './artist-parser';
import type { ArtistProfile, LiveAlbumCard, Track } from './types';

const YTM_BASE_URL = 'https://music.youtube.com/youtubei/v1';
const YTM_CLIENT_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20250129.01.00',
    hl: 'en',
    gl: 'US',
  },
};

export interface YtmArtistSearchCandidate {
  browseId: string;
  name: string;
  subscribers?: string;
  thumbnail?: string;
}

export interface YtmArtistPageResult {
  browseId: string;
  name: string;
  imageUrl: string;
  monthlyLabel?: string;
  songs: Track[];
  albums: LiveAlbumCard[];
  relatedArtists: ArtistProfile[];
}

function getRunsText(node: any): string {
  const runs = node?.runs;
  if (!Array.isArray(runs)) return String(node?.simpleText || '').trim();
  return runs.map((r: any) => r?.text || '').join('').trim();
}

function upgradeYtmThumbnail(url: string | undefined | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.includes('googleusercontent.com') || raw.includes('ggpht.com')) {
    return raw.replace(/=w\d+-h\d+[^?#]*/, '=w1000-h1000-l90-rj');
  }
  return raw;
}

function pickBestThumbnail(thumbnails: any[] | undefined): string {
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return '';
  const sorted = [...thumbnails]
    .filter((t) => typeof t?.url === 'string' && t.url.trim())
    .sort((a, b) => Number(b?.width || 0) - Number(a?.width || 0));
  return upgradeYtmThumbnail(sorted[0]?.url || '');
}

export function parseDurationTextToSec(text: string | undefined | null): number {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  const parts = clean.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function collectObjectsWithKey(root: any, targetKey: string, out: any[] = [], depth = 0): any[] {
  if (!root || typeof root !== 'object' || depth > 14) return out;
  if (Array.isArray(root)) {
    for (const item of root) collectObjectsWithKey(item, targetKey, out, depth + 1);
    return out;
  }
  if (targetKey in root) out.push(root[targetKey]);
  for (const key of Object.keys(root)) {
    if (key === targetKey) continue;
    collectObjectsWithKey(root[key], targetKey, out, depth + 1);
  }
  return out;
}

export function parseYtmArtistSearchResults(payload: any, targetName: string): YtmArtistSearchCandidate | null {
  const renderers = collectObjectsWithKey(payload, 'musicResponsiveListItemRenderer');
  const targetKey = normalizeArtistLookupKey(targetName);
  const candidates: Array<YtmArtistSearchCandidate & { score: number }> = [];

  for (const item of renderers) {
    const navEndpoint = item?.navigationEndpoint?.browseEndpoint;
    const browseId = String(navEndpoint?.browseId || '').trim();
    if (!browseId.startsWith('UC')) continue;

    const flexColumns = Array.isArray(item?.flexColumns) ? item.flexColumns : [];
    const name = stripArtistChannelSuffix(
      getRunsText(flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text),
    );
    if (!name) continue;

    const metaText = getRunsText(flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text);
    const thumb = pickBestThumbnail(item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails);

    const candKey = normalizeArtistLookupKey(name);
    let score = 0;
    if (candKey === targetKey) score += 100;
    else if (artistNamesMatchForLookup(name, targetName)) score += 75;
    else if (targetKey.length >= 4 && (candKey.includes(targetKey) || targetKey.includes(candKey))) score += 30;
    else continue;

    if (/artist/i.test(metaText)) score += 20;
    if (/subscriber/i.test(metaText)) score += 10;

    const subMatch = metaText.match(/([\d.,]+[KMB]?\s+(?:subscribers?|monthly audience))/i);
    candidates.push({
      browseId,
      name,
      subscribers: subMatch ? subMatch[1] : undefined,
      thumbnail: thumb || undefined,
      score,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return null;
  const best = candidates[0];
  return {
    browseId: best.browseId,
    name: best.name,
    subscribers: best.subscribers,
    thumbnail: best.thumbnail,
  };
}

export function parseYtmArtistBrowsePayload(
  payload: any,
  fallbackName: string,
  browseId: string,
): YtmArtistPageResult {
  const header =
    payload?.header?.musicImmersiveHeaderRenderer ||
    payload?.header?.musicVisualHeaderRenderer ||
    payload?.header?.musicHeaderRenderer ||
    null;

  const displayName =
    stripArtistChannelSuffix(getRunsText(header?.title)) || stripArtistChannelSuffix(fallbackName);
  const imageUrl =
    pickBestThumbnail(header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails) ||
    pickBestThumbnail(header?.foregroundThumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails) ||
    '';
  const subText = getRunsText(header?.subscriptionButton?.subscribeButtonRenderer?.subscriberCountText);

  const songs: Track[] = [];
  const albums: LiveAlbumCard[] = [];
  const relatedArtists: ArtistProfile[] = [];
  const seenTrackKeys = new Set<string>();
  const seenAlbumKeys = new Set<string>();
  const seenRelatedKeys = new Set<string>();
  const currentYear = new Date().getFullYear();
  const nowIso = new Date().toISOString();

  const listItems = collectObjectsWithKey(payload?.contents, 'musicResponsiveListItemRenderer');
  for (const item of listItems) {
    const flexColumns = Array.isArray(item?.flexColumns) ? item.flexColumns : [];
    const title = getRunsText(flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
    if (!title) continue;

    const videoId =
      item?.playlistItemData?.videoId ||
      item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
        ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
      item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]
        ?.navigationEndpoint?.watchEndpoint?.videoId ||
      '';
    if (!videoId || typeof videoId !== 'string') continue;

    const metaRuns = flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const metaText = getRunsText(flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text);
    const col2Text = getRunsText(flexColumns[2]?.musicResponsiveListItemFlexColumnRenderer?.text);
    const col3Text = getRunsText(flexColumns[3]?.musicResponsiveListItemFlexColumnRenderer?.text);

    let trackArtist = '';
    let albumName = '';
    for (const run of metaRuns) {
      const txt = String(run?.text || '').trim();
      if (!txt || txt === '•' || txt === '·' || txt === '&' || txt === ',') continue;
      const bid = String(run?.navigationEndpoint?.browseEndpoint?.browseId || '');
      if (bid.startsWith('UC') && !trackArtist) trackArtist = txt;
      else if (bid.startsWith('MPREb_') && !albumName) albumName = txt;
    }
    if (!trackArtist) {
      const firstSeg = metaText.split(/\s*[•·]\s*/)[0]?.trim() || '';
      trackArtist = stripArtistChannelSuffix(firstSeg) || displayName;
    }
    if (!albumName && col2Text && !/^\d+:\d+$/.test(col2Text) && !/plays?|views?/i.test(col2Text)) {
      albumName = col2Text;
    }

    if (isNoiseTributeTrack(title, trackArtist, displayName)) continue;

    const durationMatch =
      col3Text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/) ||
      col2Text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/) ||
      metaText.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
    const durationSec = parseDurationTextToSec(durationMatch?.[1]) || 195;

    const dedupeKey = title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (!dedupeKey || seenTrackKeys.has(dedupeKey)) continue;
    seenTrackKeys.add(dedupeKey);

    const coverUrl =
      pickBestThumbnail(item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails) || imageUrl;

    songs.push({
      id: `ytm-${videoId}`,
      title,
      artist: trackArtist,
      album: albumName || 'Single',
      year: currentYear,
      durationSec,
      codec: 'AAC',
      bitDepth: 16,
      sampleRateKhz: 44.1,
      bitrateKbps: 256,
      fileSizeBytes: Math.round(((256 * 1000) / 8) * durationSec),
      coverUrl: coverUrl || '/covers/chrome-nocturne.jpg',
      source: 'youtube',
      genre: 'Music',
      synthPreset: 'chrome',
      liked: false,
      offlineCached: false,
      addedAt: nowIso,
    });
    if (songs.length >= 25) break;
  }

  const twoRowItems = collectObjectsWithKey(payload?.contents, 'musicTwoRowItemRenderer');
  for (const card of twoRowItems) {
    const title = getRunsText(card?.title);
    if (!title) continue;
    const nav = card?.navigationEndpoint?.browseEndpoint;
    const cardBrowseId = String(nav?.browseId || '').trim();
    const pageType = String(
      nav?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || '',
    );
    const subtitle = getRunsText(card?.subtitle);
    const coverUrl = pickBestThumbnail(
      card?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails,
    );

    if (cardBrowseId.startsWith('MPREb_') || pageType.includes('ALBUM')) {
      const aKey = title.toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!aKey || seenAlbumKeys.has(aKey)) continue;
      seenAlbumKeys.add(aKey);
      const yearMatch = subtitle.match(/\b(19|20)\d{2}\b/);
      const year = yearMatch ? Number.parseInt(yearMatch[0], 10) : currentYear;
      albums.push({
        id: cardBrowseId || `ytm-alb-${aKey}`,
        title,
        artist: displayName,
        year,
        releaseDate: yearMatch ? yearMatch[0] : undefined,
        recordType: /single/i.test(subtitle) ? 'single' : /ep/i.test(subtitle) ? 'ep' : 'album',
        coverUrl: coverUrl || imageUrl,
        trackCount: /single/i.test(subtitle) ? 1 : 6,
        source: 'youtube_music',
      });
    } else if (
      (cardBrowseId.startsWith('UC') || pageType.includes('ARTIST')) &&
      cardBrowseId !== browseId &&
      normalizeArtistLookupKey(title) !== normalizeArtistLookupKey(displayName)
    ) {
      const rKey = normalizeArtistLookupKey(title);
      if (!rKey || seenRelatedKeys.has(rKey)) continue;
      seenRelatedKeys.add(rKey);
      relatedArtists.push({
        id: cardBrowseId || `ytm-rel-${rKey}`,
        name: stripArtistChannelSuffix(title),
        imageUrl: coverUrl || '/covers/chrome-nocturne.jpg',
        genre: 'Related Artist',
        monthlyLabel: 'Related',
        source: 'youtube_music',
        externalUrl: cardBrowseId ? `https://music.youtube.com/channel/${cardBrowseId}` : undefined,
      });
    }
  }

  return {
    browseId,
    name: displayName,
    imageUrl,
    monthlyLabel: subText || undefined,
    songs,
    albums: albums.slice(0, 16),
    relatedArtists: relatedArtists.slice(0, 10),
  };
}

async function ytmPost(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs = 4800,
): Promise<any | null> {
  try {
    const res = await fetch(`${YTM_BASE_URL}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': YTM_CLIENT_CONTEXT.client.clientVersion,
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify({ context: YTM_CLIENT_CONTEXT, ...body }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Fetches an artist's profile, top songs, albums/singles, and related artists directly
 * from YouTube Music's keyless Innertube API — especially reliable for indie and regional artists.
 */
export async function fetchYouTubeMusicArtistPage(
  artistName: string,
  timeoutMs = 4800,
): Promise<YtmArtistPageResult | null> {
  const cleanName = stripArtistChannelSuffix(artistName);
  if (!cleanName) return null;

  const searchPayload = await ytmPost(
    'search',
    {
      query: cleanName,
      params: 'EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D',
    },
    timeoutMs,
  );
  if (!searchPayload) return null;

  const searchMatch = parseYtmArtistSearchResults(searchPayload, cleanName);
  if (!searchMatch) return null;

  const browsePayload = await ytmPost('browse', { browseId: searchMatch.browseId }, timeoutMs);
  if (!browsePayload) return null;

  const parsed = parseYtmArtistBrowsePayload(
    browsePayload,
    searchMatch.name || cleanName,
    searchMatch.browseId,
  );
  if (!parsed.imageUrl && searchMatch.thumbnail) {
    parsed.imageUrl = searchMatch.thumbnail;
  }
  if (!parsed.monthlyLabel && searchMatch.subscribers) {
    parsed.monthlyLabel = searchMatch.subscribers;
  }
  return parsed;
}
