export type UserRole = 'admin' | 'vip' | 'user';

export const PRIMARY_ADMIN_EMAIL = 'harshthakur750556@gmail.com';

export interface RoleRecord {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  grantedByUid: string;
  grantedAt: string;
  updatedAt: string;
}

export interface VipInviteRecord {
  id: string;
  email: string;
  note?: string;
  role: 'vip';
  grantedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface PresenceRecord {
  sessionId: string;
  uid?: string;
  displayName: string;
  status: 'listening' | 'browsing';
  trackTitle?: string;
  trackArtist?: string;
  trackAlbum?: string;
  trackCoverUrl?: string;
  genre?: string;
  dayKey: string;
  hourUtc: number;
  lastSeenAt: string;
  updatedAt: string;
}

export interface ActivityLogRecord {
  id: string;
  type: 'visit' | 'play';
  sessionId: string;
  uid?: string;
  displayName: string;
  trackTitle?: string;
  trackArtist?: string;
  genre?: string;
  dayKey: string;
  hourUtc: number;
  createdAt: string;
}

export interface LoungeProfileRecord {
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
  updatedAt: string;
}

export interface LoungeMessageRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatar?: string;
  authorRole: 'admin' | 'vip';
  text: string;
  sharedTrackTitle?: string;
  sharedTrackArtist?: string;
  sharedTrackAlbum?: string;
  sharedTrackCover?: string;
  sharedTrackGenre?: string;
  createdAt: string;
}

export interface AdminAnalyticsSummary {
  activeUsersCount: number;
  liveListenersCount: number;
  totalVisitors7d: number;
  totalPlays7d: number;
  dailyTrends: Array<{ dayKey: string; label: string; visitors: number; plays: number }>;
  liveListening: PresenceRecord[];
  topSongs: Array<{ title: string; artist: string; plays: number }>;
  topGenres: Array<{ genre: string; count: number; sharePct: number }>;
  peakHours: Array<{ hour: number; label: string; count: number }>;
}

const SIMPLE_EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string | null | undefined): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidEmailAddress(email: string | null | undefined): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 5 && norm.length <= 160 && SIMPLE_EMAIL_RX.test(norm);
}

/**
 * Deterministic Firestore-safe document ID derived from an email address.
 * Matches Firestore rules regex `^[a-zA-Z0-9_\-]+$` and mirrors CEL `.lower().replace('[^a-z0-9]', '_')`.
 */
export function emailToDocKey(email: string): string {
  return normalizeEmail(email).replace(/[^a-z0-9]/g, '_').slice(0, 120);
}

export function isPrimaryAdminEmail(email: string | null | undefined, emailVerified: boolean): boolean {
  return Boolean(emailVerified) && normalizeEmail(email) === PRIMARY_ADMIN_EMAIL;
}

export function isCreatorAccount(email: string | null | undefined, emailVerified: boolean): boolean {
  return isPrimaryAdminEmail(email, emailVerified);
}

/**
 * Resolves the effective RBAC role.
 * Admin Console access ('admin') is strictly restricted to the verified creator account.
 * Non-creator accounts can hold at most 'vip' (even if a legacy 'admin' role/invite doc existed).
 */
export function resolveEffectiveRole(params: {
  email?: string | null;
  emailVerified?: boolean;
  uidRole?: string | null;
  inviteRole?: string | null;
}): UserRole {
  if (isPrimaryAdminEmail(params.email, Boolean(params.emailVerified))) {
    return 'admin';
  }
  if (
    params.uidRole === 'vip' ||
    params.inviteRole === 'vip' ||
    params.uidRole === 'admin' ||
    params.inviteRole === 'admin'
  ) {
    return 'vip';
  }
  return 'user';
}

export function canAccessAdmin(role: UserRole): boolean {
  return role === 'admin';
}

export function canAccessVipLounge(role: UserRole): boolean {
  return role === 'admin' || role === 'vip';
}

export const LOUNGE_ONLINE_WINDOW_MS = 2 * 60 * 1000;

export interface DerivedLoungeMemberStatus {
  state: 'listening' | 'online' | 'offline';
  isOnline: boolean;
  isListening: boolean;
  lastSeenLabel: string;
  activeTrack: {
    title: string;
    artist: string;
    coverUrl?: string;
    genre?: string;
  } | null;
}

