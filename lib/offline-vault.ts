const DB_NAME = 'kova-offline-vault';
const DB_VERSION = 1;
const AUDIO_STORE = 'audio_blobs';
interface StoredAudioRecord { trackId: string; blob: Blob; mimeType: string; sizeBytes: number; cachedAt: string; }

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(AUDIO_STORE)) req.result.createObjectStore(AUDIO_STORE, { keyPath: 'trackId' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function saveOfflineAudioBlob(trackId: string, blob: Blob): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      const rec: StoredAudioRecord = { trackId, blob, mimeType: blob.type || 'audio/wav', sizeBytes: blob.size, cachedAt: new Date().toISOString() };
      tx.objectStore(AUDIO_STORE).put(rec);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch { resolve(false); }
  });
}

export async function getOfflineAudioBlob(trackId: string): Promise<Blob | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as StoredAudioRecord | undefined)?.blob || null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function removeOfflineAudioBlob(trackId: string): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).delete(trackId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch { resolve(false); }
  });
}

export async function listOfflineTrackIds(): Promise<string[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const req = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

export async function getOfflineVaultStats(): Promise<{ count: number; totalBytes: number }> {
  const db = await openVaultDb();
  if (!db) return { count: 0, totalBytes: 0 };
  return new Promise((resolve) => {
    try {
      const req = db.transaction(AUDIO_STORE, 'readonly').objectStore(AUDIO_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredAudioRecord[] | undefined) || [];
        let totalBytes = 0;
        for (const r of rows) {
          const size = typeof r.sizeBytes === 'number' && Number.isFinite(r.sizeBytes) ? r.sizeBytes : r.blob?.size || 0;
          totalBytes += Math.max(0, size);
        }
        resolve({ count: rows.length, totalBytes });
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0 });
    } catch {
      resolve({ count: 0, totalBytes: 0 });
    }
  });
}

export function renderProceduralWavBlob(seed: string, durationSec = 4): Blob {
  const sampleRate = 44100, numChannels = 2, numSamples = sampleRate * durationSec, bps = 2, dataSize = numSamples * numChannels * bps;
  const buffer = new ArrayBuffer(44 + dataSize), view = new DataView(buffer);
  const ws = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * numChannels * bps, true);
  view.setUint16(32, numChannels * bps, true); view.setUint16(34, 16, true); ws(36, 'data'); view.setUint32(40, dataSize, true);
  let hash = 0; for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const root = [130.81, 146.83, 164.81, 174.61, 196.0, 220.0][hash % 6], fifth = root * 1.498, ninth = root * 2.245;
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate, env = Math.min(1, t * 4) * Math.min(1, (durationSec - t) * 4), lfo = 0.7 + 0.3 * Math.sin(Math.PI * t);
    const l = (Math.sin(2 * Math.PI * root * t) * 0.45 + Math.sin(2 * Math.PI * fifth * t) * 0.28 * lfo + Math.sin(2 * Math.PI * ninth * t) * 0.14) * 0.35 * env;
    const r = (Math.sin(2 * Math.PI * root * 1.003 * t) * 0.45 + Math.sin(2 * Math.PI * fifth * 0.998 * t) * 0.28 * lfo + Math.sin(2 * Math.PI * ninth * t + 0.5) * 0.14) * 0.35 * env;
    view.setInt16(offset, Math.max(-1, Math.min(1, l)) * 32767, true); offset += 2;
    view.setInt16(offset, Math.max(-1, Math.min(1, r)) * 32767, true); offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}
