import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocFromServer, getFirestore, limit, onSnapshot, orderBy, query, setDoc, type Unsubscribe } from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';
import type { ListeningEvent, Playlist, QualityMode, ThemeMode, Track } from './types';
import {
  formatUtcDayKey,
  type LoungeMessageRecord,
  type LoungeProfileRecord,
  type UserRole,
} from './rbac';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

export async function verifyFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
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
            coverUrl: String(data.coverUrl || '/covers/solstice-drift.webp'),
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

export interface VerifiedRoleResponse {
  authenticated: boolean;
  uid?: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string | null;
  role: UserRole;
  isAdmin: boolean;
  isVip: boolean;
}

export async function fetchVerifiedUserRole(user: User | null): Promise<VerifiedRoleResponse> {
  if (!user) {
    return { authenticated: false, role: 'user', isAdmin: false, isVip: false };
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/role', {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { authenticated: false, role: 'user', isAdmin: false, isVip: false };
    }
    return (await res.json()) as VerifiedRoleResponse;
  } catch {
    return { authenticated: false, role: 'user', isAdmin: false, isVip: false };
  }
}

const SESSION_ID_STORAGE_KEY = 'kova.analytics.sessionId';

export function getOrCreateClientSessionId(): string {
  if (typeof window === 'undefined') return 'server-session';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = `ks_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `ks_${Date.now().toString(36)}`;
  }
}

export async function reportPresenceHeartbeat(params: {
  sessionId: string;
  displayName: string;
  status: 'listening' | 'browsing';
  track?: Track | null;
}): Promise<void> {
  const safeSessionId = params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!safeSessionId) return;
  const now = new Date();
  const iso = now.toISOString();
  const payload: Record<string, unknown> = {
    sessionId: safeSessionId,
    displayName: params.displayName.trim().slice(0, 64) || 'Listener',
    status: params.status,
    dayKey: formatUtcDayKey(now),
    hourUtc: now.getUTCHours(),
    lastSeenAt: iso,
    updatedAt: iso,
  };
  if (auth.currentUser?.uid) {
    payload.uid = auth.currentUser.uid;
  }
  if (params.status === 'listening' && params.track) {
    payload.trackTitle = params.track.title.slice(0, 180);
    payload.trackArtist = params.track.artist.slice(0, 140);
    if (params.track.album) payload.trackAlbum = params.track.album.slice(0, 160);
    if (params.track.coverUrl) payload.trackCoverUrl = params.track.coverUrl.slice(0, 600);
    if (params.track.genre) payload.genre = params.track.genre.slice(0, 80);
  }
  try {
    await setDoc(doc(db, 'presence', safeSessionId), payload);
  } catch {
    // Non-blocking background telemetry; never disrupt playback
  }
}

export async function recordPlatformActivity(params: {
  type: 'visit' | 'play';
  sessionId: string;
  displayName: string;
  track?: Track | null;
}): Promise<void> {
  const now = new Date();
  const iso = now.toISOString();
  const logId = `act_${params.type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const payload: Record<string, unknown> = {
    id: logId,
    type: params.type,
    sessionId: params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'ks_anon',
    displayName: params.displayName.trim().slice(0, 64) || 'Listener',
    dayKey: formatUtcDayKey(now),
    hourUtc: now.getUTCHours(),
    createdAt: iso,
  };
  if (auth.currentUser?.uid) {
    payload.uid = auth.currentUser.uid;
  }
  if (params.type === 'play' && params.track) {
    payload.trackTitle = params.track.title.slice(0, 180);
    payload.trackArtist = params.track.artist.slice(0, 140);
    if (params.track.genre) payload.genre = params.track.genre.slice(0, 80);
  }
  try {
    await setDoc(doc(db, 'activityLogs', logId), payload);
  } catch {
    // Non-blocking analytics write
  }
}

export function subscribeLoungeProfiles(
  onProfiles: (profiles: LoungeProfileRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'loungeProfiles'), orderBy('updatedAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onProfiles(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Special Consumer'),
            avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
            badge: String(data.badge || 'Special Consumer'),
            statusText: String(data.statusText || ''),
            currentlyPlayingTitle: data.currentlyPlayingTitle ? String(data.currentlyPlayingTitle) : undefined,
            currentlyPlayingArtist: data.currentlyPlayingArtist ? String(data.currentlyPlayingArtist) : undefined,
            currentlyPlayingCover: data.currentlyPlayingCover ? String(data.currentlyPlayingCover) : undefined,
            currentlyPlayingGenre: data.currentlyPlayingGenre ? String(data.currentlyPlayingGenre) : undefined,
            topTrackTitle: data.topTrackTitle ? String(data.topTrackTitle) : undefined,
            topTrackArtist: data.topTrackArtist ? String(data.topTrackArtist) : undefined,
            topGenre: data.topGenre ? String(data.topGenre) : undefined,
            totalMinutes: Number(data.totalMinutes || 0),
            isOnline: Boolean(data.isOnline),
            updatedAt: String(data.updatedAt || new Date().toISOString()),
          };
        }),
      );
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'loungeProfiles');
      onError?.(err);
    },
  );
}

