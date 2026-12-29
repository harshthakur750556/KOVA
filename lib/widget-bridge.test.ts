import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidWidgetPayloadJson,
  buildWidgetStateSnapshot,
  getAndroidWidgetPlaybackSnapshot,
  parseWidgetDeepLinkExpand,
  resetAndroidJioSaavnCacheForTests,
  resolveAndroidJioSaavnDirect,
  sanitizeDirectHttpsUrl,
  sanitizeYouTubeVideoId,
  shouldApplyWidgetSyncSnapshot,
  stopAndroidHeadlessPlayback,
  type AndroidWidgetPlaybackSnapshot,
} from './widget-bridge';
import type { Playlist, Track } from './types';
import { getBetaLogEntries } from './beta-logger';

const sampleTracks: Track[] = [
  {
    id: 't1',
    title: 'Midnight Echo',
    artist: 'Luna Ray',
    album: 'Nocturne',
    year: 2026,
    durationSec: 215,
    codec: 'AAC',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 5_000_000,
    coverUrl: 'https://example.com/c1.jpg',
    source: 'backend',
    directFullAudioUrl: 'https://aac.saavncdn.com/123_320.mp4',
    synthPreset: 'solstice',
    addedAt: '2026-12-20T00:00:00.000Z',
    offlineCached: true,
  },
  {
    id: 't2',
    title: 'Dawn Pulse',
    artist: 'Kaito',
    album: 'Horizon',
    year: 2026,
    durationSec: 184,
    codec: 'MP3',
    bitDepth: 16,
    sampleRateKhz: 44.1,
    fileSizeBytes: 4_000_000,
    coverUrl: 'https://example.com/c2.jpg',
    source: 'spotify',
    synthPreset: 'chrome',
    addedAt: '2026-12-21T00:00:00.000Z',
  },
];

const samplePlaylists: Playlist[] = [
  {
    id: 'pl-1',
    name: 'XenoSong',
    description: 'Default set',
    trackIds: ['t1', 't2'],
    isDefaultSet: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
];

test('sanitizeDirectHttpsUrl allows only full https stream URLs and rejects preview clips', () => {
  assert.equal(sanitizeDirectHttpsUrl('https://aac.saavncdn.com/a.mp4'), 'https://aac.saavncdn.com/a.mp4');
  assert.equal(sanitizeDirectHttpsUrl('http://insecure.example/a.mp3'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://p.scdn.co/mp3-preview/abc123?cid=999'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c/0/track.mp3'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/track.m4a'), undefined);
  assert.equal(sanitizeDirectHttpsUrl('https://cdns-preview-9.dzcdn.net/stream/c-9.mp3'), undefined);
});

test('buildWidgetStateSnapshot builds bounded playlist & track snapshots with directUrl overrides', () => {
  const map = new Map<string, string>([['t2', 'https://aac.saavncdn.com/override.mp4']]);
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 42,
    durationSec: 215,
    qualityMode: 'high_320',
    activeLyric: 'Under city lights',
    currentTrack: sampleTracks[0],
    playlists: samplePlaylists,
    allTracks: sampleTracks,
    activePlaylistId: 'pl-1',
    repeatMode: 'one',
    shuffle: true,
    activeSourceLabel: 'JioSaavn HD',
    directUrlMap: map,
    spectrum: [0.2, 0.8, 1.5, -0.3],
  });

  assert.equal(snap.activePlaylistName, 'XenoSong');
  assert.equal(snap.repeatMode, 'one');
  assert.equal(snap.shuffle, true);
  assert.equal(snap.activeSourceLabel, 'JioSaavn HD');
  assert.equal(snap.tracks.length, 2);
  assert.equal(snap.tracks[0].directUrl, 'https://aac.saavncdn.com/123_320.mp4');
  assert.equal(snap.tracks[1].directUrl, 'https://aac.saavncdn.com/override.mp4');
  assert.deepEqual(snap.spectrum, [0.2, 0.8, 1, 0]);
});

test('buildAndroidWidgetPayloadJson emits compact Android-safe queue & playlists JSON', () => {
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 12,
    durationSec: 184,
    qualityMode: 'original',
    activeLyric: '',
    currentTrack: sampleTracks[1],
    playlists: samplePlaylists,
    allTracks: sampleTracks,
    activePlaylistId: 'pl-1',
    spectrum: [],
  });
  const parsed = JSON.parse(buildAndroidWidgetPayloadJson(snap)) as {
    currentIndex: number;
    title: string;
    playlistName: string;
    tracks: Array<{ id: string; title: string }>;
    playlists: Array<{ id: string; name: string; tracks: Array<{ id: string }> }>;
  };
  assert.equal(parsed.currentIndex, 1);
  assert.equal(parsed.title, 'Dawn Pulse');
  assert.equal(parsed.playlistName, 'XenoSong');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.playlists.length, 1);
  assert.equal(parsed.playlists[0].id, 'pl-1');
  assert.equal(parsed.playlists[0].tracks.length, 2);
});

