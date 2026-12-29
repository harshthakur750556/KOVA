import { stripTrackTitleMetadataNoise } from './track-matcher';

export interface AndroidYtDlpBridge {
  isAvailable?: () => boolean;
  resolveAudioUrl?: (videoId: string, query: string, requestId: string) => void;
  cancelResolve?: (requestId: string) => boolean;
  downloadAudioToCache?: (videoId: string, query: string, trackId: string, requestId: string) => void;
  hasCachedAudio?: (trackId: string) => boolean;
  deleteCachedAudio?: (trackId: string) => boolean;
  beginOfflineWrite?: (trackId: string, ext: string) => string;
  appendOfflineChunk?: (token: string, base64Chunk: string) => boolean;
  commitOfflineWrite?: (token: string, expectedBytes: number) => boolean;
  downloadUrlToOfflineCache?: (url: string, trackId: string, durationSec: number, requestId: string) => void;
  getCachedAudioBase64?: (trackId: string) => string;
}

export function getAndroidYtDlpBridge(): AndroidYtDlpBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { KovaAndroidYtDlp?: AndroidYtDlpBridge }).KovaAndroidYtDlp;
  return bridge || null;
}

export function isAndroidYtDlpAvailable(): boolean {
  try {
    return Boolean(getAndroidYtDlpBridge()?.isAvailable?.());
  } catch {
    return false;
  }
}

export function hasAndroidNativeCachedAudio(trackId: string): boolean {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.hasCachedAudio || !trackId.trim()) return false;
  try {
    return Boolean(bridge.hasCachedAudio(trackId.trim()));
  } catch {
    return false;
  }
}

export function deleteAndroidNativeCachedAudio(trackId: string): boolean {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.deleteCachedAudio || !trackId.trim()) return false;
  try {
    return Boolean(bridge.deleteCachedAudio(trackId.trim()));
  } catch {
    return false;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return window.btoa(binary);
}

function extFromMimeOrType(mime?: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('webm')) return 'webm';
  if (m.includes('opus')) return 'opus';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('flac')) return 'flac';
  if (m.includes('wav')) return 'wav';
  return 'm4a';
}

export async function stageOfflineBlobToAndroidNative(trackId: string, blob: Blob): Promise<boolean> {
  const bridge = getAndroidYtDlpBridge();
  if (
    !trackId.trim() ||
    !blob ||
    blob.size < 262_144 ||
    !bridge?.beginOfflineWrite ||
    !bridge.appendOfflineChunk ||
    !bridge.commitOfflineWrite
  ) {
    return false;
  }
  try {
    if (bridge.hasCachedAudio?.(trackId.trim())) return true;
    const ext = extFromMimeOrType(blob.type);
    const token = bridge.beginOfflineWrite(trackId.trim(), ext);
    if (!token) return false;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const chunkSize = 192 * 1024;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      const ok = bridge.appendOfflineChunk(token, uint8ToBase64(slice));
      if (!ok) return false;
    }
    return Boolean(bridge.commitOfflineWrite(token, bytes.length));
  } catch {
    return false;
  }
}

