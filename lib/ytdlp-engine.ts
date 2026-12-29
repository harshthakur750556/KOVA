import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { stripTrackTitleMetadataNoise } from './track-matcher';

const execFileAsync = promisify(execFile);

export const YTDLP_CACHE_DIR = path.join(os.tmpdir(), 'kova-ytdlp-cache');
export const YTDLP_MIN_VALID_BYTES = 32_000;
export const YTDLP_MAX_CACHE_BYTES = 250 * 1024 * 1024; // 250 MB bounded server cache
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

const DISQUALIFY_TERMS = [
  'nightcore',
  'sped up',
  'speed up',
  'slowed',
  'reverb',
  '8d audio',
  'karaoke',
  'instrumental',
  'tutorial',
  'reaction',
  'live cover',
  'cover',
  'remix',
  'bass boosted',
  'ringtone',
  'teaser',
  'trailer',
];

export interface MediaToolAvailability {
  ytdlpPath: string | null;
  aria2cPath: string | null;
  cookiesPath: string | null;
  downloader: 'yt-dlp+aria2c' | 'yt-dlp' | 'none';
}

export interface YtDlpSearchEntry {
  id?: string | null;
  url?: string | null;
  webpage_url?: string | null;
  title?: string | null;
  uploader?: string | null;
  channel?: string | null;
  artist?: string | null;
  creator?: string | null;
  duration?: number | null;
  is_live?: boolean | null;
}

export interface YtDlpDownloadResult {
  ok: boolean;
  filePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  downloader: 'yt-dlp+aria2c' | 'yt-dlp' | 'none';
  source?: 'youtube' | 'soundcloud' | 'cache';
  reason?: 'ytdlp_unavailable' | 'bot_blocked' | 'no_stream' | 'invalid_input' | 'timeout';
  error?: string;
}

export function sanitizeYouTubeVideoId(raw: string | null | undefined): string | null {
  const v = (raw || '').trim();
  return YOUTUBE_ID_RE.test(v) ? v : null;
}

