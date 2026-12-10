import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdmin,
  canAccessVipLounge,
  computeAdminAnalytics,
  deriveLoungeMemberStatus,
  emailToDocKey,
  isCreatorAccount,
  LOUNGE_ONLINE_WINDOW_MS,
  resolveEffectiveRole,
  type ActivityLogRecord,
  type LoungeProfileRecord,
  type PresenceRecord,
} from './rbac';

describe('rbac & admin analytics', () => {
  it('verifies primary admin strictly requires emailVerified === true and restricts admin strictly to creator', () => {
    assert.equal(
      resolveEffectiveRole({ email: 'harshthakur750556@gmail.com', emailVerified: false }),
      'user',
    );
    assert.equal(
      resolveEffectiveRole({ email: 'harshthakur750556@gmail.com', emailVerified: true }),
      'admin',
    );
    assert.equal(
      resolveEffectiveRole({ email: 'HARSHTHAKUR750556@GMAIL.COM', emailVerified: true }),
      'admin',
    );
    assert.equal(isCreatorAccount('harshthakur750556@gmail.com', true), true);
    assert.equal(isCreatorAccount('other@example.com', true), false);

    // Non-creator accounts can NEVER obtain admin role even if a legacy admin doc existed
    const legacyNonCreator = resolveEffectiveRole({
      email: 'friend@example.com',
      emailVerified: true,
      uidRole: 'admin',
      inviteRole: 'admin',
    });
    assert.equal(legacyNonCreator, 'vip');
    assert.equal(canAccessAdmin(legacyNonCreator), false);
    assert.equal(canAccessVipLounge(legacyNonCreator), true);
  });

  it('enforces strict role gates for Admin Console and VIP Lounge', () => {
    const regular = resolveEffectiveRole({ email: 'fan@example.com', emailVerified: true });
    const vip = resolveEffectiveRole({ email: 'vip@example.com', emailVerified: true, inviteRole: 'vip' });
    const admin = resolveEffectiveRole({ email: 'harshthakur750556@gmail.com', emailVerified: true });

    assert.equal(regular, 'user');
    assert.equal(canAccessAdmin(regular), false);
    assert.equal(canAccessVipLounge(regular), false);

    assert.equal(vip, 'vip');
    assert.equal(canAccessAdmin(vip), false);
    assert.equal(canAccessVipLounge(vip), true);

    assert.equal(admin, 'admin');
    assert.equal(canAccessAdmin(admin), true);
    assert.equal(canAccessVipLounge(admin), true);
  });

  it('derives truthful VIP Lounge member status and expires stale online flags', () => {
    const nowMs = Date.parse('2026-12-09T18:00:00Z');
    const freshListening: LoungeProfileRecord = {
      uid: 'u1',
      displayName: 'Aria',
      badge: 'VIP Member',
      statusText: '',
      currentlyPlayingTitle: 'Blinding Lights',
      currentlyPlayingArtist: 'The Weeknd',
      totalMinutes: 42,
      isOnline: true,
      updatedAt: new Date(nowMs - 20_000).toISOString(),
    };
    const staleProfile: LoungeProfileRecord = {
      ...freshListening,
      uid: 'u2',
      updatedAt: new Date(nowMs - LOUNGE_ONLINE_WINDOW_MS - 30_000).toISOString(),
    };
    const idleOnline: LoungeProfileRecord = {
      ...freshListening,
      uid: 'u3',
      currentlyPlayingTitle: '',
      currentlyPlayingArtist: '',
    };

    const s1 = deriveLoungeMemberStatus(freshListening, nowMs);
    assert.equal(s1.state, 'listening');
    assert.equal(s1.isOnline, true);
    assert.equal(s1.activeTrack?.title, 'Blinding Lights');

    const s2 = deriveLoungeMemberStatus(staleProfile, nowMs);
    assert.equal(s2.state, 'offline');
    assert.equal(s2.isOnline, false);
    assert.equal(s2.activeTrack, null);

    const s3 = deriveLoungeMemberStatus(idleOnline, nowMs);
    assert.equal(s3.state, 'online');
    assert.equal(s3.isListening, false);
    assert.equal(s3.activeTrack, null);
  });

  it('produces Firestore-safe document keys from emails', () => {
    const key = emailToDocKey('Special.User+1@Example.com');
    assert.equal(key, 'special_user_1_example_com');
    assert.match(key, /^[a-zA-Z0-9_\-]+$/);
  });

  it('computes active users, live listeners, top songs, genres, and 7-day trends accurately', () => {
    const nowMs = Date.parse('2026-12-09T18:00:00Z');
    const presence: PresenceRecord[] = [
      {
        sessionId: 's1',
        uid: 'u1',
        displayName: 'Aria',
        status: 'listening',
        trackTitle: 'Starboy',
        trackArtist: 'The Weeknd',
        genre: 'Synth-Pop',
        dayKey: '2026-12-09',
        hourUtc: 18,
        lastSeenAt: '2026-12-09T17:58:00Z',
        updatedAt: '2026-12-09T17:58:00Z',
      },
      {
        sessionId: 's2',
        displayName: 'Guest',
        status: 'browsing',
        dayKey: '2026-12-09',
        hourUtc: 18,
        lastSeenAt: '2026-12-09T17:59:00Z',
        updatedAt: '2026-12-09T17:59:00Z',
      },
      {
        sessionId: 's3-stale',
        displayName: 'Old Session',
        status: 'listening',
        trackTitle: 'Expired Track',
        trackArtist: 'Someone',
        dayKey: '2026-12-09',
        hourUtc: 10,
        lastSeenAt: '2026-12-09T10:00:00Z',
        updatedAt: '2026-12-09T10:00:00Z',
      },
    ];

    const logs: ActivityLogRecord[] = [
      {
        id: 'l1',
        type: 'play',
        sessionId: 's1',
        uid: 'u1',
        displayName: 'Aria',
        trackTitle: 'Starboy',
        trackArtist: 'The Weeknd',
        genre: 'Synth-Pop',
        dayKey: '2026-12-09',
        hourUtc: 18,
        createdAt: '2026-12-09T17:55:00Z',
      },
      {
        id: 'l2',
        type: 'play',
        sessionId: 's4',
        displayName: 'Leo',
        trackTitle: 'Starboy',
        trackArtist: 'The Weeknd',
        genre: 'Synth-Pop',
        dayKey: '2026-12-08',
        hourUtc: 18,
        createdAt: '2026-12-08T18:10:00Z',
      },
      {
        id: 'l3',
        type: 'visit',
        sessionId: 's2',
        displayName: 'Guest',
        dayKey: '2026-12-09',
        hourUtc: 17,
        createdAt: '2026-12-09T17:40:00Z',
      },
    ];

    const summary = computeAdminAnalytics({ presence, logs, nowMs });
    assert.equal(summary.activeUsersCount, 2);
    assert.equal(summary.liveListenersCount, 1);
    assert.equal(summary.totalPlays7d, 2);
    assert.equal(summary.totalVisitors7d, 3);
    assert.equal(summary.dailyTrends.length, 7);
    assert.equal(summary.topSongs[0].title, 'Starboy');
    assert.equal(summary.topSongs[0].plays, 2);
    assert.equal(summary.topGenres[0].genre, 'Synth-Pop');
    assert.equal(summary.peakHours[18].count, 2);
  });
});
