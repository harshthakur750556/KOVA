import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdmin,
  canAccessChosenSpace,
  CHOSEN_ONLINE_WINDOW_MS,
  computeAdminAnalytics,
  deriveChosenMemberStatus,
  DIRECTORY_ONLINE_WINDOW_MS,
  emailToDocKey,
  isCreatorAccount,
  resolveEffectiveRole,
  searchChosenOnlineMembers,
  searchOnlineMembers,
  type ActivityLogRecord,
  type ChosenMemberRecord,
  type OnlineDirectoryRecord,
  type PresenceRecord,
} from './rbac';

describe('rbac, Chosen Ones space & online member directory', () => {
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
    assert.equal(canAccessChosenSpace(legacyNonCreator), true);
  });

  it('enforces strict role gates for Admin Console and Chosen Ones Settings Space', () => {
    const regular = resolveEffectiveRole({ email: 'fan@example.com', emailVerified: true });
    const chosen = resolveEffectiveRole({ email: 'chosen@example.com', emailVerified: true, inviteRole: 'vip' });
    const creator = resolveEffectiveRole({ email: 'harshthakur750556@gmail.com', emailVerified: true });

    assert.equal(regular, 'user');
    assert.equal(canAccessAdmin(regular), false);
    assert.equal(canAccessChosenSpace(regular), false);

    assert.equal(chosen, 'vip');
    assert.equal(canAccessAdmin(chosen), false);
    assert.equal(canAccessChosenSpace(chosen), true);

    assert.equal(creator, 'admin');
    assert.equal(canAccessAdmin(creator), true);
    assert.equal(canAccessChosenSpace(creator), true);
  });

  it('derives truthful Chosen One member status and expires stale online flags', () => {
    const nowMs = Date.parse('2026-12-09T18:00:00Z');
    const freshListening: ChosenMemberRecord = {
      uid: 'u1',
      displayName: 'Aria',
      badge: 'Chosen One',
      statusText: 'Late night synth session',
      currentSection: 'Discover',
      currentlyPlayingTitle: 'Blinding Lights',
      currentlyPlayingArtist: 'The Weeknd',
      totalMinutes: 42,
      totalPlays: 12,
      isOnline: true,
      updatedAt: new Date(nowMs - 20_000).toISOString(),
    };
    const staleProfile: ChosenMemberRecord = {
      ...freshListening,
      uid: 'u2',
      updatedAt: new Date(nowMs - CHOSEN_ONLINE_WINDOW_MS - 30_000).toISOString(),
    };
    const idleOnline: ChosenMemberRecord = {
      ...freshListening,
      uid: 'u3',
      currentSection: 'Library',
      currentlyPlayingTitle: '',
      currentlyPlayingArtist: '',
    };

    const s1 = deriveChosenMemberStatus(freshListening, nowMs);
    assert.equal(s1.state, 'listening');
    assert.equal(s1.isOnline, true);
    assert.equal(s1.activeTrack?.title, 'Blinding Lights');
    assert.match(s1.activityLabel, /Listening to Blinding Lights/);

    const s2 = deriveChosenMemberStatus(staleProfile, nowMs);
    assert.equal(s2.state, 'offline');
    assert.equal(s2.isOnline, false);
    assert.equal(s2.activeTrack, null);

    const s3 = deriveChosenMemberStatus(idleOnline, nowMs);
    assert.equal(s3.state, 'online');
    assert.equal(s3.isListening, false);
    assert.equal(s3.activeTrack, null);
    assert.equal(s3.activityLabel, 'Browsing Library');
  });

  it('searches and deduplicates live online members while filtering out stale sessions', () => {
    const nowMs = Date.parse('2026-12-09T18:00:00Z');
    const records: OnlineDirectoryRecord[] = [
      {
        sessionId: 's-aria-1',
        uid: 'u-aria',
        displayName: 'Aria Nova',
        roleBadge: 'Chosen One',
        status: 'browsing',
        currentSection: 'Settings',
        lastSeenAt: new Date(nowMs - 10_000).toISOString(),
        updatedAt: new Date(nowMs - 10_000).toISOString(),
      },
      {
        sessionId: 's-aria-2',
        uid: 'u-aria',
        displayName: 'Aria Nova',
        roleBadge: 'Chosen One',
        status: 'listening',
        currentSection: 'Discover',
        trackTitle: 'Starboy',
        trackArtist: 'The Weeknd',
        lastSeenAt: new Date(nowMs - 15_000).toISOString(),
        updatedAt: new Date(nowMs - 15_000).toISOString(),
      },
      {
        sessionId: 's-leo',
        uid: 'u-leo',
        displayName: 'Leo Vance',
        roleBadge: 'Member',
        status: 'listening',
        trackTitle: 'Midnight City',
        trackArtist: 'M83',
        lastSeenAt: new Date(nowMs - 30_000).toISOString(),
        updatedAt: new Date(nowMs - 30_000).toISOString(),
      },
      {
        sessionId: 's-guest-anon',
        displayName: 'Guest Listener',
        roleBadge: 'Guest',
        status: 'browsing',
        currentSection: 'Discover',
        lastSeenAt: new Date(nowMs - 20_000).toISOString(),
        updatedAt: new Date(nowMs - 20_000).toISOString(),
      },
      {
        sessionId: 's-stale',
        uid: 'u-stale',
        displayName: 'Ghost Listener',
        roleBadge: 'Member',
        status: 'listening',
        trackTitle: 'Old Song',
        lastSeenAt: new Date(nowMs - DIRECTORY_ONLINE_WINDOW_MS - 10_000).toISOString(),
        updatedAt: new Date(nowMs - DIRECTORY_ONLINE_WINDOW_MS - 10_000).toISOString(),
      },
    ];

    const allOnline = searchOnlineMembers(records, '', nowMs);
    assert.equal(allOnline.length, 3);
    // Multi-tab deduplication prefers the active listening session for Aria
    const aria = allOnline.find((r) => r.uid === 'u-aria');
    assert.equal(aria?.status, 'listening');
    assert.equal(aria?.trackTitle, 'Starboy');

    const byName = searchOnlineMembers(records, 'leo', nowMs);
    assert.equal(byName.length, 1);
    assert.equal(byName[0].displayName, 'Leo Vance');

    const bySong = searchOnlineMembers(records, 'starboy', nowMs);
    assert.equal(bySong.length, 1);
    assert.equal(bySong[0].uid, 'u-aria');

    const byGuest = searchOnlineMembers(records, 'guest', nowMs);
    assert.equal(byGuest.length, 1);
    assert.equal(byGuest[0].roleBadge, 'Guest');
  });

  it('filters live Chosen Ones strictly to online circle members and sorts listeners first', () => {
    const nowMs = Date.parse('2026-12-09T18:00:00Z');
    const chosen: ChosenMemberRecord[] = [
      {
        uid: 'u-browsing',
        displayName: 'Mina',
        badge: 'Chosen One',
        statusText: 'Exploring catalog',
        currentSection: 'Discover',
        totalMinutes: 30,
        isOnline: true,
        updatedAt: new Date(nowMs - 10_000).toISOString(),
      },
      {
        uid: 'u-listening',
        displayName: 'Harsh',
        badge: 'Creator',
        statusText: 'Mastering',
        currentSection: 'Home',
        currentlyPlayingTitle: 'Blinding Lights',
        currentlyPlayingArtist: 'The Weeknd',
        totalMinutes: 120,
        isOnline: true,
        updatedAt: new Date(nowMs - 25_000).toISOString(),
      },
      {
        uid: 'u-offline',
        displayName: 'Kai',
        badge: 'Chosen One',
        statusText: 'Away',
        totalMinutes: 15,
        isOnline: true,
        updatedAt: new Date(nowMs - CHOSEN_ONLINE_WINDOW_MS - 30_000).toISOString(),
      },
    ];

    const onlineOnly = searchChosenOnlineMembers(chosen, '', nowMs);
    assert.equal(onlineOnly.length, 2);
    assert.equal(onlineOnly[0].uid, 'u-listening');
    assert.equal(onlineOnly[1].uid, 'u-browsing');

    const byTrack = searchChosenOnlineMembers(chosen, 'blinding', nowMs);
    assert.equal(byTrack.length, 1);
    assert.equal(byTrack[0].uid, 'u-listening');

    const offlineQuery = searchChosenOnlineMembers(chosen, 'kai', nowMs);
    assert.equal(offlineQuery.length, 0);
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