export function sanitizeMediaQuery(raw: string | null | undefined, maxLen = 160): string {
  return (raw || '')
    .replace(/[\r\n\t\0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrackTitleNoise(raw: string): string {
  return normalizeSearchText(
    stripTrackTitleMetadataNoise(raw)
      .replace(/\((?:feat|ft|with|prod|official|audio|video|lyrics|visualizer|hd|4k|hq|mv)[^)]*\)/gi, ' ')
      .replace(/\b(?:feat|ft)\.?\s+[^-|•]+/gi, ' '),
  );
}

function extractSignificantWords(raw: string): string[] {
  const stop = new Set([
    'the',
    'and',
    'for',
    'from',
    'with',
    'feat',
    'official',
    'audio',
    'video',
    'song',
    'track',
    'music',
    'topic',
    'vevo',
    'records',
  ]);
  return normalizeSearchText(raw)
    .split(' ')
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function splitArtistCandidates(artistRaw: string): string[] {
  return artistRaw
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\band\b/i)
    .map((s) => normalizeSearchText(s))
    .filter((s) => s.length >= 2);
}

/**
 * Strictly scores and verifies search candidates so yt-dlp downloads the requested
 * playlist track + artist instead of random remixes, covers, or unrelated songs.
 */
export function selectVerifiedYtDlpCandidate(
  entries: YtDlpSearchEntry[],
  params: {
    title?: string;
    artist?: string;
    expectedDurationSec?: number;
  },
): YtDlpSearchEntry | null {
  const cleanTitle = stripTrackTitleNoise(params.title || '');
  const titleWords = extractSignificantWords(cleanTitle || params.title || '');
  const rawLowerTitle = normalizeSearchText(params.title || '');
  const cleanArtistRaw = (params.artist || '').trim();
  const artistSegments = splitArtistCandidates(cleanArtistRaw);
  const primaryArtist = artistSegments[0] || normalizeSearchText(cleanArtistRaw);
  const primaryArtistWords = extractSignificantWords(primaryArtist);
  const expectedDur =
    typeof params.expectedDurationSec === 'number' &&
    Number.isFinite(params.expectedDurationSec) &&
    params.expectedDurationSec >= 45
      ? params.expectedDurationSec
      : 0;

  let best: { entry: YtDlpSearchEntry; score: number } | null = null;

  for (const entry of entries) {
    if (!entry || entry.is_live) continue;
    const rawCandidateTitle = (entry.title || '').trim();
    if (!rawCandidateTitle) continue;

    const targetUrl = (entry.webpage_url || entry.url || '').trim();
    const validId = sanitizeYouTubeVideoId(entry.id);
    if (!validId && !/^https?:\/\//i.test(targetUrl)) continue;

    const dur = typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : 0;
    if (dur > 0 && dur < 45) continue;
    if (dur > 780 && expectedDur < 600) continue;
    if (expectedDur >= 45 && dur > 0 && Math.abs(dur - expectedDur) > 105) continue;

    const candTitleNorm = normalizeSearchText(rawCandidateTitle);
    const candTitleStripped = stripTrackTitleNoise(rawCandidateTitle);
    const candChannel = normalizeSearchText(
      [entry.artist, entry.creator, entry.uploader, entry.channel].filter(Boolean).join(' '),
    );
    const combinedNorm = `${candTitleNorm} ${candChannel}`.trim();

    let disqualified = false;
    for (const term of DISQUALIFY_TERMS) {
      if (candTitleNorm.includes(term) && !rawLowerTitle.includes(term)) {
        disqualified = true;
        break;
      }
    }
    if (disqualified) continue;

    let titleMatchRatio = 0;
    if (titleWords.length > 0) {
      const matchedWords = titleWords.filter((w) => candTitleStripped.includes(w) || candTitleNorm.includes(w));
      titleMatchRatio = matchedWords.length / titleWords.length;
      if (titleMatchRatio < 0.6) continue;
    } else if (cleanTitle) {
      if (!candTitleStripped.includes(cleanTitle)) continue;
      titleMatchRatio = 1;
    }

    let artistScore = 0;
    if (primaryArtist) {
      const segmentMatch = artistSegments.some(
        (seg) => combinedNorm.includes(seg) || candChannel.replace(/\s+/g, '').includes(seg.replace(/\s+/g, '')),
      );
      const matchedArtistWords = primaryArtistWords.filter((w) => combinedNorm.includes(w));
      const wordRatio = primaryArtistWords.length > 0 ? matchedArtistWords.length / primaryArtistWords.length : 0;

      if (!segmentMatch && wordRatio < 0.75) {
        continue;
      }
      if (candChannel.includes(primaryArtist)) artistScore += 40;
      else if (candTitleNorm.includes(primaryArtist)) artistScore += 32;
      else artistScore += Math.round(wordRatio * 28);
    }

    let score = Math.round(titleMatchRatio * 45) + artistScore;
    if (candTitleNorm.includes('official audio') || candTitleNorm.includes('provided to youtube by')) score += 12;
    if (candChannel.endsWith('topic') || candChannel.includes('vevo')) score += 10;
    if (expectedDur >= 45 && dur > 0) {
      const diff = Math.abs(dur - expectedDur);
      if (diff <= 6) score += 14;
      else if (diff <= 20) score += 8;
      else if (diff > 60) score -= 10;
    }

    if (!best || score > best.score) {
      best = { entry, score };
    }
  }

  return best ? best.entry : null;
}

/**
 * Pure helper to construct safe yt-dlp argv array.
 * Defaults to yt-dlp's built-in HTTP downloader (avoiding aria2c exit code 22 on CDN range probes)
 * unless callers explicitly set `useAria2c: true`.
 */
export function buildYtDlpArgs(params: {
  target: string;
  outputTemplate: string;
  aria2cPath?: string | null;
  useAria2c?: boolean;
  cookiesPath?: string | null;
  quality?: string;
  isSearch?: boolean;
}): string[] {
  const q = (params.quality || 'original').toLowerCase();
  const formatExpr =
    q === 'data_saver'
      ? 'bestaudio[ext=m4a][abr<=128]/bestaudio[abr<=128]/bestaudio[ext=m4a]/bestaudio'
      : 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio';

  const args: string[] = [
    '--no-warnings',
    '--no-playlist',
    '--no-progress',
    '--match-filter',
    'duration >= 65 & !is_live',
    '-f',
    formatExpr,
    '-o',
    params.outputTemplate,
    '--max-filesize',
    '45M',
    '--socket-timeout',
    '12',
    '--retries',
    '5',
    '--fragment-retries',
    '5',
  ];

  if (params.isSearch) {
    args.push('--playlist-items', '1');
  }

  if (params.cookiesPath) {
    args.push('--cookies', params.cookiesPath);
  }

  if (params.useAria2c && params.aria2cPath) {
    args.push(
      '--downloader',
      params.aria2cPath,
      '--downloader-args',
      'aria2c:-x 8 -s 8 -k 1M --file-allocation=none --console-log-level=error --summary-interval=0',
    );
  } else {
    args.push('--concurrent-fragments', '4');
  }

  args.push('--', params.target);
  return args;
}

export function inferAudioMimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.m4a' || ext === '.mp4' || ext === '.aac') return 'audio/mp4';
  if (ext === '.webm' || ext === '.opus') return 'audio/webm';
  if (ext === '.ogg' || ext === '.oga') return 'audio/ogg';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.flac') return 'audio/flac';
  if (ext === '.wav') return 'audio/wav';
  return 'audio/mp4';
}

function isExecutableFile(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform === 'win32') return true;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findInPath(binaryName: string): Promise<string | null> {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  try {
    const { stdout } = await execFileAsync(cmd, [binaryName], { timeout: 2000 });
    const first = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean);
    return first && isExecutableFile(first) ? first : null;
  } catch {
    return null;
  }
}

let cachedTools: { value: MediaToolAvailability; expiresAt: number } | null = null;

export async function detectMediaTools(forceRefresh = false): Promise<MediaToolAvailability> {
  if (!forceRefresh && cachedTools && cachedTools.expiresAt > Date.now()) {
    return cachedTools.value;
  }

  const exeSuffix = process.platform === 'win32' ? '.exe' : '';
  const ytdlpCandidates = [
    process.env.YTDLP_PATH,
    path.join(process.cwd(), 'bin', `yt-dlp${exeSuffix}`),
    path.join(os.tmpdir(), `yt-dlp${exeSuffix}`),
  ].filter((p): p is string => Boolean(p && p.trim()));

  let ytdlpPath: string | null = null;
  for (const cand of ytdlpCandidates) {
    if (isExecutableFile(cand)) {
      ytdlpPath = cand;
      break;
    }
  }
  if (!ytdlpPath) {
    ytdlpPath = await findInPath(`yt-dlp${exeSuffix}`);
  }

  const aria2cCandidates = [
    process.env.ARIA2C_PATH,
    path.join(process.cwd(), 'bin', `aria2c${exeSuffix}`),
  ].filter((p): p is string => Boolean(p && p.trim()));

  let aria2cPath: string | null = null;
  for (const cand of aria2cCandidates) {
    if (isExecutableFile(cand)) {
      aria2cPath = cand;
      break;
    }
  }
  if (!aria2cPath) {
    aria2cPath = await findInPath(`aria2c${exeSuffix}`);
  }

  const envCookies = (process.env.YTDLP_COOKIES_PATH || '').trim();
  const cookiesPath = envCookies && fs.existsSync(envCookies) ? envCookies : null;

  const value: MediaToolAvailability = {
    ytdlpPath,
    aria2cPath,
    cookiesPath,
    downloader: ytdlpPath ? 'yt-dlp' : 'none',
  };
  cachedTools = { value, expiresAt: Date.now() + 60_000 };
  return value;
}

function buildCacheKey(params: {
  videoId?: string | null;
  title?: string;
  artist?: string;
  quality?: string;
}): string {
  const seed = [
    'v2',
    params.videoId || '',
    (params.title || '').toLowerCase().trim(),
    (params.artist || '').toLowerCase().trim(),
    (params.quality || 'original').toLowerCase().trim(),
  ].join('::');
  return createHash('sha256').update(seed).digest('hex').slice(0, 24);
}

function findCachedAudioFile(cacheKey: string): string | null {
  try {
    if (!fs.existsSync(YTDLP_CACHE_DIR)) return null;
    const files = fs.readdirSync(YTDLP_CACHE_DIR);
    for (const f of files) {
      if (!f.startsWith(`${cacheKey}.`)) continue;
      if (f.endsWith('.part') || f.endsWith('.aria2') || f.endsWith('.ytdl')) continue;
      const full = path.join(YTDLP_CACHE_DIR, f);
      const st = fs.statSync(full);
      if (st.isFile() && st.size >= YTDLP_MIN_VALID_BYTES) {
        return full;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

function pruneCacheDir(): void {
  try {
    if (!fs.existsSync(YTDLP_CACHE_DIR)) return;
    const entries = fs
      .readdirSync(YTDLP_CACHE_DIR)
      .map((name) => {
        const full = path.join(YTDLP_CACHE_DIR, name);
        try {
          const st = fs.statSync(full);
          if (!st.isFile()) return null;
          return { full, size: st.size, mtimeMs: st.mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((x): x is { full: string; size: number; mtimeMs: number } => Boolean(x));

    let total = entries.reduce((sum, e) => sum + e.size, 0);
    if (total <= YTDLP_MAX_CACHE_BYTES) return;
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const item of entries) {
      if (total <= YTDLP_MAX_CACHE_BYTES * 0.75) break;
      try {
        fs.unlinkSync(item.full);
        total -= item.size;
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

const inFlightDownloads = new Map<string, Promise<YtDlpDownloadResult>>();

async function runSingleYtDlpAttempt(params: {
  tools: MediaToolAvailability;
  target: string;
  cacheKey: string;
  quality?: string;
  isSearch?: boolean;
}): Promise<{ ok: boolean; filePath?: string; botBlocked?: boolean; error?: string }> {
  const outputTemplate = path.join(YTDLP_CACHE_DIR, `${params.cacheKey}.%(ext)s`);
  const args = buildYtDlpArgs({
    target: params.target,
    outputTemplate,
    aria2cPath: params.tools.aria2cPath,
    useAria2c: false,
    cookiesPath: params.tools.cookiesPath,
    quality: params.quality,
    isSearch: params.isSearch,
  });

  try {
    await execFileAsync(params.tools.ytdlpPath!, args, {
      timeout: 55_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const filePath = findCachedAudioFile(params.cacheKey);
    if (filePath) {
      return { ok: true, filePath };
    }
    return { ok: false, error: 'No full-length downloadable audio file produced.' };
  } catch (err) {
    const e = err as { code?: number | string; stderr?: string; stdout?: string; message?: string };
    const exitCode = e?.code !== undefined ? `exit=${e.code} ` : '';
    const msg = `${exitCode}${e?.stderr || ''}\n${e?.stdout || ''}\n${e?.message || ''}`.trim();
    const botBlocked = /sign in to confirm you.?re not a bot|http error 429|automated queries/i.test(msg);
    return { ok: false, botBlocked, error: msg.slice(0, 1800) };
  }
}

async function resolveVerifiedSearchTarget(params: {
  tools: MediaToolAvailability;
  searchExpr: string;
  title: string;
  artist: string;
  expectedDurationSec?: number;
}): Promise<{ targetUrl: string | null; botBlocked?: boolean }> {
  const args = [
    '--flat-playlist',
    '--dump-single-json',
    '--no-warnings',
    '--ignore-errors',
    '--no-check-certificates',
    ...(params.tools.cookiesPath ? ['--cookies', params.tools.cookiesPath] : []),
    params.searchExpr,
  ];
  try {
    const { stdout } = await execFileAsync(params.tools.ytdlpPath!, args, {
      timeout: 22_000,
      maxBuffer: 6 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout || '{}') as { entries?: YtDlpSearchEntry[] };
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
    const chosen = selectVerifiedYtDlpCandidate(entries, {
      title: params.title,
      artist: params.artist,
      expectedDurationSec: params.expectedDurationSec,
    });
    if (!chosen) return { targetUrl: null };
    const vid = sanitizeYouTubeVideoId(chosen.id);
    if (vid && !/^https?:\/\//i.test(chosen.webpage_url || '')) {
      return { targetUrl: `https://www.youtube.com/watch?v=${vid}` };
    }
    const rawUrl = (chosen.webpage_url || chosen.url || '').trim();
    return { targetUrl: /^https?:\/\//i.test(rawUrl) ? rawUrl : null };
  } catch (err) {
    const e = err as { stderr?: string; stdout?: string; message?: string };
    const msg = `${e?.stderr || ''}\n${e?.stdout || ''}\n${e?.message || ''}`.trim();
    const botBlocked = /sign in to confirm you.?re not a bot|http error 429|automated queries/i.test(msg);
    return { targetUrl: null, botBlocked };
  }
}

/**
 * Downloads and caches a full-length audio file using yt-dlp (accelerated with aria2c when present).
 * Always enforces restrictive artist + title + duration verification before downloading so random tracks
 * or unrelated remixes from search are never returned for a playlist item.
 */
export async function downloadAudioWithYtDlp(params: {
  videoId?: string | null;
  title?: string;
  artist?: string;
  expectedDurationSec?: number;
  quality?: string;
}): Promise<YtDlpDownloadResult> {
  const videoId = sanitizeYouTubeVideoId(params.videoId);
  const title = sanitizeMediaQuery(params.title);
  const artist = sanitizeMediaQuery(params.artist?.split(',')[0] || '');
  if (!videoId && !title) {
    return { ok: false, downloader: 'none', reason: 'invalid_input' };
  }

  const tools = await detectMediaTools();
  if (!tools.ytdlpPath) {
    return { ok: false, downloader: 'none', reason: 'ytdlp_unavailable' };
  }

  fs.mkdirSync(YTDLP_CACHE_DIR, { recursive: true });
  const cacheKey = buildCacheKey({ videoId, title, artist, quality: params.quality });

  const existing = findCachedAudioFile(cacheKey);
  if (existing) {
    try {
      const st = fs.statSync(existing);
      return {
        ok: true,
        filePath: existing,
        mimeType: inferAudioMimeFromPath(existing),
        sizeBytes: st.size,
        downloader: tools.downloader,
        source: 'cache',
      };
    } catch {
      /* continue to download */
    }
  }

  const active = inFlightDownloads.get(cacheKey);
  if (active) return active;

  const task = (async (): Promise<YtDlpDownloadResult> => {
    let sawBotBlock = false;
    try {
      const attempts: Array<{ target: string; source: 'youtube' | 'soundcloud' }> = [];
      if (videoId) {
        attempts.push({ target: `https://www.youtube.com/watch?v=${videoId}`, source: 'youtube' });
      }
      if (title) {
        const cleanQueryArtist = sanitizeMediaQuery(params.artist || artist);
        const searchTerms = cleanQueryArtist ? `${cleanQueryArtist} - ${title}` : title;
        const [ytSearch, scSearch] = await Promise.all([
          resolveVerifiedSearchTarget({
            tools,
            searchExpr: `ytsearch6:${searchTerms} official audio`,
            title,
            artist: cleanQueryArtist,
            expectedDurationSec: params.expectedDurationSec,
          }),
          resolveVerifiedSearchTarget({
            tools,
            searchExpr: `scsearch6:${searchTerms}`,
            title,
            artist: cleanQueryArtist,
            expectedDurationSec: params.expectedDurationSec,
          }),
        ]);
        if (ytSearch.botBlocked) sawBotBlock = true;
        if (scSearch.botBlocked) sawBotBlock = true;
        if (ytSearch.targetUrl) attempts.push({ target: ytSearch.targetUrl, source: 'youtube' });
        if (scSearch.targetUrl) attempts.push({ target: scSearch.targetUrl, source: 'soundcloud' });
      }

      for (const att of attempts) {
        const res = await runSingleYtDlpAttempt({
          tools,
          target: att.target,
          cacheKey,
          quality: params.quality,
          isSearch: false,
        });
        if (res.ok && res.filePath) {
          const st = fs.statSync(res.filePath);
          pruneCacheDir();
          return {
            ok: true,
            filePath: res.filePath,
            mimeType: inferAudioMimeFromPath(res.filePath),
            sizeBytes: st.size,
            downloader: tools.downloader,
            source: att.source,
          };
        }
        if (res.botBlocked) sawBotBlock = true;
      }

      return {
        ok: false,
        downloader: tools.downloader,
        reason: sawBotBlock ? 'bot_blocked' : 'no_stream',
        error: sawBotBlock
          ? 'YouTube requested sign-in verification on this server IP (set YTDLP_COOKIES_PATH or run on desktop/local).'
          : 'No verified artist+title stream matched this track.',
      };
    } finally {
      inFlightDownloads.delete(cacheKey);
    }
  })();

  inFlightDownloads.set(cacheKey, task);
  return task;
}
