import type { AudioSourcesState, QualityMode, Track } from './types';
import { resolveApiUrl } from './api-url';
import { serializeSourcesQueryParams } from './sources-config';
import { downloadAndroidYtDlpAudioBlob, isAndroidYtDlpAvailable } from './android-ytdlp-bridge';
import {
  isCompleteHttpAudioResponse,
  minValidOfflineAudioBytes,
  normalizeAudioBlobMime,
} from './offline-vault';

interface AndroidDownloadBridge {
  downloadToDevice?: (rawUrl: string, fileName: string, mimeType: string) => boolean;
}

function sanitizeFileName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
}

function inferExtension(url: string, mimeType: string): string {
  const m = (mimeType || '').toLowerCase();
  const u = (url || '').toLowerCase();
  if (m.includes('mpeg') || m.includes('mp3') || /\.mp3(\?|$)/i.test(u)) return 'mp3';
  if (m.includes('webm') || m.includes('opus') || /\.webm(\?|$)|\.opus(\?|$)/i.test(u)) return 'webm';
  if (m.includes('ogg') || /\.ogg(\?|$)/i.test(u)) return 'ogg';
  if (m.includes('wav') || /\.wav(\?|$)/i.test(u)) return 'wav';
  if (m.includes('flac') || /\.flac(\?|$)/i.test(u)) return 'flac';
  return 'm4a';
}

function triggerBlobBrowserDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 10_000);
}

/**
 * Downloads the currently playing song as a real local audio file to the user's device
 * (Android Downloads/KOVA via DownloadManager, or browser/Electron save download).
 * Distinct from KOVA's internal IndexedDB offline cache!
 */
