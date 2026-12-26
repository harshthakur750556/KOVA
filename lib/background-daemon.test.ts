import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KovaBackgroundDaemon,
  shouldAutoRecoverBackgroundPause,
  shouldUseSilentKeepAliveAudio,
} from './background-daemon';
import type { Track } from './types';

interface SyncCall {
  enabled: boolean;
  isPlaying: boolean;
  trackId: string;
  title: string;
  streamUrl: string;
  positionMs: number;
}

const trackA: Track = {
  id: 'track-a',
  title: 'A Nonsense Christmas',
  artist: 'Sabrina Carpenter',
  album: 'Fruitcake',
  year: 2023,
  durationSec: 153,
  codec: 'AAC',
  bitDepth: 16,
  sampleRateKhz: 44.1,
  fileSizeBytes: 3_000_000,
  coverUrl: 'https://example.com/a.jpg',
  source: 'spotify',
  synthPreset: 'solstice',
  addedAt: '2026-12-20T00:00:00.000Z',
};

const trackB: Track = {
  id: 'track-b',
  title: 'On & On',
  artist: 'Cartoon',
  album: 'NCS',
  year: 2015,
  durationSec: 207,
  codec: 'AAC',
  bitDepth: 16,
  sampleRateKhz: 44.1,
  fileSizeBytes: 4_000_000,
  coverUrl: 'https://example.com/b.jpg',
  source: 'spotify',
  synthPreset: 'chrome',
  addedAt: '2026-12-21T00:00:00.000Z',
};