test('parseWidgetDeepLinkExpand detects Android widget deep links and web query params', () => {
  assert.equal(parseWidgetDeepLinkExpand('kova://widget?expand=playlist'), true);
  assert.equal(parseWidgetDeepLinkExpand('?widget=playlist'), true);
  assert.equal(parseWidgetDeepLinkExpand('kova://auth?code=123'), false);
});

test('sanitizeYouTubeVideoId validates 11-char IDs and rejects invalid inputs', () => {
  assert.equal(sanitizeYouTubeVideoId('NEWGwxKKzFU'), 'NEWGwxKKzFU');
  assert.equal(sanitizeYouTubeVideoId('  t3zqFusFXis  '), 't3zqFusFXis');
  assert.equal(sanitizeYouTubeVideoId('too-short'), undefined);
  assert.equal(sanitizeYouTubeVideoId('way_too_long_id'), undefined);
  assert.equal(sanitizeYouTubeVideoId('bad!char$12'), undefined);
  assert.equal(sanitizeYouTubeVideoId(''), undefined);
  assert.equal(sanitizeYouTubeVideoId(null), undefined);
});

test('buildWidgetStateSnapshot and Android payload include valid youtubeVideoId only for matching tracks', () => {
  const tracksWithYt: Track[] = [
    sampleTracks[0],
    { ...sampleTracks[1], youtubeVideoIds: ['XsZZQPKLChY'] },
  ];
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 59,
    durationSec: 215,
    qualityMode: 'original',
    activeLyric: '',
    currentTrack: tracksWithYt[0],
    playlists: samplePlaylists,
    allTracks: tracksWithYt,
    activePlaylistId: 'pl-1',
    currentYouTubeVideoId: 'NEWGwxKKzFU',
    spectrum: [],
  });
  assert.equal(snap.currentTrack?.youtubeVideoId, 'NEWGwxKKzFU');
  assert.equal(snap.tracks[0].youtubeVideoId, 'NEWGwxKKzFU');
  assert.equal(snap.tracks[1].youtubeVideoId, 'XsZZQPKLChY');

  const payload = JSON.parse(buildAndroidWidgetPayloadJson(snap)) as {
    youtubeVideoId: string;
    tracks: Array<{ id: string; youtubeVideoId: string }>;
  };
  assert.equal(payload.youtubeVideoId, 'NEWGwxKKzFU');
  assert.equal(payload.tracks[0].youtubeVideoId, 'NEWGwxKKzFU');
  assert.equal(payload.tracks[1].youtubeVideoId, 'XsZZQPKLChY');

  const invalidSnap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 0,
    durationSec: 215,
    qualityMode: 'original',
    activeLyric: '',
    currentTrack: sampleTracks[0],
    playlists: samplePlaylists,
    allTracks: sampleTracks,
    activePlaylistId: 'pl-1',
    currentYouTubeVideoId: 'invalid-id',
    spectrum: [],
  });
  assert.equal(invalidSnap.currentTrack?.youtubeVideoId, undefined);
  assert.equal(invalidSnap.tracks[0].youtubeVideoId, undefined);
});

