/**
 * Direct JioSaavn Web API client with zero-dependency pure-TS DES-ECB URL decoder.
 * Avoids third-party wrapper quotas (e.g., saavn.sumit.co Cloudflare Error 1027) and
 * works identically in Node 22 (OpenSSL 3.5 without legacy DES), Edge, and Cloudflare Workers.
 */

const IP = [
  58, 50, 42, 34, 26, 18, 10, 2,
  60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6,
  64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1,
  59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5,
  63, 55, 47, 39, 31, 23, 15, 7,
];

const FP = [
  40, 8, 48, 16, 56, 24, 64, 32,
  39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30,
  37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28,
  35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26,
  33, 1, 41, 9, 49, 17, 57, 25,
];

const E_TABLE = [
  32, 1, 2, 3, 4, 5,
  4, 5, 6, 7, 8, 9,
  8, 9, 10, 11, 12, 13,
  12, 13, 14, 15, 16, 17,
  16, 17, 18, 19, 20, 21,
  20, 21, 22, 23, 24, 25,
  24, 25, 26, 27, 28, 29,
  28, 29, 30, 31, 32, 1,
];

const P_TABLE = [
  16, 7, 20, 21, 29, 12, 28, 17,
  1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9,
  19, 13, 30, 6, 22, 11, 4, 25,
];

const PC1 = [
  57, 49, 41, 33, 25, 17, 9,
  1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27,
  19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15,
  7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29,
  21, 13, 5, 28, 20, 12, 4,
];

const PC2 = [
  14, 17, 11, 24, 1, 5,
  3, 28, 15, 6, 21, 10,
  23, 19, 12, 4, 26, 8,
  16, 7, 27, 20, 13, 2,
  41, 52, 31, 37, 47, 55,
  30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53,
  46, 42, 50, 36, 29, 32,
];

const KEY_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const SBOX: number[][] = [
  [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7, 0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8, 4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0, 15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13],
  [15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10, 3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5, 0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15, 13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9],
  [10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8, 13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1, 13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7, 1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12],
  [7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15, 13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9, 10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4, 3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14],
  [2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9, 14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6, 4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14, 11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3],
  [12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11, 10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8, 9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6, 4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13],
  [4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1, 13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6, 1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2, 6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12],
  [13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7, 1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2, 7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8, 2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11],
];

const SAAVN_DES_KEY = new Uint8Array([0x33, 0x38, 0x33, 0x34, 0x36, 0x35, 0x39, 0x31]); // '38346591'

function permuteBits(src: Uint8Array, table: number[]): Uint8Array {
  const out = new Uint8Array(table.length);
  for (let i = 0; i < table.length; i++) {
    out[i] = src[table[i] - 1];
  }
  return out;
}

function bytesToBits(bytes: Uint8Array, offset = 0, len = 8): Uint8Array {
  const bits = new Uint8Array(len * 8);
  for (let i = 0; i < len; i++) {
    const b = bytes[offset + i] ?? 0;
    for (let j = 0; j < 8; j++) {
      bits[i * 8 + j] = (b >> (7 - j)) & 1;
    }
  }
  return bits;
}

function bitsToBytes(bits: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    let val = 0;
    for (let j = 0; j < 8; j++) {
      val = (val << 1) | bits[i * 8 + j];
    }
    bytes[i] = val;
  }
  return bytes;
}

function leftRotate28(bits: Uint8Array, shift: number): Uint8Array {
  const out = new Uint8Array(28);
  for (let i = 0; i < 28; i++) {
    out[i] = bits[(i + shift) % 28];
  }
  return out;
}

