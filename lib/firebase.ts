import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocFromServer, getFirestore, limit, onSnapshot, orderBy, query, setDoc, type Unsubscribe } from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';
import type { ListeningEvent, Playlist, QualityMode, ThemeMode, Track } from './types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  console.error(
    'Firestore Error:',
    JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
      operationType,
      path,
      userId: auth.currentUser?.uid,
    }),
  );
}

export async function verifyFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'users', '__health_check__'));
    return true;
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    return m.toLowerCase().includes('permission') || m.toLowerCase().includes('insufficient');
  }
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}
export async function signInWithGoogleVault(): Promise<User> {
  return (await signInWithPopup(auth, googleProvider)).user;
}
export async function signOutVault(): Promise<void> {
  await signOut(auth);
}

export async function syncUserProfileToCloud(user: User, theme: ThemeMode, qualityMode: QualityMode): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName: user.displayName || 'xeno',
        email: user.email || '',
        theme,
        qualityMode,
        storageQuotaBytes: 100 * 1024 * 1024 * 1024,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function saveTrackToCloud(uid: string, track: Track): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      id: track.id,
      ownerUid: uid,
      title: track.title.slice(0, 180),
      artist: track.artist.slice(0, 140),
      album: track.album.slice(0, 160),
      year: track.year,
      durationSec: Math.max(1, Math.round(track.durationSec)),
      codec: track.codec,
      bitDepth: track.bitDepth,
      sampleRateKhz: track.sampleRateKhz,
      bitrateKbps: track.bitrateKbps ?? 1411,
      fileSizeBytes: Math.max(0, Math.round(track.fileSizeBytes)),
      coverUrl: track.coverUrl.slice(0, 600),
      source: track.source,
      synthPreset: track.synthPreset,
      liked: Boolean(track.liked),
      offlineCached: Boolean(track.offlineCached),
      addedAt: track.addedAt,
    };
    if (track.streamUrl) payload.streamUrl = track.streamUrl.slice(0, 900);
    if (track.youtubeVideoId) payload.youtubeVideoId = track.youtubeVideoId.slice(0, 40);
    if (track.videoStreamUrl) payload.videoStreamUrl = track.videoStreamUrl.slice(0, 900);
    if (track.videoThumbnailUrl) payload.videoThumbnailUrl = track.videoThumbnailUrl.slice(0, 600);
    if (track.genre) payload.genre = track.genre.slice(0, 80);
    if (typeof track.bpm === 'number') payload.bpm = track.bpm;
    if (typeof track.explicit === 'boolean') payload.explicit = track.explicit;
    if (track.externalUrl) payload.externalUrl = track.externalUrl.slice(0, 600);
    if (track.lrcText) payload.lrcText = track.lrcText.slice(0, 12000);
    await setDoc(doc(db, 'users', uid, 'tracks', track.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/tracks/${track.id}`);
  }
}

export async function deleteTrackFromCloud(uid: string, trackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'tracks', trackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/tracks/${trackId}`);
  }
}

export async function savePlaylistToCloud(uid: string, playlist: Playlist): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      id: playlist.id,
      ownerUid: uid,
      name: playlist.name.slice(0, 80),
      description: (playlist.description || '').slice(0, 240),
      trackIds: playlist.trackIds.slice(0, 2000),
      createdAt: playlist.createdAt,
      updatedAt: playlist.updatedAt,
    };
    if (playlist.coverUrl) payload.coverUrl = playlist.coverUrl.slice(0, 600);
    if (playlist.sourceProvider) payload.sourceProvider = playlist.sourceProvider;
    if (playlist.externalUrl) payload.externalUrl = playlist.externalUrl.slice(0, 600);
    if (typeof playlist.autoSync === 'boolean') payload.autoSync = playlist.autoSync;
    if (playlist.lastSyncedAt) payload.lastSyncedAt = playlist.lastSyncedAt;
    if (playlist.aiPrompt) payload.aiPrompt = playlist.aiPrompt.slice(0, 240);
    if (typeof playlist.isDefaultSet === 'boolean') payload.isDefaultSet = playlist.isDefaultSet;
    await setDoc(doc(db, 'users', uid, 'playlists', playlist.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/playlists/${playlist.id}`);
  }
}

export function subscribeUserTracks(uid: string, onTracks: (tracks: Track[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'tracks'),
    (snap) => {
      onTracks(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            title: String(data.title || 'Untitled'),
            artist: String(data.artist || 'Unknown'),
            album: String(data.album || 'Single'),
            year: Number(data.year || 2025),
            durationSec: Number(data.durationSec || 210),
            codec: data.codec || 'FLAC',
            bitDepth: Number(data.bitDepth || 24),
            sampleRateKhz: Number(data.sampleRateKhz || 96),
            bitrateKbps: Number(data.bitrateKbps || 2400),
            fileSizeBytes: Number(data.fileSizeBytes || 0),
            coverUrl: String(data.coverUrl || '/covers/solstice-drift.jpg'),
            source: data.source || 'vault',
            streamUrl: data.streamUrl ? String(data.streamUrl) : undefined,
            youtubeVideoId: data.youtubeVideoId ? String(data.youtubeVideoId) : undefined,
            videoStreamUrl: data.videoStreamUrl ? String(data.videoStreamUrl) : undefined,
            videoThumbnailUrl: data.videoThumbnailUrl ? String(data.videoThumbnailUrl) : undefined,
            genre: data.genre ? String(data.genre) : undefined,
            bpm: typeof data.bpm === 'number' ? data.bpm : undefined,
            explicit: typeof data.explicit === 'boolean' ? data.explicit : undefined,
            externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
            synthPreset: data.synthPreset || 'solstice',
            liked: Boolean(data.liked),
            offlineCached: Boolean(data.offlineCached),
            addedAt: String(data.addedAt || new Date().toISOString()),
            lrcText: data.lrcText ? String(data.lrcText) : undefined,
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tracks`),
  );
}