test('getAndroidWidgetPlaybackSnapshot parses stoppedOnResume when present', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      KovaAndroidBackground: {
        getWidgetPlaybackSnapshot: () =>
          JSON.stringify({
            playlistId: 'pl-1',
            playlistName: 'XenoSong',
            currentIndex: 1,
            currentTrackId: 't2',
            title: 'Dawn Pulse',
            artist: 'Kaito',
            isPlaying: false,
            headlessActive: false,
            stoppedOnResume: true,
            positionMs: 42_000,
            durationSec: 184,
            updatedAt: 5000,
          }),
      },
    };
    const snap = getAndroidWidgetPlaybackSnapshot();
    assert.ok(snap);
    assert.equal(snap.stoppedOnResume, true);
    assert.equal(snap.headlessActive, false);
    assert.equal(snap.positionSec, 42);
    assert.equal(snap.currentTrackId, 't2');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

function makeAndroidSnap(overrides: Partial<AndroidWidgetPlaybackSnapshot> = {}): AndroidWidgetPlaybackSnapshot {
  return {
    playlistId: 'pl-1',
    playlistName: 'XenoSong',
    currentIndex: 1,
    currentTrackId: 'on-and-on',
    title: 'On & On',
    artist: 'Cartoon',
    album: 'NCS',
    isPlaying: false,
    headlessActive: true,
    positionSec: 60,
    durationSec: 207,
    updatedAt: 10_000,
    ...overrides,
  };
}

test('shouldApplyWidgetSyncSnapshot blocks stale paused/stopped different-track hijacks (ISS-04)', () => {
  // Exact v0.1.26 regression: A Nonsense Christmas failed & skipped to On & On with stale seekSec=60
  const pausedDiff = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({ isPlaying: false, headlessActive: true, positionSec: 60 }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 1_000,
    matchedTrackId: 'on-and-on',
    matchedTrackDurationSec: 207,
  });
  assert.deepEqual(pausedDiff, {
    apply: false,
    switchTrack: false,
    applySeek: false,
    applyPlayState: false,
    takeoverWebView: false,
    reason: 'paused_different_track_ignored',
  });

  const stoppedDiff = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      isPlaying: false,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 60,
    }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 1_000,
    matchedTrackId: 'on-and-on',
    matchedTrackDurationSec: 207,
  });
  assert.deepEqual(stoppedDiff, {
    apply: false,
    switchTrack: false,
    applySeek: false,
    applyPlayState: false,
    takeoverWebView: false,
    reason: 'stopped_different_track_ignored',
  });
});