export async function upsertLoungeProfile(profile: {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  badge: string;
  statusText: string;
  currentlyPlayingTitle?: string;
  currentlyPlayingArtist?: string;
  currentlyPlayingCover?: string;
  currentlyPlayingGenre?: string;
  topTrackTitle?: string;
  topTrackArtist?: string;
  topGenre?: string;
  totalMinutes: number;
  isOnline: boolean;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    uid: profile.uid,
    displayName: profile.displayName.trim().slice(0, 64) || 'Special Consumer',
    badge: profile.badge.trim().slice(0, 40) || 'Special Consumer',
    statusText: profile.statusText.trim().slice(0, 140),
    totalMinutes: Math.max(0, Math.min(5_000_000, Math.round(profile.totalMinutes))),
    isOnline: Boolean(profile.isOnline),
    updatedAt: new Date().toISOString(),
  };
  if (profile.avatarUrl) payload.avatarUrl = profile.avatarUrl.slice(0, 600);
  if (profile.currentlyPlayingTitle) payload.currentlyPlayingTitle = profile.currentlyPlayingTitle.slice(0, 180);
  if (profile.currentlyPlayingArtist) payload.currentlyPlayingArtist = profile.currentlyPlayingArtist.slice(0, 140);
  if (profile.currentlyPlayingCover) payload.currentlyPlayingCover = profile.currentlyPlayingCover.slice(0, 600);
  if (profile.currentlyPlayingGenre) payload.currentlyPlayingGenre = profile.currentlyPlayingGenre.slice(0, 80);
  if (profile.topTrackTitle) payload.topTrackTitle = profile.topTrackTitle.slice(0, 180);
  if (profile.topTrackArtist) payload.topTrackArtist = profile.topTrackArtist.slice(0, 140);
  if (profile.topGenre) payload.topGenre = profile.topGenre.slice(0, 80);

  try {
    await setDoc(doc(db, 'loungeProfiles', profile.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `loungeProfiles/${profile.uid}`);
  }
}

export function subscribeLoungeMessages(
  onMessages: (messages: LoungeMessageRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'loungeMessages'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Member'),
            authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
            authorRole: (data.authorRole === 'admin' ? 'admin' : 'vip') as 'admin' | 'vip',
            text: String(data.text || ''),
            sharedTrackTitle: data.sharedTrackTitle ? String(data.sharedTrackTitle) : undefined,
            sharedTrackArtist: data.sharedTrackArtist ? String(data.sharedTrackArtist) : undefined,
            sharedTrackAlbum: data.sharedTrackAlbum ? String(data.sharedTrackAlbum) : undefined,
            sharedTrackCover: data.sharedTrackCover ? String(data.sharedTrackCover) : undefined,
            sharedTrackGenre: data.sharedTrackGenre ? String(data.sharedTrackGenre) : undefined,
            createdAt: String(data.createdAt || new Date().toISOString()),
          };
        })
        .reverse();
      onMessages(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'loungeMessages');
      onError?.(err);
    },
  );
}

export async function sendLoungeMessage(params: {
  authorUid: string;
  authorName: string;
  authorAvatar?: string | null;
  authorRole: 'admin' | 'vip';
  text: string;
  sharedTrack?: {
    title: string;
    artist: string;
    album?: string;
    coverUrl?: string;
    genre?: string;
  } | null;
}): Promise<void> {
  const messageId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const payload: Record<string, unknown> = {
    id: messageId,
    authorUid: params.authorUid,
    authorName: params.authorName.trim().slice(0, 64) || 'Special Consumer',
    authorRole: params.authorRole,
    text: params.text.trim().slice(0, 1000),
    createdAt: new Date().toISOString(),
  };
  if (params.authorAvatar) payload.authorAvatar = params.authorAvatar.slice(0, 600);
  if (params.sharedTrack?.title) {
    payload.sharedTrackTitle = params.sharedTrack.title.slice(0, 180);
    payload.sharedTrackArtist = (params.sharedTrack.artist || 'Unknown Artist').slice(0, 140);
    if (params.sharedTrack.album) payload.sharedTrackAlbum = params.sharedTrack.album.slice(0, 160);
    if (params.sharedTrack.coverUrl) payload.sharedTrackCover = params.sharedTrack.coverUrl.slice(0, 600);
    if (params.sharedTrack.genre) payload.sharedTrackGenre = params.sharedTrack.genre.slice(0, 80);
  }
  await setDoc(doc(db, 'loungeMessages', messageId), payload);
}

export async function deleteLoungeMessage(messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'loungeMessages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `loungeMessages/${messageId}`);
  }
}

