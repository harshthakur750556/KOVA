import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocFromServer, getFirestore, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';
import type { Playlist, QualityMode, ThemeMode, Track } from './types';

export enum OperationType { CREATE = 'create', UPDATE = 'update', DELETE = 'delete', LIST = 'list', GET = 'get', WRITE = 'write' }
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  console.error('Firestore Error:', JSON.stringify({ error: error instanceof Error ? error.message : String(error), operationType, path, userId: auth.currentUser?.uid }));
}
export async function verifyFirestoreConnection(): Promise<boolean> {
  try { await getDocFromServer(doc(db, 'users', '__health_check__')); return true; }
  catch (err) { const m = err instanceof Error ? err.message : String(err); return m.toLowerCase().includes('permission') || m.toLowerCase().includes('insufficient'); }
}
export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe { return onAuthStateChanged(auth, cb); }
export async function signInWithGoogleVault(): Promise<User> { return (await signInWithPopup(auth, googleProvider)).user; }
export async function signOutVault(): Promise<void> { await signOut(auth); }

export async function syncUserProfileToCloud(user: User, theme: ThemeMode, qualityMode: QualityMode): Promise<void> {
  try { await setDoc(doc(db, 'users', user.uid), { uid: user.uid, displayName: user.displayName || 'xeno', email: user.email || '', theme, qualityMode, storageQuotaBytes: 100 * 1024 * 1024 * 1024, updatedAt: new Date().toISOString() }, { merge: true }); }
  catch (err) { handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`); }
}

export async function saveTrackToCloud(uid: string, track: Track): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      id: track.id, ownerUid: uid, title: track.title.slice(0, 180), artist: track.artist.slice(0, 140), album: track.album.slice(0, 160),
      year: track.year, durationSec: Math.max(1, Math.round(track.durationSec)), codec: track.codec, bitDepth: track.bitDepth,
      sampleRateKhz: track.sampleRateKhz, bitrateKbps: track.bitrateKbps ?? 1411, fileSizeBytes: Math.max(0, Math.round(track.fileSizeBytes)),
      coverUrl: track.coverUrl.slice(0, 600), source: track.source, synthPreset: track.synthPreset, liked: Boolean(track.liked),
      offlineCached: Boolean(track.offlineCached), addedAt: track.addedAt,
    };
    if (track.externalUrl) payload.externalUrl = track.externalUrl.slice(0, 600);
    if (track.lrcText) payload.lrcText = track.lrcText.slice(0, 12000);
    await setDoc(doc(db, 'users', uid, 'tracks', track.id), payload, { merge: true });
  } catch (err) { handleFirestoreError(err, OperationType.WRITE, `users/${uid}/tracks/${track.id}`); }
}

export async function deleteTrackFromCloud(uid: string, trackId: string): Promise<void> {
  try { await deleteDoc(doc(db, 'users', uid, 'tracks', trackId)); }
  catch (err) { handleFirestoreError(err, OperationType.DELETE, `users/${uid}/tracks/${trackId}`); }
}

export async function savePlaylistToCloud(uid: string, playlist: Playlist): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      id: playlist.id, ownerUid: uid, name: playlist.name.slice(0, 80), description: (playlist.description || '').slice(0, 240),
      trackIds: playlist.trackIds.slice(0, 500), createdAt: playlist.createdAt, updatedAt: playlist.updatedAt,
    };
    if (playlist.sourceProvider) payload.sourceProvider = playlist.sourceProvider;
    if (playlist.externalUrl) payload.externalUrl = playlist.externalUrl.slice(0, 600);
    if (typeof playlist.autoSync === 'boolean') payload.autoSync = playlist.autoSync;
    if (playlist.lastSyncedAt) payload.lastSyncedAt = playlist.lastSyncedAt;
    await setDoc(doc(db, 'users', uid, 'playlists', playlist.id), payload, { merge: true });
  } catch (err) { handleFirestoreError(err, OperationType.WRITE, `users/${uid}/playlists/${playlist.id}`); }
}

export function subscribeUserTracks(uid: string, onTracks: (tracks: Track[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'tracks'), (snap) => {
    onTracks(snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id), title: String(data.title || 'Untitled'), artist: String(data.artist || 'Unknown'),
        album: String(data.album || 'Single'), year: Number(data.year || 2025), durationSec: Number(data.durationSec || 210),
        codec: data.codec || 'FLAC', bitDepth: Number(data.bitDepth || 24), sampleRateKhz: Number(data.sampleRateKhz || 96),
        bitrateKbps: Number(data.bitrateKbps || 2400), fileSizeBytes: Number(data.fileSizeBytes || 0),
        coverUrl: String(data.coverUrl || '/covers/solstice-drift.jpg'), source: data.source || 'vault',
        externalUrl: data.externalUrl ? String(data.externalUrl) : undefined, synthPreset: data.synthPreset || 'solstice',
        liked: Boolean(data.liked), offlineCached: Boolean(data.offlineCached), addedAt: String(data.addedAt || new Date().toISOString()),
        lrcText: data.lrcText ? String(data.lrcText) : undefined,
      };
    }));
  }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tracks`));
}

export function subscribeUserPlaylists(uid: string, onPlaylists: (playlists: Playlist[]) => void): Unsubscribe {
  return onSnapshot(collection(db, 'users', uid, 'playlists'), (snap) => {
    onPlaylists(snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id), name: String(data.name || 'Untitled'), description: data.description ? String(data.description) : undefined,
        trackIds: Array.isArray(data.trackIds) ? data.trackIds.map(String) : [], createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
        sourceProvider: data.sourceProvider || undefined,
        externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
        autoSync: typeof data.autoSync === 'boolean' ? data.autoSync : undefined,
        lastSyncedAt: data.lastSyncedAt ? String(data.lastSyncedAt) : undefined,
      };
    }));
  }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/playlists`));
}