test('shouldApplyWidgetSyncSnapshot handles active playing, same-track resume, and guard edge cases', () => {
  assert.equal(
    shouldApplyWidgetSyncSnapshot({
      snapshot: null,
      currentTrackId: 't1',
      lastAppPlaybackActionAtMs: 0,
    }).apply,
    false,
  );

  assert.equal(
    shouldApplyWidgetSyncSnapshot({
      snapshot: makeAndroidSnap({ headlessActive: false, stoppedOnResume: false, isPlaying: true }),
      currentTrackId: 't1',
      lastAppPlaybackActionAtMs: 0,
    }).reason,
    'headless_inactive',
  );

  assert.equal(
    shouldApplyWidgetSyncSnapshot({
      snapshot: makeAndroidSnap({ isPlaying: true, updatedAt: 2_000 }),
      currentTrackId: 't1',
      lastAppPlaybackActionAtMs: 1_000,
    }).reason,
    'stale_before_app_action',
  );

  assert.equal(
    shouldApplyWidgetSyncSnapshot({
      snapshot: makeAndroidSnap({ isPlaying: true, currentTrackId: '', title: '' }),
      currentTrackId: 't1',
      lastAppPlaybackActionAtMs: 0,
    }).reason,
    'missing_track_identity',
  );

  assert.equal(
    shouldApplyWidgetSyncSnapshot({
      snapshot: makeAndroidSnap({ isPlaying: true }),
      currentTrackId: 't1',
      lastAppPlaybackActionAtMs: 0,
      matchedTrackId: null,
    }).reason,
    'track_not_found',
  );

  const activePlaying = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({ isPlaying: true, headlessActive: true, positionSec: 42 }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 1_000,
    matchedTrackId: 'on-and-on',
    matchedTrackDurationSec: 207,
  });
  assert.deepEqual(activePlaying, {
    apply: true,
    switchTrack: true,
    applySeek: true,
    applyPlayState: true,
    takeoverWebView: true,
    reason: 'active_headless_playing',
  });

  const stoppedSameTrack = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 'a-nonsense-christmas',
      isPlaying: false,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 92,
      durationSec: 153,
    }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 1_000,
    matchedTrackId: 'a-nonsense-christmas',
    matchedTrackDurationSec: 153,
  });
  assert.deepEqual(stoppedSameTrack, {
    apply: true,
    switchTrack: false,
    applySeek: true,
    applyPlayState: true,
    takeoverWebView: false,
    reason: 'stopped_same_track',
  });

  const stoppedSameZeroPos = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 'a-nonsense-christmas',
      isPlaying: false,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 0,
      durationSec: 153,
    }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 1_000,
    matchedTrackId: 'a-nonsense-christmas',
    matchedTrackDurationSec: 153,
  });
  assert.equal(stoppedSameZeroPos.apply, true);
  assert.equal(stoppedSameZeroPos.applySeek, false);
  assert.equal(stoppedSameZeroPos.applyPlayState, true);

  const outOfRangeSeek = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 't1',
      isPlaying: false,
      headlessActive: true,
      positionSec: 215,
      durationSec: 215,
    }),
    currentTrackId: 't1',
    lastAppPlaybackActionAtMs: 0,
    matchedTrackId: 't1',
    matchedTrackDurationSec: 215,
  });
  assert.equal(outOfRangeSeek.apply, true);
  assert.equal(outOfRangeSeek.applySeek, false);

  const alreadyStoppedPlayingSnap = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      isPlaying: true,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 45,
    }),
    currentTrackId: 'a-nonsense-christmas',
    lastAppPlaybackActionAtMs: 0,
    matchedTrackId: 'on-and-on',
    matchedTrackDurationSec: 207,
  });
  assert.equal(alreadyStoppedPlayingSnap.apply, true);
  assert.equal(alreadyStoppedPlayingSnap.switchTrack, true);
  assert.equal(alreadyStoppedPlayingSnap.takeoverWebView, true);
  assert.equal(alreadyStoppedPlayingSnap.reason, 'stopped_on_resume_playing');

  const alreadyStoppedPausedSameTrack = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      isPlaying: false,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 45,
    }),
    currentTrackId: 'on-and-on',
    lastAppPlaybackActionAtMs: 0,
    matchedTrackId: 'on-and-on',
    matchedTrackDurationSec: 207,
  });
  assert.equal(alreadyStoppedPausedSameTrack.apply, true);
  assert.equal(alreadyStoppedPausedSameTrack.takeoverWebView, false);

  const negativeDurationSeek = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 't1',
      isPlaying: false,
      headlessActive: true,
      positionSec: 99_999,
      durationSec: -10,
    }),
    currentTrackId: 't1',
    lastAppPlaybackActionAtMs: 0,
    matchedTrackId: 't1',
    matchedTrackDurationSec: 120,
  });
  assert.equal(negativeDurationSeek.apply, true);
  assert.equal(negativeDurationSeek.applySeek, false);
});