export function downloadAndroidDirectUrlToCache(params: {
  url: string;
  trackId: string;
  durationSec?: number;
  timeoutMs?: number;
}): Promise<{ ok: boolean; mimeType?: string; bytes?: number; error?: string }> {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.downloadUrlToOfflineCache || !params.url.startsWith('https://') || !params.trackId.trim()) {
    return Promise.resolve({ ok: false, error: 'bridge_unavailable' });
  }
  const requestId = `natdl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timeoutMs = params.timeoutMs ?? 45_000;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { ok: boolean; mimeType?: string; bytes?: number; error?: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('kova-android-offline-download', handler as EventListener);
      resolve(res);
    };
    const handler = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ requestId?: string; ok?: boolean; mimeType?: string; bytes?: number; error?: string }>
      ).detail;
      if (!detail || detail.requestId !== requestId) return;
      finish({
        ok: Boolean(detail.ok),
        mimeType: detail.mimeType,
        bytes: detail.bytes,
        error: detail.error,
      });
    };
    const timer = window.setTimeout(() => finish({ ok: false, error: 'timeout' }), timeoutMs);
    window.addEventListener('kova-android-offline-download', handler as EventListener);
    try {
      bridge.downloadUrlToOfflineCache?.(
        params.url.trim(),
        params.trackId.trim(),
        Math.max(0, Math.round(params.durationSec || 0)),
        requestId,
      );
    } catch {
      finish({ ok: false, error: 'bridge_throw' });
    }
  });
}

export function cancelAndroidYtDlpResolve(requestId?: string): boolean {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.cancelResolve) return false;
  try {
    return Boolean(bridge.cancelResolve((requestId || '').trim()));
  } catch {
    return false;
  }
}

export function encodeAndroidYtDlpQuery(params: {
  query: string;
  title?: string;
  artist?: string;
  durationSec?: number;
}): string {
  const rawTitle = (params.title || '').trim();
  const cleanTitle = stripTrackTitleMetadataNoise(rawTitle);
  const cleanArtist = (params.artist || '').trim();
  const rawQuery = params.query.trim();
  const cleanedQuery =
    rawTitle && cleanTitle && rawTitle !== cleanTitle && rawQuery.includes(rawTitle)
      ? rawQuery.replace(rawTitle, cleanTitle).replace(/\s+/g, ' ').trim()
      : stripTrackTitleMetadataNoise(rawQuery);
  if (!cleanTitle && !cleanArtist) return cleanedQuery || rawQuery;
  const durationSec =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.max(0, Math.round(params.durationSec))
      : 0;
  return `kova_q::${JSON.stringify({
    q: cleanedQuery || rawQuery,
    title: cleanTitle,
    artist: cleanArtist,
    durationSec,
    t: cleanTitle,
    a: cleanArtist,
    d: durationSec,
  })}`;
}

function isValidHttpsStreamUrl(raw: string): boolean {
  if (!raw || !/^https:\/\/[^/?#\\\s]/i.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function resolveAndroidYtDlpAudioUrl(params: {
  videoId?: string | null;
  query: string;
  title?: string;
  artist?: string;
  durationSec?: number;
  timeoutMs?: number;
  requestId?: string;
  owner?: 'webview' | 'service';
}): Promise<string | null> {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.resolveAudioUrl) return Promise.resolve(null);

  const providedRequestId = (params.requestId || '').trim();
  const ownerPrefix = params.owner === 'service' ? 'svc' : 'wv';
  const requestId =
    providedRequestId || `ytres_${ownerPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timeoutMs = params.timeoutMs ?? 45_000;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (url: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('kova-android-ytdlp-result', handler as EventListener);
      resolve(url);
    };

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ requestId?: string; url?: string; ok?: boolean }>).detail;
      if (!detail || detail.requestId !== requestId) return;
      const clean = (detail.url || '').trim();
      finish(detail.ok && isValidHttpsStreamUrl(clean) ? clean : null);
    };

    const timer = window.setTimeout(() => {
      cancelAndroidYtDlpResolve(requestId);
      finish(null);
    }, timeoutMs);
    window.addEventListener('kova-android-ytdlp-result', handler as EventListener);
    try {
      bridge.resolveAudioUrl?.(
        (params.videoId || '').trim(),
        encodeAndroidYtDlpQuery(params),
        requestId,
      );
    } catch {
      finish(null);
    }
  });
}

export function downloadAndroidYtDlpAudioBlob(params: {
  videoId?: string | null;
  query: string;
  title?: string;
  artist?: string;
  durationSec?: number;
  trackId: string;
  timeoutMs?: number;
}): Promise<Blob | null> {
  const bridge = getAndroidYtDlpBridge();
  if (!bridge?.downloadAudioToCache || !bridge.getCachedAudioBase64) return Promise.resolve(null);

  const requestId = `ytdl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timeoutMs = params.timeoutMs ?? 60_000;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('kova-android-ytdlp-download', handler as EventListener);
      resolve(blob);
    };

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ requestId?: string; ok?: boolean; mimeType?: string }>).detail;
      if (!detail || detail.requestId !== requestId) return;
      if (!detail.ok) {
        finish(null);
        return;
      }
      try {
        const b64 = bridge.getCachedAudioBase64?.(params.trackId) || '';
        if (!b64) {
          finish(null);
          return;
        }
        const binary = window.atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const mime = (detail.mimeType || 'audio/mp4').trim();
        finish(new Blob([bytes], { type: mime }));
      } catch {
        finish(null);
      }
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener('kova-android-ytdlp-download', handler as EventListener);
    try {
      bridge.downloadAudioToCache?.(
        (params.videoId || '').trim(),
        encodeAndroidYtDlpQuery(params),
        params.trackId.trim(),
        requestId,
      );
    } catch {
      finish(null);
    }
  });
}
