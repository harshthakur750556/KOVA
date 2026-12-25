import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelAndroidYtDlpResolve,
  encodeAndroidYtDlpQuery,
  resolveAndroidYtDlpAudioUrl,
  type AndroidYtDlpBridge,
} from './android-ytdlp-bridge';

function withMockWindow(bridge: AndroidYtDlpBridge | undefined, fn: (target: EventTarget) => Promise<void> | void) {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  const fakeWindow = {
    KovaAndroidYtDlp: bridge,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  Object.defineProperty(globalThis, 'window', {
    value: fakeWindow,
    configurable: true,
    writable: true,
  });
  const restore = () => {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'window', prevDescriptor);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  };
  try {
    const result = fn(target);
    if (result && typeof (result as Promise<void>).finally === 'function') {
      return (result as Promise<void>).finally(restore);
    }
    restore();
    return undefined;
  } catch (err) {
    restore();
    throw err;
  }
}

test('encodeAndroidYtDlpQuery emits both canonical Java keys and compact aliases', () => {
  const encoded = encodeAndroidYtDlpQuery({
    query: 'Alan Walker On & On',
    title: 'On & On',
    artist: 'Alan Walker',
    durationSec: 208.4,
  });
  assert.ok(encoded.startsWith('kova_q::'));
  const parsed = JSON.parse(encoded.slice('kova_q::'.length)) as Record<string, unknown>;
  assert.equal(parsed.title, 'On & On');
  assert.equal(parsed.artist, 'Alan Walker');
  assert.equal(parsed.durationSec, 208);
  assert.equal(parsed.t, 'On & On');
  assert.equal(parsed.a, 'Alan Walker');
  assert.equal(parsed.d, 208);
  assert.equal(parsed.q, 'Alan Walker On & On');
});

test('encodeAndroidYtDlpQuery falls back to raw query when title and artist are blank', () => {
  assert.equal(
    encodeAndroidYtDlpQuery({ query: '  raw search term  ' }),
    'raw search term',
  );
});

test('cancelAndroidYtDlpResolve returns false when bridge or cancelResolve is missing', () => {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  delete (globalThis as { window?: unknown }).window;
  try {
    assert.equal(cancelAndroidYtDlpResolve('req-1'), false);
  } finally {
    if (prevDescriptor) Object.defineProperty(globalThis, 'window', prevDescriptor);
  }
  withMockWindow({}, () => {
    assert.equal(cancelAndroidYtDlpResolve('req-1'), false);
  });
});

test('cancelAndroidYtDlpResolve forwards trimmed requestId or empty string and swallows errors', () => {
  const calls: string[] = [];
  withMockWindow(
    {
      cancelResolve: (requestId: string) => {
        calls.push(requestId);
        return requestId === 'req-ok';
      },
    },
    () => {
      assert.equal(cancelAndroidYtDlpResolve('  req-ok  '), true);
      assert.equal(cancelAndroidYtDlpResolve(), false);
      assert.equal(cancelAndroidYtDlpResolve('other'), false);
    },
  );
  assert.deepEqual(calls, ['req-ok', '', 'other']);

  withMockWindow(
    {
      cancelResolve: () => {
        throw new Error('bridge disconnected');
      },
    },
    () => {
      assert.equal(cancelAndroidYtDlpResolve('req-err'), false);
    },
  );
});

test('resolveAndroidYtDlpAudioUrl forwards explicit requestId and ignores mismatched/non-https events', async () => {
  const resolveCalls: Array<{ videoId: string; query: string; requestId: string }> = [];
  const cancelCalls: string[] = [];
  await withMockWindow(
    {
      resolveAudioUrl: (videoId, query, requestId) => {
        resolveCalls.push({ videoId, query, requestId });
      },
      cancelResolve: (requestId) => {
        cancelCalls.push(requestId);
        return true;
      },
    },
    async (target) => {
      const promise = resolveAndroidYtDlpAudioUrl({
        videoId: ' NEWGwxKKzFU ',
        query: 'Cartoon On & On',
        requestId: '  req_custom_42  ',
        timeoutMs: 250,
      });
      target.dispatchEvent(
        new CustomEvent('kova-android-ytdlp-result', {
          detail: { requestId: 'other_req', ok: true, url: 'https://wrong.example/audio.m4a' },
        }),
      );
      target.dispatchEvent(
        new CustomEvent('kova-android-ytdlp-result', {
          detail: { requestId: 'req_custom_42', ok: true, url: 'https://cdn.example/on-and-on.m4a' },
        }),
      );
      const url = await promise;
      assert.equal(url, 'https://cdn.example/on-and-on.m4a');
    },
  );
  assert.equal(resolveCalls.length, 1);
  assert.equal(resolveCalls[0]?.videoId, 'NEWGwxKKzFU');
  assert.equal(resolveCalls[0]?.requestId, 'req_custom_42');
  assert.deepEqual(cancelCalls, []);
});