test('getAndroidWidgetPlaybackSnapshot clamps negative durationSec to zero', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      KovaAndroidBackground: {
        getWidgetPlaybackSnapshot: () =>
          JSON.stringify({
            currentTrackId: 't1',
            title: 'Test',
            isPlaying: false,
            headlessActive: false,
            stoppedOnResume: true,
            positionSec: 10,
            durationSec: -25,
            updatedAt: 5000,
          }),
      },
    };
    const snap = getAndroidWidgetPlaybackSnapshot();
    assert.ok(snap);
    assert.equal(snap.durationSec, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('shouldApplyWidgetSyncSnapshot honors playIntent when stopped on resume while loading a different track', () => {
  const loadingDifferentTrack = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 'track-39',
      title: 'Track 39',
      isPlaying: false,
      playIntent: true,
      headlessActive: false,
      stoppedOnResume: true,
      positionSec: 12,
      updatedAt: 5000,
    }),
    currentTrackId: 'espresso',
    lastAppPlaybackActionAtMs: 4500,
    matchedTrackId: 'track-39',
    matchedTrackDurationSec: 200,
  });
  assert.equal(loadingDifferentTrack.apply, true);
  assert.equal(loadingDifferentTrack.switchTrack, true);
  assert.equal(loadingDifferentTrack.applySeek, true);
  assert.equal(loadingDifferentTrack.applyPlayState, true);
  assert.equal(loadingDifferentTrack.takeoverWebView, true);
  assert.equal(loadingDifferentTrack.reason, 'stopped_on_resume_play_intent');

  const staleBeforeAppAction = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 'track-39',
      isPlaying: false,
      playIntent: true,
      headlessActive: false,
      stoppedOnResume: true,
      updatedAt: 4000,
    }),
    currentTrackId: 'espresso',
    lastAppPlaybackActionAtMs: 4500,
    matchedTrackId: 'track-39',
  });
  assert.equal(staleBeforeAppAction.apply, false);
  assert.equal(staleBeforeAppAction.reason, 'stale_before_app_action');

  const pausedDifferentTrackNoIntent = shouldApplyWidgetSyncSnapshot({
    snapshot: makeAndroidSnap({
      currentTrackId: 'track-39',
      isPlaying: false,
      playIntent: false,
      headlessActive: false,
      stoppedOnResume: true,
      updatedAt: 6000,
    }),
    currentTrackId: 'espresso',
    lastAppPlaybackActionAtMs: 4500,
    matchedTrackId: 'track-39',
  });
  assert.equal(pausedDifferentTrackNoIntent.apply, false);
  assert.equal(pausedDifferentTrackNoIntent.reason, 'stopped_different_track_ignored');
});

test('getAndroidWidgetPlaybackSnapshot parses playIntent boolean', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      KovaAndroidBackground: {
        getWidgetPlaybackSnapshot: () =>
          JSON.stringify({
            currentTrackId: 'track-39',
            title: 'Track 39',
            isPlaying: false,
            playIntent: true,
            headlessActive: false,
            stoppedOnResume: true,
            positionSec: 12.5,
            durationSec: 180,
            updatedAt: 9000,
          }),
      },
    };
    const snap = getAndroidWidgetPlaybackSnapshot();
    assert.ok(snap);
    assert.equal(snap.isPlaying, false);
    assert.equal(snap.playIntent, true);
    assert.equal(snap.stoppedOnResume, true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

function withMockSaavnWindow(
  bridge: Record<string, unknown>,
  fn: (target: EventTarget) => Promise<void> | void,
) {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: {
      ...bridge,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    },
  });
  const restore = () => {
    resetAndroidJioSaavnCacheForTests();
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'window', prevDescriptor);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  };
  try {
    const out = fn(target);
    if (out && typeof (out as Promise<void>).finally === 'function') {
      return (out as Promise<void>).finally(restore);
    }
    restore();
    return undefined;
  } catch (err) {
    restore();
    throw err;
  }
}

