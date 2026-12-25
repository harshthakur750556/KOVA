export interface AndroidYtDlpBridge {
  isAvailable?: () => boolean;
  resolveAudioUrl?: (videoId: string, query: string, requestId: string) => void;
  cancelResolve?: (requestId: string) => boolean;
  downloadAudioToCache?: (videoId: string, query: string, trackId: string, requestId: string) => void;
  hasCachedAudio?: (trackId: string) => boolean;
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
  const cleanTitle = (params.title || '').trim();
  const cleanArtist = (params.artist || '').trim();
  if (!cleanTitle && !cleanArtist) return params.query.trim();
  const durationSec =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.max(0, Math.round(params.durationSec))
      : 0;
  return `kova_q::${JSON.stringify({
    q: params.query.trim(),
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
