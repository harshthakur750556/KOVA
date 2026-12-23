import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addAddonServer,
  buildPreferredSourceOrder,
  getDefaultSourcesState,
  isFullLengthByteSize,
  isFullLengthDuration,
  moveSourcePriority,
  normalizeSourcesState,
  removeAddonServer,
  sanitizeAddonUrl,
  serializeSourcesQueryParams,
  toggleSourceEnabled,
} from './sources-config';
import { isKnownPreviewClipUrl } from './music-backend';

test('default sources include all 7 full-track sources with YouTube Music enabled by default and optional', () => {
  const state = getDefaultSourcesState();
  assert.deepEqual(
    state.sources.map((s) => s.id),
    ['jiosaavn', 'saavn_mirror', 'invidious', 'piped', 'audius', 'jamendo', 'youtube_music'],
  );
  const yt = state.sources.find((s) => s.id === 'youtube_music');
  assert.equal(Boolean(yt?.alwaysOn), false);
  assert.equal(yt?.enabled, true);
});

test('toggleSourceEnabled toggles every source including YouTube Music', () => {
  let state = getDefaultSourcesState();
  state = toggleSourceEnabled(state, 'jiosaavn');
  assert.equal(state.sources.find((s) => s.id === 'jiosaavn')?.enabled, false);
  state = toggleSourceEnabled(state, 'youtube_music');
  assert.equal(state.sources.find((s) => s.id === 'youtube_music')?.enabled, false);
  const qs = serializeSourcesQueryParams(state);
  assert.equal(qs.includes('youtube_music'), false);
});

test('moveSourcePriority reorders sources cleanly and serializes order param', () => {
  let state = getDefaultSourcesState();
  state = moveSourcePriority(state, 'saavn_mirror', 'up');
  assert.equal(state.sources[0].id, 'saavn_mirror');
  assert.equal(state.sources[1].id, 'jiosaavn');
  const qs = serializeSourcesQueryParams(state);
  assert.ok(qs.includes('order=saavn_mirror%2Cjiosaavn%2Cinvidious%2Cpiped%2Caudius%2Cjamendo%2Cyoutube_music'));
});

test('buildPreferredSourceOrder places chosen source strictly first for player source switching', () => {
  const state = getDefaultSourcesState();
  const order = buildPreferredSourceOrder(state, 'invidious');
  assert.equal(order[0], 'invidious');
  assert.equal(new Set(order).size, order.length);
  assert.ok(order.includes('youtube_music'));
});

test('addon validation accepts public HTTPS URLs and rejects private/HTTP/localhost URLs', () => {
  assert.equal(sanitizeAddonUrl('http://example.com/api'), null);
  assert.equal(sanitizeAddonUrl('https://127.0.0.1/api'), null);
  assert.equal(sanitizeAddonUrl('https://192.168.1.10/api'), null);
  assert.equal(sanitizeAddonUrl('https://music-addon.example.com/resolve/'), 'https://music-addon.example.com/resolve');

  const init = getDefaultSourcesState();
  const added = addAddonServer(init, 'Monochrome Mirror', 'https://music-addon.example.com/resolve');
  assert.equal(added.error, null);
  assert.equal(added.state.addons.length, 1);
  const removed = removeAddonServer(added.state, added.state.addons[0].id);
  assert.equal(removed.addons.length, 0);
});

test('normalizeSourcesState preserves defaults and respects disabled YouTube Music when restoring partial config', () => {
  const restored = normalizeSourcesState({
    sources: [
      { id: 'piped', name: 'Piped', subtitle: '', badge: '', enabled: true },
      { id: 'youtube_music', name: 'YouTube Music', subtitle: '', badge: '', enabled: false },
    ],
  });
  assert.equal(restored.sources[0].id, 'piped');
  assert.equal(restored.sources.length, 7);
  assert.equal(restored.sources.find((s) => s.id === 'youtube_music')?.enabled, false);
});

test('isFullLengthDuration and isFullLengthByteSize strictly reject 30s previews and short fragments', () => {
  assert.equal(isFullLengthDuration(29, 210), false);
  assert.equal(isFullLengthDuration(45, 210), false);
  assert.equal(isFullLengthDuration(95, 210), false);
  assert.equal(isFullLengthDuration(208, 210), true);
  assert.equal(isFullLengthDuration(185, undefined), true);
  assert.equal(isFullLengthByteSize(420_000), false);
  assert.equal(isFullLengthByteSize(3_800_000), true);
});

test('isKnownPreviewClipUrl blocks Spotify, Deezer, and iTunes 30-second preview hosts', () => {
  assert.equal(isKnownPreviewClipUrl('https://p.scdn.co/mp3-preview/abc123?cid=999'), true);
  assert.equal(isKnownPreviewClipUrl('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c/0/track.mp3'), true);
  assert.equal(isKnownPreviewClipUrl('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/track.m4a'), true);
  assert.equal(isKnownPreviewClipUrl('https://aac.saavncdn.com/123/456_320.mp4'), false);
  assert.equal(isKnownPreviewClipUrl('https://discoveryprovider.audius.co/v1/tracks/abc/stream'), false);
});
