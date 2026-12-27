import { deleteAndroidNativeCachedAudio } from './android-ytdlp-bridge';

const DB_NAME = 'kova-offline-vault';
const DB_VERSION = 2;
const AUDIO_STORE = 'audio_blobs';
const META_STORE = 'audio_meta';

export const MIN_VALID_OFFLINE_AUDIO_BYTES = 262_144; // 256 KB floor for unknown-duration audio
export const MAX_OFFLINE_AUTO_CACHE_BYTES = 350 * 1024 * 1024; // 350 MB

export function minValidOfflineAudioBytes(durationSec?: number | null): number {
  const dur = typeof durationSec === 'number' && Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;
  if (dur >= 60) {
    // Even ultra-low-bitrate ~36 kbps full tracks exceed 4.5 KB/s (~810 KB for a 3-min song).
    // Reject truncated partial downloads (e.g. 75 KB – 720 KB clips) before persisting or playing.
    return Math.max(384_000, Math.round(dur * 4_500));
  }
  return MIN_VALID_OFFLINE_AUDIO_BYTES;
}

export function isCompleteHttpAudioResponse(params: {
  status: number;
  contentType: string;
  contentLengthHeader?: string | null;
  actualBytes: number;
  durationSec?: number | null;
}): boolean {
  const { status, contentType, contentLengthHeader, actualBytes, durationSec } = params;
  // Reject 206 Partial Content or non-200 responses so truncated slices are never saved as full tracks.
  if (status !== 200) return false;
  const ct = (contentType || '').toLowerCase();
  if (
    ct.includes('application/json') ||
    ct.includes('text/html') ||
    ct.includes('text/plain') ||
    ct.includes('application/xml')
  ) {
    return false;
  }
  if (!Number.isFinite(actualBytes) || actualBytes < minValidOfflineAudioBytes(durationSec)) {
    return false;
  }
  const rawLen = (contentLengthHeader || '').trim();
  if (rawLen && /^\d+$/.test(rawLen)) {
    const expectedBytes = Number(rawLen);
    if (Number.isFinite(expectedBytes) && expectedBytes > 0 && actualBytes < Math.floor(expectedBytes * 0.98)) {
      return false;
    }
  }
  return true;
}

export interface StoredAudioMeta {
  title?: string;
  artist?: string;
  playlistId?: string;
  pinned?: boolean;
  lastPlayedAt?: string;
}

export interface StoredAudioRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  cachedAt: string;
  lastPlayedAt?: string;
  title?: string;
  artist?: string;
  playlistIds?: string[];
  pinned?: boolean;
}

type StoredAudioMetaRow = Omit<StoredAudioRecord, 'blob'>;

function toMetaRow(rec: StoredAudioRecord): StoredAudioMetaRow {
  return {
    trackId: rec.trackId,
    mimeType: rec.mimeType || rec.blob?.type || 'audio/mp4',
    sizeBytes:
      typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes)
        ? rec.sizeBytes
        : rec.blob?.size || 0,
    cachedAt: rec.cachedAt || new Date().toISOString(),
    lastPlayedAt: rec.lastPlayedAt,
    title: rec.title,
    artist: rec.artist,
    playlistIds: Array.isArray(rec.playlistIds) ? rec.playlistIds : [],
    pinned: Boolean(rec.pinned),
  };
}