let cachedSubkeys: Uint8Array[] | null = null;
function getSaavnSubkeys(): Uint8Array[] {
  if (cachedSubkeys) return cachedSubkeys;
  const keyBits = bytesToBits(SAAVN_DES_KEY, 0, 8);
  const perm = permuteBits(keyBits, PC1);
  let c: Uint8Array = perm.slice(0, 28);
  let d: Uint8Array = perm.slice(28, 56);
  const subkeys: Uint8Array[] = [];
  for (let r = 0; r < 16; r++) {
    c = leftRotate28(c, KEY_SHIFTS[r]);
    d = leftRotate28(d, KEY_SHIFTS[r]);
    const cd = new Uint8Array(56);
    cd.set(c, 0);
    cd.set(d, 28);
    subkeys.push(permuteBits(cd, PC2));
  }
  cachedSubkeys = subkeys;
  return subkeys;
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const clean = b64.trim();
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function decryptDesEcbBlock(blockBits: Uint8Array, subkeys: Uint8Array[]): Uint8Array {
  const p = permuteBits(blockBits, IP);
  let left = p.slice(0, 32);
  let right = p.slice(32, 64);

  for (let r = 15; r >= 0; r--) {
    const expanded = permuteBits(right, E_TABLE);
    const k = subkeys[r];
    for (let i = 0; i < 48; i++) expanded[i] ^= k[i];

    const sOut = new Uint8Array(32);
    for (let s = 0; s < 8; s++) {
      const o = s * 6;
      const row = (expanded[o] << 1) | expanded[o + 5];
      const col =
        (expanded[o + 1] << 3) |
        (expanded[o + 2] << 2) |
        (expanded[o + 3] << 1) |
        expanded[o + 4];
      const val = SBOX[s][row * 16 + col];
      const so = s * 4;
      sOut[so] = (val >> 3) & 1;
      sOut[so + 1] = (val >> 2) & 1;
      sOut[so + 2] = (val >> 1) & 1;
      sOut[so + 3] = val & 1;
    }

    const fOut = permuteBits(sOut, P_TABLE);
    const nextRight = new Uint8Array(32);
    for (let i = 0; i < 32; i++) nextRight[i] = left[i] ^ fOut[i];
    left = right;
    right = nextRight;
  }

  const combined = new Uint8Array(64);
  combined.set(right, 0);
  combined.set(left, 32);
  return permuteBits(combined, FP);
}

/**
 * Decodes JioSaavn's encrypted_media_url into ranked HTTPS AAC download URLs (96/160/320 kbps).
 */
export function decodeJioSaavnMediaUrls(
  encryptedMediaUrl: string | undefined | null,
): Array<{ quality: string; url: string }> {
  if (!encryptedMediaUrl) return [];
  const data = base64ToBytes(encryptedMediaUrl);
  if (!data || data.length === 0 || data.length % 8 !== 0) return [];

  const subkeys = getSaavnSubkeys();
  const outBytes = new Uint8Array(data.length);
  for (let off = 0; off < data.length; off += 8) {
    const bits = bytesToBits(data, off, 8);
    const dec = decryptDesEcbBlock(bits, subkeys);
    outBytes.set(bitsToBytes(dec), off);
  }

  // Strip PKCS#7 padding
  const padLen = outBytes[outBytes.length - 1];
  const validLen =
    padLen > 0 && padLen <= 8 && outBytes.slice(outBytes.length - padLen).every((b) => b === padLen)
      ? outBytes.length - padLen
      : outBytes.length;

  let decoded = '';
  for (let i = 0; i < validLen; i++) decoded += String.fromCharCode(outBytes[i]);
  decoded = decoded.trim().replace(/^http:\/\//i, 'https://');
  if (!decoded.startsWith('https://') || !/saavncdn\./i.test(decoded)) return [];

  // Normalize extension and generate bitrate variants
  const variants: Array<{ quality: string; url: string }> = [
    { quality: '96kbps', url: decoded.replace(/_(96|160|320)\.(mp4|m4a)/i, '_96.mp4') },
    { quality: '160kbps', url: decoded.replace(/_(96|160|320)\.(mp4|m4a)/i, '_160.mp4') },
    { quality: '320kbps', url: decoded.replace(/_(96|160|320)\.(mp4|m4a)/i, '_320.mp4') },
  ];

  // Deduplicate if regex didn't match
  const seen = new Set<string>();
  return variants.filter((v) => {
    if (seen.has(v.url)) return false;
    seen.add(v.url);
    return true;
  });
}

export interface JioSaavnDirectApiResult {
  id?: string;
  name?: string;
  title?: string;
  primaryArtists?: string;
  artists?: { primary?: Array<{ name?: string }> };
  duration?: number | string;
  language?: string;
  label?: string;
  album?: { name?: string };
  downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>;
}

interface SaavnRawSearchItem {
  id?: string;
  title?: string;
  subtitle?: string;
  language?: string;
  more_info?: {
    duration?: string | number;
    album?: string;
    label?: string;
    encrypted_media_url?: string;
    artistMap?: {
      primary_artists?: Array<{ name?: string }>;
    };
  };
}

export async function fetchJioSaavnDirectSearch(
  query: string,
  limit = 10,
  timeoutMs = 4200,
): Promise<{
  ok: boolean;
  status: number | null;
  error?: string;
  results: JioSaavnDirectApiResult[];
}> {
  const clean = query.trim();
  if (!clean) return { ok: true, status: 200, results: [] };

  const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&q=${encodeURIComponent(clean)}&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=${Math.min(20, Math.max(1, limit))}`;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
        Referer: 'https://www.jiosaavn.com/',
      },
      signal: ctrl?.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `http_${res.status}`, results: [] };
    }
    const text = await res.text();
    let json: { results?: SaavnRawSearchItem[] };
    try {
      json = JSON.parse(text) as { results?: SaavnRawSearchItem[] };
    } catch {
      return { ok: false, status: res.status, error: 'non_json', results: [] };
    }
    const rawList = Array.isArray(json?.results) ? json.results : [];
    const results: JioSaavnDirectApiResult[] = rawList.map((item) => {
      const more = item.more_info || {};
      const primaryArtists = Array.isArray(more.artistMap?.primary_artists)
        ? more.artistMap!.primary_artists!.map((a) => ({ name: a.name || '' })).filter((a) => a.name)
        : [];
      const fallbackSubtitleArtist =
        primaryArtists.length === 0 && item.subtitle
          ? item.subtitle.split(' - ')[0]?.trim() || ''
          : '';
      const dl = decodeJioSaavnMediaUrls(more.encrypted_media_url);
      return {
        id: item.id,
        name: item.title,
        title: item.title,
        primaryArtists:
          primaryArtists.map((a) => a.name).join(', ') || fallbackSubtitleArtist || undefined,
        artists: primaryArtists.length > 0 ? { primary: primaryArtists } : undefined,
        duration: more.duration,
        language: item.language,
        label: more.label,
        album: more.album ? { name: more.album } : undefined,
        downloadUrl: dl,
      };
    });
    return { ok: true, status: res.status, results };
  } catch (err) {
    return {
      ok: false,
      status: null,
      error: err instanceof Error ? err.name : 'network_error',
      results: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface JioSaavnArtistPageResult {
  artistId: string;
  name: string;
  imageUrl: string;
  songs: JioSaavnDirectApiResult[];
  albums: Array<{
    id: string;
    title: string;
    year: number;
    coverUrl: string;
    language?: string;
    subtitle?: string;
  }>;
}

interface SaavnArtistSearchItem {
  id?: string;
  name?: string;
  image?: string;
}

interface SaavnArtistDetailAlbum {
  id?: string;
  title?: string;
  subtitle?: string;
  image?: string;
  language?: string;
  year?: string | number;
}

function upgradeSaavnArtwork(url: string | undefined | null): string {
  return String(url || '')
    .trim()
    .replace(/^http:\/\//i, 'https://')
    .replace(/-\d+x\d+\.(jpg|jpeg|png|webp)$/i, '-500x500.$1');
}

export async function fetchJioSaavnArtistPage(
  artistName: string,
  timeoutMs = 4500,
): Promise<JioSaavnArtistPageResult | null> {
  const clean = artistName.trim();
  if (!clean) return null;

  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
    Referer: 'https://www.jiosaavn.com/',
  };

  const ctrl1 = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t1 = setTimeout(() => ctrl1?.abort(), timeoutMs);
  let matchedArtist: SaavnArtistSearchItem | null = null;
  try {
    const searchUrl = `https://www.jiosaavn.com/api.php?__call=search.getArtistResults&q=${encodeURIComponent(clean)}&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=8`;
    const res = await fetch(searchUrl, { headers, signal: ctrl1?.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: SaavnArtistSearchItem[] };
    const candidates = Array.isArray(json?.results) ? json.results : [];
    const targetLower = clean.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    matchedArtist =
      candidates.find((c) => {
        const ck = String(c.name || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        return ck && ck === targetLower;
      }) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(t1);
  }

  if (!matchedArtist?.id) return null;

  const ctrl2 = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t2 = setTimeout(() => ctrl2?.abort(), timeoutMs);
  try {
    const detailUrl = `https://www.jiosaavn.com/api.php?__call=artist.getArtistPageDetails&artistId=${encodeURIComponent(matchedArtist.id)}&type=songs&page=0&n_song=30&n_album=20&category=&sort_order=&_format=json&_marker=0&api_version=4&ctx=web6dot0`;
    const res = await fetch(detailUrl, { headers, signal: ctrl2?.signal });
    if (!res.ok) return null;
    const detail = (await res.json()) as {
      name?: string;
      image?: string;
      topSongs?: SaavnRawSearchItem[];
      topAlbums?: SaavnArtistDetailAlbum[];
    };

    const songs: JioSaavnDirectApiResult[] = (Array.isArray(detail?.topSongs) ? detail.topSongs : []).map((item) => {
      const more = item.more_info || {};
      const primaryArtists = Array.isArray(more.artistMap?.primary_artists)
        ? more.artistMap!.primary_artists!.map((a) => ({ name: a.name || '' })).filter((a) => a.name)
        : [];
      const fallbackSubtitleArtist =
        primaryArtists.length === 0 && item.subtitle
          ? item.subtitle.split(' - ')[0]?.trim() || ''
          : '';
      const dl = decodeJioSaavnMediaUrls(more.encrypted_media_url);
      return {
        id: item.id,
        name: item.title,
        title: item.title,
        primaryArtists:
          primaryArtists.map((a) => a.name).join(', ') || fallbackSubtitleArtist || matchedArtist?.name,
        artists: primaryArtists.length > 0 ? { primary: primaryArtists } : undefined,
        duration: more.duration,
        language: item.language,
        label: more.label,
        album: more.album ? { name: more.album } : undefined,
        downloadUrl: dl,
      };
    });

    const albums = (Array.isArray(detail?.topAlbums) ? detail.topAlbums : [])
      .filter((a) => Boolean(a.id && a.title))
      .map((a) => ({
        id: String(a.id),
        title: String(a.title),
        year: Number(a.year) || new Date().getFullYear(),
        coverUrl: upgradeSaavnArtwork(a.image),
        language: a.language,
        subtitle: a.subtitle,
      }));

    return {
      artistId: String(matchedArtist.id),
      name: String(detail?.name || matchedArtist.name || clean),
      imageUrl: upgradeSaavnArtwork(detail?.image || matchedArtist.image),
      songs,
      albums,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(t2);
  }
}