test('resolveAndroidJioSaavnDirect caches hits with normalized keys and supports bypassCache', async () => {
  resetAndroidJioSaavnCacheForTests();
  let calls = 0;
  const seenTitles: string[] = [];
  await withMockSaavnWindow(
    {
      KovaAndroidBackground: {
        resolveJioSaavnDirectAsync: (
          title: string,
          _artist: string,
          _durationSec: number,
          _quality: string,
          requestId: string,
        ) => {
          calls += 1;
          seenTitles.push(title);
          queueMicrotask(() => {
            (globalThis as unknown as { window: EventTarget }).window.dispatchEvent(
              new CustomEvent('kova-android-saavn-result', {
                detail: {
                  requestId,
                  ok: true,
                  url: `https://aac.saavncdn.com/hit_${calls}_320.mp4`,
                  durationSec: 201,
                  bitrateTag: '320K',
                },
              }),
            );
          });
        },
      },
    },
    async () => {
      const first = await resolveAndroidJioSaavnDirect({
        title: 'Cruel Summer - From "Movie" Soundtrack',
        artist: 'Taylor Swift, Jack Antonoff',
        durationSec: 178,
        quality: 'original',
      });
      // Normalized key: cleaned title, primary artist, duration rounded to nearest 5s (178 & 180 -> 180)
      const second = await resolveAndroidJioSaavnDirect({
        title: 'cruel summer',
        artist: 'Taylor Swift',
        durationSec: 180,
        quality: 'original',
      });
      assert.equal(calls, 1);
      assert.equal(seenTitles[0], 'Cruel Summer');
      assert.deepEqual(second, first);

      const refreshed = await resolveAndroidJioSaavnDirect({
        title: 'Cruel Summer',
        artist: 'Taylor Swift',
        durationSec: 180,
        quality: 'original',
        bypassCache: true,
      });
      assert.equal(calls, 2);
      assert.equal(refreshed?.url, 'https://aac.saavncdn.com/hit_2_320.mp4');
    },
  );
});

test('resolveAndroidJioSaavnDirect deduplicates concurrent in-flight requests and caches misses until TTL expiry', async () => {
  resetAndroidJioSaavnCacheForTests();
  const realDateNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  let calls = 0;
  const pendingRequestIds: string[] = [];

  try {
    await withMockSaavnWindow(
      {
        KovaAndroidBackground: {
          resolveJioSaavnDirectAsync: (
            _title: string,
            _artist: string,
            _durationSec: number,
            _quality: string,
            requestId: string,
          ) => {
            calls += 1;
            pendingRequestIds.push(requestId);
          },
        },
      },
      async (target) => {
        // Two concurrent calls share one native call
        const p1 = resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        const p2 = resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        assert.equal(calls, 1);
        target.dispatchEvent(
          new CustomEvent('kova-android-saavn-result', {
            detail: { requestId: pendingRequestIds[0], ok: false },
          }),
        );
        const [r1, r2] = await Promise.all([p1, p2]);
        assert.equal(r1, null);
        assert.equal(r2, null);

        // Within 90s miss TTL -> cached null, no new native call
        now += 45_000;
        const cachedMiss = await resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        assert.equal(cachedMiss, null);
        assert.equal(calls, 1);

        // Past 90s miss TTL -> re-queries native bridge and caches hit for 15 min
        now += 50_000;
        const p3 = resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        assert.equal(calls, 2);
        target.dispatchEvent(
          new CustomEvent('kova-android-saavn-result', {
            detail: {
              requestId: pendingRequestIds[1],
              ok: true,
              url: 'https://aac.saavncdn.com/brother_320.mp4',
              durationSec: 205,
              bitrateTag: '320K',
            },
          }),
        );
        assert.equal((await p3)?.url, 'https://aac.saavncdn.com/brother_320.mp4');

        // Within 15m hit TTL -> cached hit
        now += 10 * 60_000;
        const cachedHit = await resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        assert.equal(cachedHit?.url, 'https://aac.saavncdn.com/brother_320.mp4');
        assert.equal(calls, 2);

        // Past 15m hit TTL -> re-queries native bridge
        now += 6 * 60_000;
        const p4 = resolveAndroidJioSaavnDirect({
          title: 'Brother (Acoustic)',
          artist: 'Kodaline',
          durationSec: 205,
        });
        assert.equal(calls, 3);
        target.dispatchEvent(
          new CustomEvent('kova-android-saavn-result', {
            detail: {
              requestId: pendingRequestIds[2],
              ok: true,
              url: 'https://aac.saavncdn.com/brother_fresh_320.mp4',
              durationSec: 205,
              bitrateTag: '320K',
            },
          }),
        );
        assert.equal((await p4)?.url, 'https://aac.saavncdn.com/brother_fresh_320.mp4');
      },
    );
  } finally {
    Date.now = realDateNow;
  }
});