export function pickEvictionCandidates(
  records: Array<Pick<StoredAudioRecord, 'trackId' | 'sizeBytes' | 'cachedAt' | 'lastPlayedAt' | 'pinned'>>,
  incomingBytes: number,
  maxBytes = MAX_OFFLINE_AUTO_CACHE_BYTES,
): string[] {
  const totalExisting = records.reduce((acc, r) => acc + Math.max(0, r.sizeBytes || 0), 0);
  if (totalExisting + incomingBytes <= maxBytes) return [];

  let overage = totalExisting + incomingBytes - maxBytes;
  const evictable = records
    .filter((r) => !r.pinned)
    .sort((a, b) => {
      const ta = Date.parse(a.lastPlayedAt || a.cachedAt || '') || 0;
      const tb = Date.parse(b.lastPlayedAt || b.cachedAt || '') || 0;
      return ta - tb;
    });

  const victims: string[] = [];
  for (const rec of evictable) {
    if (overage <= 0) break;
    victims.push(rec.trackId);
    overage -= Math.max(0, rec.sizeBytes || 0);
  }
  return victims;
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUDIO_STORE)) {
          db.createObjectStore(AUDIO_STORE, { keyPath: 'trackId' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'trackId' });
        }
        // Migrate existing v1 audio_blobs metadata into lightweight audio_meta store via cursor
        const tx = req.transaction;
        if (tx && db.objectStoreNames.contains(AUDIO_STORE) && db.objectStoreNames.contains(META_STORE)) {
          try {
            const audioStore = tx.objectStore(AUDIO_STORE);
            const metaStore = tx.objectStore(META_STORE);
            const cursorReq = audioStore.openCursor();
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (!cursor) return;
              try {
                const row = cursor.value as StoredAudioRecord;
                if (row?.trackId) metaStore.put(toMetaRow(row));
              } catch {
                /* ignore malformed row */
              }
              cursor.continue();
            };
          } catch {
            /* ignore migration error */
          }
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          cachedDbPromise = null;
        };
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            /* ignore */
          }
          cachedDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

function readAllMetaRows(db: IDBDatabase): Promise<StoredAudioMetaRow[] | null> {
  return new Promise((resolve) => {
    try {
      const storeNames = db.objectStoreNames;
      if (storeNames.contains(META_STORE)) {
        const req = db.transaction(META_STORE, 'readonly').objectStore(META_STORE).getAll();
        req.onsuccess = () => {
          const rows = (req.result as StoredAudioMetaRow[] | undefined) || [];
          if (rows.length > 0) {
            resolve(rows);
            return;
          }
          // Fallback: if meta store is empty but audio_blobs has rows, sync them via cursor
          const countReq = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).count();
          countReq.onsuccess = () => {
            if (!countReq.result) {
              resolve([]);
              return;
            }
            const backfilled: StoredAudioMetaRow[] = [];
            try {
              const tx = db.transaction([AUDIO_STORE, META_STORE], 'readwrite');
              const audioStore = tx.objectStore(AUDIO_STORE);
              const metaStore = tx.objectStore(META_STORE);
              const curReq = audioStore.openCursor();
              curReq.onsuccess = () => {
                const cursor = curReq.result;
                if (!cursor) return;
                try {
                  const meta = toMetaRow(cursor.value as StoredAudioRecord);
                  if (meta.trackId) {
                    metaStore.put(meta);
                    backfilled.push(meta);
                  }
                } catch {
                  /* ignore */
                }
                cursor.continue();
              };
              tx.oncomplete = () => resolve(backfilled);
              tx.onerror = () => resolve(backfilled.length > 0 ? backfilled : null);
              tx.onabort = () => resolve(backfilled.length > 0 ? backfilled : null);
            } catch {
              resolve(null);
            }
          };
          countReq.onerror = () => resolve([]);
        };
        req.onerror = () => resolve(null);
        return;
      }
      resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function detectAudioMimeFromHeader(bytes: Uint8Array, fallbackMime?: string): string | null {
  if (!bytes || bytes.length < 4) {
    const clean = (fallbackMime || '').trim().toLowerCase().split(';')[0];
    return clean.startsWith('audio/') ? clean : null;
  }
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return 'audio/mpeg';
  }
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) {
    return 'audio/aac';
  }
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return 'audio/mpeg';
  }
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return 'audio/mp4';
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'audio/webm';
  }
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return 'audio/ogg';
  }
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    return 'audio/flac';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return 'audio/wav';
  }

  const cleanFallback = (fallbackMime || '').trim().toLowerCase().split(';')[0];
  return cleanFallback.startsWith('audio/') ? cleanFallback : null;
}