export async function downloadTrackFileLocally(params: {
  track: Track;
  activeStreamUrl?: string | null;
  sourcesState: AudioSourcesState;
  quality: QualityMode;
}): Promise<{ ok: boolean; via: 'android' | 'browser' | 'none'; fileName?: string; reason?: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, via: 'none', reason: 'Unavailable outside browser.' };
  }
  const { track, activeStreamUrl, sourcesState, quality } = params;
  const baseName = sanitizeFileName(`${track.artist || 'Unknown'} - ${track.title || 'Track'}`) || 'kova-track';

  // Build prioritized direct HTTPS URL list starting with active playback source if available
  const directUrls: string[] = [];
  let resolvedVideoId: string | null = track.youtubeVideoId || null;

  const pushUniqueHttps = (u?: string | null) => {
    const clean = (u || '').trim();
    if (!clean) return;
    // Unwrap audio-proxy URL if passed as activeStreamUrl so Android DownloadManager & fallback get the raw HTTPS CDN URL
    if (clean.includes('/api/audio-proxy?')) {
      try {
        const parsed = new URL(clean, window.location.origin);
        const inner = parsed.searchParams.get('url');
        if (inner && /^https:\/\//i.test(inner) && !directUrls.includes(inner)) {
          directUrls.push(inner);
          return;
        }
      } catch {
        /* ignore */
      }
    }
    if (/^https:\/\//i.test(clean) && !directUrls.includes(clean)) {
      directUrls.push(clean);
    }
  };

  pushUniqueHttps(activeStreamUrl);
  pushUniqueHttps(track.directFullAudioUrl);

  // Local uploaded file: download directly from its object URL
  if (track.source === 'local' && track.localObjectUrl) {
    try {
      const res = await fetch(track.localObjectUrl);
      if (res.ok) {
        const blob = await res.blob();
        const ext = inferExtension(track.title, blob.type || 'audio/mp4');
        const fileName = `${baseName}.${ext}`;
        triggerBlobBrowserDownload(blob, fileName);
        return { ok: true, via: 'browser', fileName };
      }
    } catch {
      /* fall through */
    }
  }

  // If we don't have a direct HTTPS stream URL yet, ask /api/full-audio (broad=1)
  if (directUrls.length === 0 && track.source !== 'local') {
    const query = new URLSearchParams(serializeSourcesQueryParams(sourcesState));
    query.set('title', track.title);
    query.set('artist', track.artist);
    query.set('duration', String(track.durationSec || 0));
    query.set('quality', quality);
    query.set('broad', '1');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16_000);
    try {
      const res = await fetch(resolveApiUrl(`/api/full-audio?${query.toString()}`), {
        signal: controller.signal,
      }).catch(() => null);
      if (res?.ok) {
        const json = (await res.json().catch(() => null)) as {
          directAudioUrl?: string | null;
          directAudioCandidates?: Array<{ url?: string }>;
          primaryVideoId?: string | null;
          videoIds?: string[];
        } | null;
        if (json?.primaryVideoId) resolvedVideoId = json.primaryVideoId;
        else if (Array.isArray(json?.videoIds) && json.videoIds[0]) resolvedVideoId = json.videoIds[0];
        pushUniqueHttps(json?.directAudioUrl);
        if (Array.isArray(json?.directAudioCandidates)) {
          for (const c of json.directAudioCandidates) pushUniqueHttps(c?.url);
        }
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  // On Android native APK, hand the HTTPS URL directly to Android DownloadManager -> Downloads/KOVA/
  const androidBridge = (window as unknown as { KovaAndroidBackground?: AndroidDownloadBridge })
    .KovaAndroidBackground;
  if (androidBridge?.downloadToDevice && directUrls.length > 0) {
    const url = directUrls[0];
    const mimeType = url.toLowerCase().includes('.mp3')
      ? 'audio/mpeg'
      : url.toLowerCase().includes('.webm') || url.toLowerCase().includes('.opus')
        ? 'audio/webm'
        : url.toLowerCase().includes('.ogg')
          ? 'audio/ogg'
          : 'audio/mp4';
    const fileName = `${baseName}.${inferExtension(url, mimeType)}`;
    const started = androidBridge.downloadToDevice(url, fileName, mimeType);
    if (started) {
      return { ok: true, via: 'android', fileName };
    }
  }

  // Try fetching the audio blob via proxy first, then direct HTTPS (works cleanly on Web & Electron)
  const fetchCandidates: string[] = [];
  for (const url of directUrls) {
    fetchCandidates.push(resolveApiUrl(`/api/audio-proxy?url=${encodeURIComponent(url)}`));
    fetchCandidates.push(url);
  }

  for (const targetUrl of fetchCandidates) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 55_000);
    try {
      const res = await fetch(targetUrl, {
        credentials: 'omit',
        signal: controller.signal,
      }).catch(() => null);
      if (!res || res.status !== 200) continue;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        contentType.includes('application/json') ||
        contentType.includes('text/html') ||
        contentType.includes('text/plain') ||
        contentType.includes('application/xml')
      ) {
        continue;
      }
      const rawBlob = await res.blob().catch(() => null);
      if (
        !rawBlob ||
        !isCompleteHttpAudioResponse({
          status: res.status,
          contentType,
          contentLengthHeader: res.headers.get('content-length'),
          actualBytes: rawBlob.size,
          durationSec: track.durationSec,
        })
      ) {
        continue;
      }
      const blob = await normalizeAudioBlobMime(rawBlob, contentType || targetUrl);
      const mime = blob.type || 'audio/mp4';
      const fileName = `${baseName}.${inferExtension(targetUrl, mime)}`;
      triggerBlobBrowserDownload(blob, fileName);
      return { ok: true, via: 'browser', fileName };
    } finally {
      window.clearTimeout(timer);
    }
  }

  // On-device Android yt-dlp fallback if no direct CDN stream existed
  if (track.source !== 'local' && isAndroidYtDlpAvailable()) {
    const rawAndroidBlob = await downloadAndroidYtDlpAudioBlob({
      videoId: resolvedVideoId,
      query: `${track.artist} ${track.title}`.trim(),
      title: track.title,
      artist: track.artist,
      durationSec: track.durationSec,
      trackId: track.id,
    });
    if (rawAndroidBlob && rawAndroidBlob.size >= minValidOfflineAudioBytes(track.durationSec)) {
      const blob = await normalizeAudioBlobMime(rawAndroidBlob, rawAndroidBlob.type || 'audio/mp4');
      const fileName = `${baseName}.${inferExtension('', blob.type)}`;
      triggerBlobBrowserDownload(blob, fileName);
      return { ok: true, via: 'browser', fileName };
    }
  }

  // Server yt-dlp fallback for YouTube-only songs
  if (track.source !== 'local') {
    const ytParams = new URLSearchParams();
    if (resolvedVideoId) ytParams.set('videoId', resolvedVideoId);
    ytParams.set('title', track.title);
    ytParams.set('artist', track.artist);
    if (Number.isFinite(track.durationSec) && track.durationSec > 0) {
      ytParams.set('duration', String(Math.round(track.durationSec)));
    }
    ytParams.set('quality', quality);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 55_000);
    try {
      const ytRes = await fetch(resolveApiUrl(`/api/ytdlp-audio?${ytParams.toString()}`), {
        credentials: 'omit',
        signal: controller.signal,
      }).catch(() => null);
      if (ytRes && ytRes.status === 200) {
        const contentType = (ytRes.headers.get('content-type') || '').toLowerCase();
        if (
          !contentType.includes('application/json') &&
          !contentType.includes('text/html') &&
          !contentType.includes('application/xml')
        ) {
          const rawBlob = await ytRes.blob().catch(() => null);
          if (
            rawBlob &&
            isCompleteHttpAudioResponse({
              status: ytRes.status,
              contentType,
              contentLengthHeader: ytRes.headers.get('content-length'),
              actualBytes: rawBlob.size,
              durationSec: track.durationSec,
            })
          ) {
            const blob = await normalizeAudioBlobMime(rawBlob, contentType || 'audio/mp4');
            const mime = blob.type || 'audio/mp4';
            const fileName = `${baseName}.${inferExtension('', mime)}`;
            triggerBlobBrowserDownload(blob, fileName);
            return { ok: true, via: 'browser', fileName };
          }
        }
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  return { ok: false, via: 'none', reason: 'No downloadable audio file found for this track.' };
}