test('stopAndroidHeadlessPlayback suppresses log when native returns false and logs for true or undefined', () => {
  const countStopLogs = () =>
    getBetaLogEntries().filter(
      (entry) => entry.category === 'WIDGET' && entry.event === 'stop_android_headless_playback',
    ).length;

  const baseCount = countStopLogs();

  withMockSaavnWindow(
    {
      KovaAndroidBackground: {
        stopHeadlessPlayback: () => false,
      },
    },
    () => {
      assert.equal(stopAndroidHeadlessPlayback(), false);
    },
  );
  assert.equal(countStopLogs(), baseCount);

  withMockSaavnWindow(
    {
      KovaAndroidBackground: {
        stopHeadlessPlayback: () => true,
      },
    },
    () => {
      assert.equal(stopAndroidHeadlessPlayback(), true);
    },
  );
  assert.equal(countStopLogs(), baseCount + 1);

  withMockSaavnWindow(
    {
      KovaAndroidBackground: {
        stopHeadlessPlayback: () => undefined,
      },
    },
    () => {
      assert.equal(stopAndroidHeadlessPlayback(), true);
    },
  );
  assert.equal(countStopLogs(), baseCount + 2);
});

test('widget snapshot and Android payload preserve full 203-track queue beyond old 80-track cap', () => {
  const manyTracks: Track[] = Array.from({ length: 203 }, (_, i) => ({
    ...sampleTracks[0],
    id: `trk-${i + 1}`,
    title: `Song ${i + 1}`,
    artist: `Artist ${i + 1}`,
    directFullAudioUrl: undefined,
  }));
  const largePl: Playlist = {
    ...samplePlaylists[0],
    id: 'pl-large',
    name: 'Large Set',
    trackIds: manyTracks.map((t) => t.id),
  };
  const snap = buildWidgetStateSnapshot({
    theme: 'dark',
    isPlaying: true,
    isBuffering: false,
    currentTimeSec: 15,
    durationSec: 215,
    qualityMode: 'original',
    activeLyric: '',
    currentTrack: manyTracks[80],
    playlists: [largePl],
    allTracks: manyTracks,
    activePlaylistId: 'pl-large',
    spectrum: [],
  });
  assert.equal(snap.tracks.length, 203);
  assert.equal(snap.tracks[0].id, 'trk-1');
  assert.equal(snap.tracks[80].id, 'trk-81');
  assert.equal(snap.tracks[202].id, 'trk-203');

  const payload = JSON.parse(buildAndroidWidgetPayloadJson(snap, manyTracks)) as {
    currentIndex: number;
    tracks: Array<{ id: string }>;
    playlists: Array<{ id: string; tracks: Array<{ id: string }> }>;
  };
  assert.equal(payload.currentIndex, 80);
  assert.equal(payload.tracks.length, 203);
  assert.equal(payload.tracks[80].id, 'trk-81');
  assert.equal(payload.tracks[202].id, 'trk-203');
  assert.equal(payload.playlists[0].tracks.length, 203);
});