export async function normalizeAudioBlobMime(blob: Blob, hintUrl?: string): Promise<Blob> {
  try {
    const headBuf = await blob.slice(0, 16).arrayBuffer();
    const detected = detectAudioMimeFromHeader(new Uint8Array(headBuf), blob.type);
    const u = (hintUrl || '').toLowerCase();
    const urlHint =
      u.includes('.mp3')
        ? 'audio/mpeg'
        : u.includes('.webm') || u.includes('.opus')
          ? 'audio/webm'
          : u.includes('.ogg')
            ? 'audio/ogg'
            : u.includes('.flac')
              ? 'audio/flac'
              : u.includes('.wav')
                ? 'audio/wav'
                : u.includes('.m4a') || u.includes('.mp4')
                  ? 'audio/mp4'
                  : '';

    const targetMime =
      detected ||
      urlHint ||
      (blob.type && blob.type.startsWith('audio/') ? blob.type.split(';')[0].trim() : 'audio/mp4');

    if (blob.type === targetMime) return blob;
    return new Blob([blob], { type: targetMime });
  } catch {
    return blob;
  }
}

export async function saveOfflineAudioBlob(
  trackId: string,
  rawBlob: Blob,
  meta?: StoredAudioMeta,
): Promise<boolean> {
  const blob = await normalizeAudioBlobMime(rawBlob);
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    try {
      const tx = db.transaction([AUDIO_STORE, META_STORE], 'readwrite');
      const audioStore = tx.objectStore(AUDIO_STORE);
      const metaStore = tx.objectStore(META_STORE);
      const existingReq = metaStore.get(trackId);

      existingReq.onsuccess = () => {
        try {
          const existing = existingReq.result as StoredAudioMetaRow | undefined;
          const playlistIds = new Set<string>(existing?.playlistIds || []);
          if (meta?.playlistId) playlistIds.add(meta.playlistId);
          const nowIso = new Date().toISOString();

          const rec: StoredAudioRecord = {
            trackId,
            blob,
            mimeType: blob.type || existing?.mimeType || 'audio/mp4',
            sizeBytes: blob.size,
            cachedAt: existing?.cachedAt || nowIso,
            lastPlayedAt: meta?.lastPlayedAt || nowIso,
            title: meta?.title || existing?.title,
            artist: meta?.artist || existing?.artist,
            playlistIds: Array.from(playlistIds),
            pinned: meta?.pinned ?? existing?.pinned ?? false,
          };
          audioStore.put(rec);
          metaStore.put(toMetaRow(rec));
        } catch {
          try {
            tx.abort();
          } catch {
            /* ignore */
          }
          finish(false);
        }
      };
      existingReq.onerror = () => finish(false);

      tx.oncomplete = () => finish(true);
      tx.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

export async function getOfflineAudioBlob(trackId: string): Promise<Blob | null> {
  const db = await openVaultDb();
  if (!db) return null;
  const record = await new Promise<StoredAudioRecord | null>((resolve) => {
    try {
      const req = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as StoredAudioRecord | undefined) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  if (!record?.blob) return null;
  return normalizeAudioBlobMime(record.blob, record.mimeType);
}

export async function touchOfflineAudioRecord(
  trackId: string,
  meta?: Pick<StoredAudioMeta, 'playlistId' | 'title' | 'artist'>,
): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(META_STORE, 'readwrite');
      const metaStore = tx.objectStore(META_STORE);
      const req = metaStore.get(trackId);
      req.onsuccess = () => {
        try {
          const existing = req.result as StoredAudioMetaRow | undefined;
          if (!existing) return;
          const playlistIds = new Set<string>(existing.playlistIds || []);
          if (meta?.playlistId) playlistIds.add(meta.playlistId);
          existing.lastPlayedAt = new Date().toISOString();
          existing.playlistIds = Array.from(playlistIds);
          if (meta?.title) existing.title = meta.title;
          if (meta?.artist) existing.artist = meta.artist;
          metaStore.put(existing);
        } catch {
          /* ignore */
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removeOfflineAudioBlob(trackId: string): Promise<boolean> {
  try {
    deleteAndroidNativeCachedAudio(trackId);
  } catch {
    /* ignore non-android */
  }
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([AUDIO_STORE, META_STORE], 'readwrite');
      tx.objectStore(AUDIO_STORE).delete(trackId);
      tx.objectStore(META_STORE).delete(trackId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function listOfflineTrackIds(): Promise<string[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const store = db.objectStoreNames.contains(META_STORE) ? META_STORE : AUDIO_STORE;
      const req = db.transaction(store, 'readonly').objectStore(store).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/**
 * Returns strictly the track IDs that actually have a valid audio blob stored in IndexedDB
 * on THIS device (>= MIN_VALID_OFFLINE_AUDIO_BYTES). Reads lightweight metadata only so
 * mobile WebViews never OOM loading hundreds of MB of audio blobs into RAM.
 */
export async function listValidOfflineTrackIds(): Promise<{
  ids: string[];
  count: number;
  totalBytes: number;
} | null> {
  const db = await openVaultDb();
  if (!db) return null;
  const rows = await readAllMetaRows(db);
  if (!rows) return null;
  const ids: string[] = [];
  let totalBytes = 0;
  for (const r of rows) {
    const size = typeof r.sizeBytes === 'number' && Number.isFinite(r.sizeBytes) ? r.sizeBytes : 0;
    if (r.trackId && size >= MIN_VALID_OFFLINE_AUDIO_BYTES) {
      ids.push(r.trackId);
      totalBytes += size;
    }
  }
  return { ids, count: ids.length, totalBytes };
}

/**
 * Removes cached offline audio blobs owned by a playlist when caching is disabled for it.
 * Any track still belonging to another cache-enabled playlist is kept intact.
 */
export async function removeOfflineTracksForPlaylist(
  playlistId: string,
  trackIds: string[],
  protectedTrackIds: Set<string>,
): Promise<number> {
  const db = await openVaultDb();
  if (!db) return 0;
  const rows = await readAllMetaRows(db);
  if (!rows || rows.length === 0) return 0;
  const targetSet = new Set(trackIds);
  const deletedIds: string[] = [];
  return new Promise((resolve) => {
    let purgedCount = 0;
    try {
      const tx = db.transaction([AUDIO_STORE, META_STORE], 'readwrite');
      const audioStore = tx.objectStore(AUDIO_STORE);
      const metaStore = tx.objectStore(META_STORE);
      for (const row of rows) {
        const belongsToPlaylist =
          targetSet.has(row.trackId) || Boolean(row.playlistIds?.includes(playlistId));
        if (!belongsToPlaylist) continue;
        const remainingPlaylists = (row.playlistIds || []).filter((id) => id !== playlistId);
        if (protectedTrackIds.has(row.trackId) || remainingPlaylists.length > 0) {
          row.playlistIds = remainingPlaylists;
          metaStore.put(row);
        } else {
          audioStore.delete(row.trackId);
          metaStore.delete(row.trackId);
          deletedIds.push(row.trackId);
          purgedCount += 1;
        }
      }
      tx.oncomplete = () => {
        for (const id of deletedIds) {
          try {
            deleteAndroidNativeCachedAudio(id);
          } catch {
            /* ignore non-android */
          }
        }
        resolve(purgedCount);
      };
      tx.onerror = () => resolve(0);
      tx.onabort = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function getOfflineVaultStats(): Promise<{ count: number; totalBytes: number }> {
  const db = await openVaultDb();
  if (!db) return { count: 0, totalBytes: 0 };
  const rows = await readAllMetaRows(db);
  if (!rows) return { count: 0, totalBytes: 0 };
  let count = 0;
  let totalBytes = 0;
  for (const r of rows) {
    const size = typeof r.sizeBytes === 'number' && Number.isFinite(r.sizeBytes) ? r.sizeBytes : 0;
    if (size >= MIN_VALID_OFFLINE_AUDIO_BYTES) {
      count += 1;
      totalBytes += Math.max(0, size);
    }
  }
  return { count, totalBytes };
}

export async function evictIfOverBudget(incomingBytes: number): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  const rows = (await readAllMetaRows(db)) || [];
  const victims = pickEvictionCandidates(rows, incomingBytes, MAX_OFFLINE_AUTO_CACHE_BYTES);
  if (victims.length === 0) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([AUDIO_STORE, META_STORE], 'readwrite');
      const audioStore = tx.objectStore(AUDIO_STORE);
      const metaStore = tx.objectStore(META_STORE);
      for (const id of victims) {
        audioStore.delete(id);
        metaStore.delete(id);
      }
      tx.oncomplete = () => {
        for (const id of victims) {
          try {
            deleteAndroidNativeCachedAudio(id);
          } catch {
            /* ignore non-android */
          }
        }
        resolve();
      };
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

const inFlightAutoCaches = new Set<string>();
let autoCacheChain: Promise<void> = Promise.resolve();

/**
 * Automatically caches a real played audio stream into IndexedDB so it plays offline later.
 * Tries each candidate URL in order (e.g. proxy URL, then raw HTTPS CDN URL) so offline saves
 * succeed even when one transport path fails or CORS/proxy blocks it.
 * Serializes background downloads (max 1 at a time) so caching never starves playback buffering.
 * Never overwrites storage with fake procedural audio or broken error responses.
 */
export async function cacheDirectStreamForOffline(params: {
  trackId: string;
  proxiedOrDirectUrl: string;
  fallbackUrls?: string[];
  title?: string;
  artist?: string;
  playlistId?: string;
  pinned?: boolean;
  durationSec?: number;
}): Promise<boolean> {
  const {
    trackId,
    proxiedOrDirectUrl,
    fallbackUrls = [],
    title,
    artist,
    playlistId,
    pinned = false,
    durationSec,
  } = params;
  if (!trackId || typeof window === 'undefined') return false;

  const candidates = Array.from(
    new Set(
      [proxiedOrDirectUrl, ...fallbackUrls]
        .map((u) => (u || '').trim())
        .filter((u) => Boolean(u) && !u.startsWith('data:')),
    ),
  );
  if (candidates.length === 0) return false;
  if (inFlightAutoCaches.has(trackId)) return false;

  const minBytes = minValidOfflineAudioBytes(durationSec);
  const existing = await getOfflineAudioBlob(trackId);
  if (existing && existing.size >= minBytes) {
    await touchOfflineAudioRecord(trackId, { playlistId, title, artist });
    return true;
  }

  inFlightAutoCaches.add(trackId);

  const runDownload = async (): Promise<boolean> => {
    try {
      for (const targetUrl of candidates) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 75_000);
        try {
          const res = await fetch(targetUrl, {
            signal: controller.signal,
            credentials: 'omit',
          });
          if (!res.ok || res.status !== 200) continue;
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (
            contentType.includes('application/json') ||
            contentType.includes('text/html') ||
            contentType.includes('text/plain') ||
            contentType.includes('application/xml')
          ) {
            continue;
          }
          const rawBlob = await res.blob();
          if (
            !isCompleteHttpAudioResponse({
              status: res.status,
              contentType,
              contentLengthHeader: res.headers.get('content-length'),
              actualBytes: rawBlob?.size || 0,
              durationSec,
            })
          ) {
            continue;
          }

          const blob = await normalizeAudioBlobMime(rawBlob, targetUrl);

          await evictIfOverBudget(blob.size);
          let saved = await saveOfflineAudioBlob(trackId, blob, {
            title,
            artist,
            playlistId,
            pinned,
            lastPlayedAt: new Date().toISOString(),
          });
          // Retry once after aggressive LRU eviction if browser hit storage quota
          if (!saved) {
            await evictIfOverBudget(Math.max(blob.size, Math.floor(MAX_OFFLINE_AUTO_CACHE_BYTES * 0.35)));
            saved = await saveOfflineAudioBlob(trackId, blob, {
              title,
              artist,
              playlistId,
              pinned,
              lastPlayedAt: new Date().toISOString(),
            });
          }
          if (saved) return true;
        } catch {
          // Try next fallback URL cleanly
        } finally {
          window.clearTimeout(timer);
        }
      }
      return false;
    } finally {
      inFlightAutoCaches.delete(trackId);
    }
  };

  if (pinned) {
    return runDownload();
  }

  return new Promise<boolean>((resolve) => {
    autoCacheChain = autoCacheChain
      .then(async () => {
        const ok = await runDownload();
        resolve(ok);
      })
      .catch(() => resolve(false));
  });
}

export function renderProceduralWavBlob(seed: string, durationSec = 4): Blob {
  const sampleRate = 44100,
    numChannels = 2,
    numSamples = sampleRate * durationSec,
    bps = 2,
    dataSize = numSamples * numChannels * bps;
  const buffer = new ArrayBuffer(44 + dataSize),
    view = new DataView(buffer);
  const ws = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  ws(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  ws(8, 'WAVE');
  ws(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bps, true);
  view.setUint16(32, numChannels * bps, true);
  view.setUint16(34, 16, true);
  ws(36, 'data');
  view.setUint32(40, dataSize, true);
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const root = [130.81, 146.83, 164.81, 174.61, 196.0, 220.0][hash % 6],
    fifth = root * 1.498,
    ninth = root * 2.245;
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate,
      env = Math.min(1, t * 4) * Math.min(1, (durationSec - t) * 4),
      lfo = 0.7 + 0.3 * Math.sin(Math.PI * t);
    const l =
      (Math.sin(2 * Math.PI * root * t) * 0.45 +
        Math.sin(2 * Math.PI * fifth * t) * 0.28 * lfo +
        Math.sin(2 * Math.PI * ninth * t) * 0.14) *
      0.35 *
      env;
    const r =
      (Math.sin(2 * Math.PI * root * 1.003 * t) * 0.45 +
        Math.sin(2 * Math.PI * fifth * 0.998 * t) * 0.28 * lfo +
        Math.sin(2 * Math.PI * ninth * t + 0.5) * 0.14) *
      0.35 *
      env;
    view.setInt16(offset, Math.max(-1, Math.min(1, l)) * 32767, true);
    offset += 2;
    view.setInt16(offset, Math.max(-1, Math.min(1, r)) * 32767, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * One-time startup sweep that removes partial/truncated offline audio blobs
 * (e.g. 143 KB – 720 KB clips saved before strict HTTP 200 / duration-floor checks).
 */
export async function pruneUndersizedOfflineBlobs(
  trackDurations?: Record<string, number>,
): Promise<{ removedIds: string[]; keptCount: number }> {
  const removedIds: string[] = [];
  if (typeof window === 'undefined') return { removedIds, keptCount: 0 };
  const db = await openVaultDb();
  if (!db) return { removedIds, keptCount: 0 };

  let rows: StoredAudioMetaRow[] = [];
  try {
    rows = await new Promise<StoredAudioMetaRow[]>((resolve) => {
      try {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).getAll();
        req.onsuccess = () => resolve((req.result as StoredAudioMetaRow[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  } catch {
    return { removedIds, keptCount: 0 };
  }

  let keptCount = 0;
  for (const row of rows) {
    const dur = trackDurations?.[row.trackId];
    const minBytes = minValidOfflineAudioBytes(dur);
    if (!Number.isFinite(row.sizeBytes) || row.sizeBytes < minBytes) {
      const ok = await removeOfflineAudioBlob(row.trackId);
      if (ok) removedIds.push(row.trackId);
    } else {
      keptCount += 1;
    }
  }
  return { removedIds, keptCount };
}