function withDaemonTestEnv(
  run: (ctx: {
    syncCalls: SyncCall[];
    pendingTimers: Map<number, { fn: () => void; delay: number }>;
    flushTimerByDelay: (delay: number) => void;
    setVisibility: (state: 'visible' | 'hidden') => void;
  }) => Promise<void> | void,
): Promise<void> {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevDocument = g.document;
  const prevNavigator = g.navigator;
  const prevSetTimeout = globalThis.setTimeout;
  const prevClearTimeout = globalThis.clearTimeout;

  const syncCalls: SyncCall[] = [];
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();
  const pendingTimers = new Map<number, { fn: () => void; delay: number }>();
  let nextTimerId = 1;

  const docMock = {
    visibilityState: 'visible' as 'visible' | 'hidden',
    addEventListener: (type: string, fn: () => void) => {
      let set = docListeners.get(type);
      if (!set) {
        set = new Set();
        docListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      docListeners.get(type)?.delete(fn);
    },
  };

  const winMock = {
    KovaAndroidBackground: {
      syncPlaybackWithStream: (
        enabled: boolean,
        isPlaying: boolean,
        trackId: string,
        title: string,
        _artist: string,
        _album: string,
        streamUrl: string,
        positionMs: number,
      ) => {
        syncCalls.push({ enabled, isPlaying, trackId, title, streamUrl, positionMs });
      },
    },
    addEventListener: (type: string, fn: () => void) => {
      let set = winListeners.get(type);
      if (!set) {
        set = new Set();
        winListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      winListeners.get(type)?.delete(fn);
    },
  };

  globalThis.setTimeout = ((fn: () => void, delay?: number) => {
    const id = nextTimerId++;
    pendingTimers.set(id, { fn, delay: Number(delay ?? 0) });
    return id as unknown as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
    pendingTimers.delete(id as unknown as number);
  }) as typeof clearTimeout;

  g.window = winMock;
  g.document = docMock;
  g.navigator = { userAgent: 'Mozilla/5.0 Android 16 Mobile wv' };

  const flushTimerByDelay = (delay: number) => {
    for (const [id, entry] of Array.from(pendingTimers.entries())) {
      if (entry.delay === delay) {
        pendingTimers.delete(id);
        entry.fn();
      }
    }
  };

  const setVisibility = (state: 'visible' | 'hidden') => {
    docMock.visibilityState = state;
    for (const fn of Array.from(docListeners.get('visibilitychange') || [])) {
      fn();
    }
  };

  return Promise.resolve()
    .then(() => run({ syncCalls, pendingTimers, flushTimerByDelay, setVisibility }))
    .finally(() => {
      globalThis.setTimeout = prevSetTimeout;
      globalThis.clearTimeout = prevClearTimeout;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
      if (prevDocument === undefined) delete g.document;
      else g.document = prevDocument;
      if (prevNavigator === undefined) delete g.navigator;
      else g.navigator = prevNavigator;
    });
}

test('KovaBackgroundDaemon clears stale lastStreamUrl on track change and preserves it on same track', async () => {
  await withDaemonTestEnv(async ({ syncCalls }) => {
    const daemon = new KovaBackgroundDaemon();
    syncCalls.length = 0;

    await daemon.onPlaybackStateChange(true, trackA, 12, 1, 'https://cdn.example.com/track-a.mp4');
    assert.equal(daemon.getLastStreamUrl(), 'https://cdn.example.com/track-a.mp4');
    assert.equal(syncCalls.at(-1)?.streamUrl, 'https://cdn.example.com/track-a.mp4');

    // Same track ID with streamUrl omitted -> must preserve cached stream URL
    await daemon.onPlaybackStateChange(true, trackA, 24, 1);
    assert.equal(daemon.getLastStreamUrl(), 'https://cdn.example.com/track-a.mp4');
    assert.equal(syncCalls.at(-1)?.streamUrl, 'https://cdn.example.com/track-a.mp4');

    // Different track ID with streamUrl omitted -> must clear stale URL (ISS-05 sibling fix)
    await daemon.onPlaybackStateChange(true, trackB, 0, 1);
    assert.equal(daemon.getLastStreamUrl(), null);
    assert.equal(syncCalls.at(-1)?.trackId, 'track-b');
    assert.equal(syncCalls.at(-1)?.streamUrl, '');

    // Also verify prepareForUserGesture clears stale URL when switching tracks
    await daemon.onPlaybackStateChange(true, trackB, 5, 1, 'https://cdn.example.com/track-b.mp4');
    assert.equal(daemon.getLastStreamUrl(), 'https://cdn.example.com/track-b.mp4');
    daemon.prepareForUserGesture(trackB);
    assert.equal(daemon.getLastStreamUrl(), 'https://cdn.example.com/track-b.mp4');
    daemon.prepareForUserGesture(trackA);
    assert.equal(daemon.getLastStreamUrl(), null);
    assert.equal(syncCalls.at(-1)?.trackId, 'track-a');
    assert.equal(syncCalls.at(-1)?.streamUrl, '');

    daemon.dispose();
  });
});

test('cancelPendingAndroidStop cancels armed 3000ms ACTION_BG_STOP debounce timer', async () => {
  await withDaemonTestEnv(async ({ syncCalls, pendingTimers, flushTimerByDelay }) => {
    const daemon = new KovaBackgroundDaemon();
    syncCalls.length = 0;

    await daemon.onPlaybackStateChange(true, trackA, 45, 1);
    assert.equal(syncCalls.length, 1);
    assert.equal(syncCalls[0].isPlaying, true);

    await daemon.onPlaybackStateChange(false, trackA, 59, 1);
    const has3sTimer = Array.from(pendingTimers.values()).some((t) => t.delay === 3000);
    assert.equal(has3sTimer, true);

    daemon.cancelPendingAndroidStop();
    const stillHas3sTimer = Array.from(pendingTimers.values()).some((t) => t.delay === 3000);
    assert.equal(stillHas3sTimer, false);

    flushTimerByDelay(3000);
    assert.equal(syncCalls.length, 1);

    daemon.dispose();
  });
});

test('handedOffToNative suppresses delayed stop, isPlaying:false clobber, ACTION_UPDATE self-kill, and dispose stop', async () => {
  await withDaemonTestEnv(async ({ syncCalls, flushTimerByDelay, setVisibility }) => {
    let foregroundResumeCalls = 0;
    const daemon = new KovaBackgroundDaemon(undefined, () => {
      foregroundResumeCalls += 1;
    });
    syncCalls.length = 0;

    await daemon.onPlaybackStateChange(true, trackA, 59, 1, 'https://cdn.example.com/track-a.mp4');
    assert.equal(syncCalls.length, 1);

    // Arm a pending 3s stop first, then hand off to native widget player
    await daemon.onPlaybackStateChange(false, trackA, 59, 1);
    daemon.markHandedOffToNative(trackA.id);
    assert.equal(daemon.isHandedOffToNative(), true);

    // Delayed pause event AND error-4 UI isPlaying:true event must NOT emit to Android bridge
    await daemon.onPlaybackStateChange(false, trackA, 60, 1);
    await daemon.onPlaybackStateChange(true, trackA, 60, 1);
    daemon.syncStreamPosition('https://cdn.example.com/new-url.mp4', 61);
    flushTimerByDelay(3000);
    setVisibility('hidden');
    assert.equal(syncCalls.length, 1);

    // Disposing while handed off must NOT send ACTION_STOP
    daemon.dispose();
    assert.equal(syncCalls.length, 1);

    // Foreground resume clears handoff on a live daemon instance
    const daemon2 = new KovaBackgroundDaemon(undefined, () => {
      foregroundResumeCalls += 1;
    });
    syncCalls.length = 0;
    daemon2.markHandedOffToNative(trackA.id);
    setVisibility('visible');
    assert.equal(daemon2.isHandedOffToNative(), false);
    assert.equal(foregroundResumeCalls, 1);

    await daemon2.onPlaybackStateChange(true, trackB, 0, 1, 'https://cdn.example.com/track-b.mp4');
    assert.equal(syncCalls.length, 1);
    assert.equal(syncCalls[0].trackId, 'track-b');
    assert.equal(syncCalls[0].isPlaying, true);

    // Explicit stop via setEnabled(false) clears handoff and emits stop
    daemon2.markHandedOffToNative(trackB.id);
    assert.equal(daemon2.isHandedOffToNative(), true);
    daemon2.setEnabled(false);
    assert.equal(daemon2.isHandedOffToNative(), false);
    assert.equal(syncCalls.at(-1)?.enabled, false);
    assert.equal(syncCalls.at(-1)?.isPlaying, false);

    daemon2.dispose();
  });
});

test('background daemon pure helper functions preserve expected gating rules', () => {
  assert.equal(
    shouldAutoRecoverBackgroundPause({
      backgroundRunning: true,
      wantsPlayback: true,
      userPaused: false,
      ended: false,
      isResolving: false,
    }),
    true,
  );
  assert.equal(
    shouldAutoRecoverBackgroundPause({
      backgroundRunning: true,
      wantsPlayback: true,
      userPaused: true,
    }),
    false,
  );
  assert.equal(
    shouldUseSilentKeepAliveAudio({
      hasNativeAndroidBridge: true,
      isMobileUa: false,
      documentHidden: true,
    }),
    false,
  );
  assert.equal(
    shouldUseSilentKeepAliveAudio({
      hasNativeAndroidBridge: false,
      isMobileUa: false,
      documentHidden: true,
    }),
    true,
  );
});

test('setEnabled(false) clears handedOffToNative even when KovaAndroidBackground is absent', async () => {
  await withDaemonTestEnv(async () => {
    const win = (globalThis as { window?: { KovaAndroidBackground?: unknown } }).window;
    if (win) delete win.KovaAndroidBackground;

    const daemon = new KovaBackgroundDaemon();
    daemon.markHandedOffToNative(trackA.id);
    assert.equal(daemon.isHandedOffToNative(), true);

    daemon.setEnabled(false);
    assert.equal(daemon.isHandedOffToNative(), false);

    daemon.dispose();
  });
});

test('prepareForUserGesture clears stale streamUrl on track switch without mutating isPlaying or syncing desktop while handed off', async () => {
  await withDaemonTestEnv(async ({ syncCalls }) => {
    const desktopCalls: Array<{ enabled: boolean; isPlaying: boolean; trackTitle: string | null }> = [];
    const win = (globalThis as { window?: { kovaDesktop?: unknown } }).window;
    if (win) {
      win.kovaDesktop = {
        setBackgroundState: async (state: { enabled: boolean; isPlaying: boolean; trackTitle: string | null }) => {
          desktopCalls.push(state);
        },
      };
    }

    const daemon = new KovaBackgroundDaemon();
    await daemon.onPlaybackStateChange(false, trackA, 25, 1, 'https://cdn.example.com/track-a.mp4');
    assert.equal(daemon.getLastStreamUrl(), 'https://cdn.example.com/track-a.mp4');
    syncCalls.length = 0;
    desktopCalls.length = 0;

    daemon.markHandedOffToNative(trackA.id);
    daemon.prepareForUserGesture(trackB);

    assert.equal(daemon.isHandedOffToNative(), true);
    assert.equal(daemon.getLastStreamUrl(), null);
    assert.equal(syncCalls.length, 0);
    assert.equal(desktopCalls.length, 0);

    // Enabling again must not start desktop/keepalive playback from a stale optimistic isPlaying=true mutation
    daemon.setEnabled(true);
    assert.equal(desktopCalls.at(-1)?.isPlaying, false);
    assert.equal(desktopCalls.at(-1)?.trackTitle, trackA.title);

    daemon.dispose();
  });
});

test('visibilitychange keeps handedOffToNative while Android headlessActive snapshot is true and clears when false', async () => {
  await withDaemonTestEnv(async ({ setVisibility }) => {
    let headlessActive = true;
    const win = (globalThis as {
      window?: { KovaAndroidBackground?: Record<string, unknown> };
    }).window;
    if (win?.KovaAndroidBackground) {
      win.KovaAndroidBackground.getWidgetPlaybackSnapshot = () =>
        JSON.stringify({ headlessActive });
    }

    const daemon = new KovaBackgroundDaemon();
    daemon.markHandedOffToNative(trackA.id);
    setVisibility('visible');
    assert.equal(daemon.isHandedOffToNative(), true);

    headlessActive = false;
    setVisibility('visible');
    assert.equal(daemon.isHandedOffToNative(), false);

    daemon.dispose();
  });
});