test('resolveAndroidYtDlpAudioUrl cancels matching requestId on timeout and returns null', async () => {
  let capturedRequestId = '';
  const cancelCalls: string[] = [];
  await withMockWindow(
    {
      resolveAudioUrl: (_videoId, _query, requestId) => {
        capturedRequestId = requestId;
      },
      cancelResolve: (requestId) => {
        cancelCalls.push(requestId);
        return true;
      },
    },
    async () => {
      const result = await resolveAndroidYtDlpAudioUrl({
        videoId: 'NEWGwxKKzFU',
        query: 'Cartoon On & On',
        owner: 'webview',
        timeoutMs: 25,
      });
      assert.equal(result, null);
    },
  );
  assert.ok(capturedRequestId.startsWith('ytres_wv_'));
  assert.deepEqual(cancelCalls, [capturedRequestId]);
});

test('resolveAndroidYtDlpAudioUrl uses svc prefix when owner is service and rejects http URLs', async () => {
  let capturedRequestId = '';
  await withMockWindow(
    {
      resolveAudioUrl: (_videoId, _query, requestId) => {
        capturedRequestId = requestId;
      },
    },
    async (target) => {
      const promise = resolveAndroidYtDlpAudioUrl({
        query: 'Test Track',
        owner: 'service',
        timeoutMs: 200,
      });
      assert.ok(capturedRequestId.startsWith('ytres_svc_'));
      target.dispatchEvent(
        new CustomEvent('kova-android-ytdlp-result', {
          detail: { requestId: capturedRequestId, ok: true, url: 'http://insecure.example/a.m4a' },
        }),
      );
      assert.equal(await promise, null);
    },
  );
});

test('resolveAndroidYtDlpAudioUrl rejects bare, path-only, and malformed https URLs and preserves valid signed URLs', async () => {
  const invalidUrls = ['https://', 'https:///foo', 'https://\\\\foo', 'https://?sig=abc', 'https://   ', 'not-a-url'];
  for (const badUrl of invalidUrls) {
    let capturedRequestId = '';
    await withMockWindow(
      {
        resolveAudioUrl: (_videoId, _query, requestId) => {
          capturedRequestId = requestId;
        },
      },
      async (target) => {
        const promise = resolveAndroidYtDlpAudioUrl({
          query: 'Invalid URL Probe',
          timeoutMs: 200,
        });
        target.dispatchEvent(
          new CustomEvent('kova-android-ytdlp-result', {
            detail: { requestId: capturedRequestId, ok: true, url: badUrl },
          }),
        );
        assert.equal(await promise, null, `Expected ${JSON.stringify(badUrl)} to be rejected`);
      },
    );
  }

  const validSignedUrl =
    'https://rr1---sn-test.googlevideo.com/videoplayback?itag=140&expire=1999999999&n=abc123&sig=XyZ_99%3D';
  let capturedRequestId = '';
  await withMockWindow(
    {
      resolveAudioUrl: (_videoId, _query, requestId) => {
        capturedRequestId = requestId;
      },
    },
    async (target) => {
      const promise = resolveAndroidYtDlpAudioUrl({
        query: 'Valid Signed URL Probe',
        timeoutMs: 200,
      });
      target.dispatchEvent(
        new CustomEvent('kova-android-ytdlp-result', {
          detail: { requestId: capturedRequestId, ok: true, url: `  ${validSignedUrl}  ` },
        }),
      );
      assert.equal(await promise, validSignedUrl);
    },
  );
});

test('resolveAndroidYtDlpAudioUrl defaults timeoutMs to 45000ms', async () => {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  const capturedDelays: number[] = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: {
      KovaAndroidYtDlp: {
        resolveAudioUrl: (_v: string, _q: string, requestId: string) => {
          target.dispatchEvent(
            new CustomEvent('kova-android-ytdlp-result', {
              detail: { requestId, ok: true, url: 'https://cdn.example/full.m4a' },
            }),
          );
        },
      },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
      setTimeout: (fn: (...args: unknown[]) => void, ms?: number) => {
        capturedDelays.push(ms ?? 0);
        return globalThis.setTimeout(fn, ms);
      },
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    },
  });
  try {
    const url = await resolveAndroidYtDlpAudioUrl({ query: 'Espresso Sabrina Carpenter' });
    assert.equal(url, 'https://cdn.example/full.m4a');
    assert.equal(capturedDelays[0], 45_000);
  } finally {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'window', prevDescriptor);
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  }
});