export function formatRelativeLastSeen(iso: string | null | undefined, nowMs: number = Date.now()): string {
  const ts = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ts)) return 'Offline';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86_400)}d ago`;
}

/**
 * Derives truthful live status for a VIP Lounge member from heartbeat freshness
 * and actual playback state — never fabricating status text or stale "listening" flags.
 */
export function deriveLoungeMemberStatus(
  profile: LoungeProfileRecord,
  nowMs: number = Date.now(),
): DerivedLoungeMemberStatus {
  const updatedMs = Date.parse(profile.updatedAt || '');
  const isFresh = Number.isFinite(updatedMs) && nowMs - updatedMs <= LOUNGE_ONLINE_WINDOW_MS;
  const isOnline = Boolean(profile.isOnline) && isFresh;
  const title = (profile.currentlyPlayingTitle || '').trim();
  const artist = (profile.currentlyPlayingArtist || '').trim();
  const isListening = isOnline && title.length > 0;

  return {
    state: isListening ? 'listening' : isOnline ? 'online' : 'offline',
    isOnline,
    isListening,
    lastSeenLabel: isOnline ? 'Active now' : `Last seen ${formatRelativeLastSeen(profile.updatedAt, nowMs)}`,
    activeTrack: isListening
      ? {
          title,
          artist: artist || 'Unknown Artist',
          coverUrl: profile.currentlyPlayingCover,
          genre: profile.currentlyPlayingGenre,
        }
      : null,
  };
}

export function formatUtcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function computeAdminAnalytics(params: {
  presence: PresenceRecord[];
  logs: ActivityLogRecord[];
  nowMs?: number;
}): AdminAnalyticsSummary {
  const nowMs = params.nowMs ?? Date.now();
  const activeCutoffMs = nowMs - 5 * 60 * 1000;

  const activePresence = params.presence
    .filter((p) => {
      const ts = Date.parse(p.lastSeenAt || p.updatedAt);
      return Number.isFinite(ts) && ts >= activeCutoffMs;
    })
    .sort((a, b) => Date.parse(b.lastSeenAt || b.updatedAt) - Date.parse(a.lastSeenAt || a.updatedAt));

  const liveListening = activePresence.filter((p) => p.status === 'listening' && Boolean(p.trackTitle));

  const dayBuckets: Array<{ dayKey: string; label: string; sessionSet: Set<string>; plays: number }> = [];
  const dayMap = new Map<string, (typeof dayBuckets)[number]>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowMs - i * 86_400_000);
    const key = formatUtcDayKey(d);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const entry = { dayKey: key, label, sessionSet: new Set<string>(), plays: 0 };
    dayBuckets.push(entry);
    dayMap.set(key, entry);
  }

  const uniqueVisitors7d = new Set<string>();
  let totalPlays7d = 0;
  const songCounts = new Map<string, { title: string; artist: string; plays: number }>();
  const genreCounts = new Map<string, number>();
  const hourCounts = Array.from({ length: 24 }, () => 0);

  for (const log of params.logs) {
    const bucket = dayMap.get(log.dayKey);
    if (bucket) {
      const visitorId = log.uid || log.sessionId;
      bucket.sessionSet.add(visitorId);
      uniqueVisitors7d.add(visitorId);
      if (log.type === 'play') {
        bucket.plays += 1;
        totalPlays7d += 1;
      }
    }

    if (Number.isInteger(log.hourUtc) && log.hourUtc >= 0 && log.hourUtc <= 23) {
      hourCounts[log.hourUtc] += 1;
    }

    if (log.type === 'play' && log.trackTitle) {
      const artist = log.trackArtist || 'Unknown Artist';
      const songKey = `${log.trackTitle.toLowerCase()}::${artist.toLowerCase()}`;
      const existing = songCounts.get(songKey);
      if (existing) {
        existing.plays += 1;
      } else {
        songCounts.set(songKey, { title: log.trackTitle, artist, plays: 1 });
      }
      if (log.genre) {
        genreCounts.set(log.genre, (genreCounts.get(log.genre) || 0) + 1);
      }
    }
  }

  for (const p of activePresence) {
    const visitorId = p.uid || p.sessionId;
    const todayBucket = dayMap.get(p.dayKey);
    if (todayBucket) {
      todayBucket.sessionSet.add(visitorId);
      uniqueVisitors7d.add(visitorId);
    }
  }

  const topSongs = Array.from(songCounts.values())
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 8);

  const totalGenrePlays = Array.from(genreCounts.values()).reduce((sum, n) => sum + n, 0);
  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([genre, count]) => ({
      genre,
      count,
      sharePct: totalGenrePlays > 0 ? Math.round((count / totalGenrePlays) * 100) : 0,
    }));

  const peakHours = hourCounts.map((count, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    count,
  }));

  return {
    activeUsersCount: activePresence.length,
    liveListenersCount: liveListening.length,
    totalVisitors7d: uniqueVisitors7d.size,
    totalPlays7d,
    dailyTrends: dayBuckets.map((b) => ({
      dayKey: b.dayKey,
      label: b.label,
      visitors: b.sessionSet.size,
      plays: b.plays,
    })),
    liveListening: liveListening.slice(0, 20),
    topSongs,
    topGenres,
    peakHours,
  };
}