export function subscribeUserPlaylists(uid: string, onPlaylists: (playlists: Playlist[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'playlists'),
    (snap) => {
      onPlaylists(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            name: String(data.name || 'Untitled'),
            description: data.description ? String(data.description) : undefined,
            coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
            trackIds: Array.isArray(data.trackIds) ? data.trackIds.map(String) : [],
            createdAt: String(data.createdAt || new Date().toISOString()),
            updatedAt: String(data.updatedAt || new Date().toISOString()),
            sourceProvider: data.sourceProvider || undefined,
            externalUrl: data.externalUrl ? String(data.externalUrl) : undefined,
            autoSync: typeof data.autoSync === 'boolean' ? data.autoSync : undefined,
            lastSyncedAt: data.lastSyncedAt ? String(data.lastSyncedAt) : undefined,
            aiPrompt: data.aiPrompt ? String(data.aiPrompt) : undefined,
            isDefaultSet: typeof data.isDefaultSet === 'boolean' ? data.isDefaultSet : undefined,
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/playlists`),
  );
}

export async function saveListeningEventToCloud(uid: string, event: ListeningEvent): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      id: event.id.slice(0, 128),
      ownerUid: uid,
      trackId: event.trackId.slice(0, 128),
      title: event.title.slice(0, 180),
      artist: event.artist.slice(0, 140),
      genre: (event.genre || 'Music').slice(0, 80),
      codec: event.codec,
      qualityMode: event.qualityMode,
      durationListenedSec: Math.max(0, Math.min(43200, Math.round(event.durationListenedSec))),
      playedAt: event.playedAt,
    };
    if (event.album) payload.album = event.album.slice(0, 160);
    if (event.coverUrl) payload.coverUrl = event.coverUrl.slice(0, 600);
    await setDoc(doc(db, 'users', uid, 'listeningEvents', event.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/listeningEvents/${event.id}`);
  }
}

export async function deleteListeningEventFromCloud(uid: string, eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'listeningEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/listeningEvents/${eventId}`);
  }
}

export function subscribeUserListeningEvents(
  uid: string,
  onEvents: (events: ListeningEvent[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'listeningEvents'),
    orderBy('playedAt', 'desc'),
    limit(250),
  );
  return onSnapshot(
    q,
    (snap) => {
      onEvents(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            trackId: String(data.trackId || ''),
            title: String(data.title || 'Untitled'),
            artist: String(data.artist || 'Unknown'),
            album: data.album ? String(data.album) : undefined,
            coverUrl: data.coverUrl ? String(data.coverUrl) : undefined,
            genre: String(data.genre || 'Music'),
            codec: data.codec || 'FLAC',
            qualityMode: data.qualityMode || 'original',
            durationListenedSec: Number(data.durationListenedSec || 0),
            playedAt: String(data.playedAt || new Date().toISOString()),
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/listeningEvents`),
  );
}

export async function submitFeedbackToCloud(entry: {
  id: string;
  rating: number;
  category: string;
  message: string;
  senderAlias: string;
  createdAt: string;
}): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `fb-${Date.now()}`;
  const payload: Record<string, unknown> = {
    id: safeId,
    rating: Math.max(1, Math.min(5, Math.round(entry.rating))),
    category: entry.category,
    message: entry.message.trim().slice(0, 1500),
    senderAlias: entry.senderAlias.trim().slice(0, 64) || 'Anonymous Listener',
    createdAt: entry.createdAt,
  };
  if (auth.currentUser?.uid) {
    payload.ownerUid = auth.currentUser.uid;
  }
  try {
    await setDoc(doc(db, 'feedback', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback/${safeId}`);
  }
}
