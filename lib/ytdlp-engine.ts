import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';

const execFileAsync = promisify(execFile);

export const YTDLP_CACHE_DIR = path.join(os.tmpdir(), 'kova-ytdlp-cache');
export const YTDLP_MIN_VALID_BYTES = 32_000;
export const YTDLP_MAX_CACHE_BYTES = 250 * 1024 * 1024; // 250 MB bounded server cache
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export interface MediaToolAvailability {
  ytdlpPath: string | null;
  aria2cPath: string | null;
  cookiesPath: string | null;
  downloader: 'yt-dlp+aria2c' | 'yt-dlp' | 'none';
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

/**
 * Pure helper to construct safe yt-dlp argv array with aria2c multi-connection acceleration
 * when aria2c is installed, or built-in concurrent fragments otherwise.
 */
export function buildYtDlpArgs(params: {
  target: string;
  outputTemplate: string;
  aria2cPath?: string | null;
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
    '2',
  ];

  if (params.isSearch) {
    args.push('--playlist-items', '1');
  }

  if (params.cookiesPath) {
    args.push('--cookies', params.cookiesPath);
  }

  if (params.aria2cPath) {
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
    downloader: ytdlpPath ? (aria2cPath ? 'yt-dlp+aria2c' : 'yt-dlp') : 'none',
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
    const e = err as { stderr?: string; stdout?: string; message?: string };
    const msg = `${e?.stderr || ''}\n${e?.stdout || ''}\n${e?.message || ''}`.trim();
    const botBlocked = /sign in to confirm you.?re not a bot|http error 429|automated queries/i.test(msg);
    return { ok: false, botBlocked, error: msg.slice(0, 260) };
  }
}

/**
 * Downloads and caches a full-length audio file using yt-dlp (accelerated with aria2c when present).
 * Tries verified YouTube videoId / search first, then non-DRM full-length SoundCloud search.
 */
export async function downloadAudioWithYtDlp(params: {
  videoId?: string | null;
  title?: string;
  artist?: string;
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
      const attempts: Array<{ target: string; isSearch?: boolean; source: 'youtube' | 'soundcloud' }> = [];
      if (videoId) {
        attempts.push({ target: `https://www.youtube.com/watch?v=${videoId}`, source: 'youtube' });
      }
      if (title) {
        attempts.push({
          target: `ytsearch3:${artist ? `${artist} ${title}` : title} official audio`,
          isSearch: true,
          source: 'youtube',
        });
        attempts.push({
          target: `scsearch5:${artist ? `${artist} ${title}` : title}`,
          isSearch: true,
          source: 'soundcloud',
        });
      }

      for (const att of attempts) {
        const res = await runSingleYtDlpAttempt({
          tools,
          target: att.target,
          cacheKey,
          quality: params.quality,
          isSearch: att.isSearch,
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
          : 'No full-length downloadable stream matched this track.',
      };
    } finally {
      inFlightDownloads.delete(cacheKey);
    }
  })();

  inFlightDownloads.set(cacheKey, task);
  return task;
}
