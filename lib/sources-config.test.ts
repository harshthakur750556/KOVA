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
import {
  decodeHtmlEntitiesBasic,
  isArchiveOrgNoiseText,
  isKnownPreviewClipUrl,
  parseArchiveOrgDurationSec,
  pickValidSoundCloudTranscoding,
  rankAudiusTracks,
  selectArchiveOrgAudioFile,
} from './music-backend';

test('default sources include all 9 full-track sources with YouTube Music enabled by default and optional', () => {
  const state = getDefaultSourcesState();
  assert.deepEqual(
    state.sources.map((s) => s.id),
    [
      'jiosaavn',
      'saavn_mirror',
      'audius',
      'archive_org',
      'soundcloud',
      'invidious',
      'piped',
      'jamendo',
      'youtube_music',
    ],
  );
  const yt = state.sources.find((s) => s.id === 'youtube_music');
  assert.equal(Boolean(yt?.alwaysOn), false);
  assert.equal(yt?.enabled, true);
});

test('toggleSourceEnabled toggles every source including new sources and YouTube Music', () => {
  let state = getDefaultSourcesState();
  state = toggleSourceEnabled(state, 'jiosaavn');
  state = toggleSourceEnabled(state, 'soundcloud');
  assert.equal(state.sources.find((s) => s.id === 'jiosaavn')?.enabled, false);
  assert.equal(state.sources.find((s) => s.id === 'soundcloud')?.enabled, false);
  state = toggleSourceEnabled(state, 'youtube_music');
  assert.equal(state.sources.find((s) => s.id === 'youtube_music')?.enabled, false);
  const qs = serializeSourcesQueryParams(state);
  assert.equal(qs.includes('youtube_music'), false);
  assert.equal(qs.includes('soundcloud'), false);
  assert.equal(qs.includes('archive_org'), true);
});

test('moveSourcePriority reorders sources cleanly and serializes order param', () => {
  let state = getDefaultSourcesState();
  state = moveSourcePriority(state, 'saavn_mirror', 'up');
  assert.equal(state.sources[0].id, 'saavn_mirror');
  assert.equal(state.sources[1].id, 'jiosaavn');
  const qs = serializeSourcesQueryParams(state);
  assert.ok(
    qs.includes(
      'order=saavn_mirror%2Cjiosaavn%2Caudius%2Carchive_org%2Csoundcloud%2Cinvidious%2Cpiped%2Cjamendo%2Cyoutube_music',
    ),
  );
});

test('buildPreferredSourceOrder places chosen source strictly first for player source switching', () => {
  const state = getDefaultSourcesState();
  const order = buildPreferredSourceOrder(state, 'archive_org');
  assert.equal(order[0], 'archive_org');
  assert.equal(new Set(order).size, order.length);
  assert.equal(order.length, 9);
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
  assert.equal(restored.sources.length, 9);
  assert.equal(restored.sources.find((s) => s.id === 'archive_org')?.enabled, true);
  assert.equal(restored.sources.find((s) => s.id === 'soundcloud')?.enabled, true);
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

test('isKnownPreviewClipUrl blocks Spotify, Deezer, iTunes, and SoundCloud preview hosts', () => {
  assert.equal(isKnownPreviewClipUrl('https://p.scdn.co/mp3-preview/abc123?cid=999'), true);
  assert.equal(isKnownPreviewClipUrl('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c/0/track.mp3'), true);
  assert.equal(isKnownPreviewClipUrl('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/track.m4a'), true);
  assert.equal(isKnownPreviewClipUrl('https://cf-preview-media.sndcdn.com/preview/0/30/abc.mp3'), true);
  assert.equal(isKnownPreviewClipUrl('https://aac.saavncdn.com/123/456_320.mp4'), false);
  assert.equal(isKnownPreviewClipUrl('https://discoveryprovider.audius.co/v1/tracks/abc/stream'), false);
});

test('decodeHtmlEntitiesBasic decodes named and numeric entities from JioSaavn mirrors', () => {
  assert.equal(
    decodeHtmlEntitiesBasic('Rock &amp; Roll &quot;Live&quot; &#039;24&#039; &#x27;OK&#x27; &lt;3&gt;&nbsp;HD'),
    'Rock & Roll "Live" \'24\' \'OK\' <3> HD',
  );
  assert.equal(decodeHtmlEntitiesBasic('Fast &#38; Furious'), 'Fast & Furious');
});

test('rankAudiusTracks prefers Tier 1 verified uploader and safely falls back to Tier 2 exact title+artist match', () => {
  const tier2Only = rankAudiusTracks(
    [
      {
        id: 'wrong-1',
        title: 'Cruel Summer (Cover)',
        duration: 178,
        is_streamable: true,
        play_count: 900,
        user: { name: 'Random', handle: 'random', is_verified: false },
      },
      {
        id: 'wrong-2',
        title: 'Cruel Summer',
        duration: 178,
        is_streamable: true,
        play_count: 100,
        // Missing artist token in title and uploader
        user: { name: 'UnknownUploader', handle: 'unk', is_verified: false },
      },
      {
        id: 'clip-30s',
        title: 'Taylor Swift - Cruel Summer',
        duration: 30,
        is_streamable: true,
        play_count: 1000,
        user: { name: 'clipper', handle: 'clipper', is_verified: false },
      },
      {
        id: 'tier2-good',
        title: 'Taylor Swift - Cruel Summer (Official Audio) [ic8j13piAhQ]',
        orig_filename: 'Taylor Swift - Cruel Summer [ic8j13piAhQ].mp3',
        duration: 179,
        is_streamable: true,
        play_count: 661,
        user: { name: 'davidjonnes099', handle: 'davidjonnes099', is_verified: false },
      },
    ],
    'Cruel Summer',
    'Taylor Swift',
    178,
  );
  assert.equal(tier2Only.length, 1);
  assert.equal(tier2Only[0].id, 'tier2-good');
  assert.equal(tier2Only[0].tier, 2);

  const withTier1 = rankAudiusTracks(
    [
      {
        id: 'tier2-good',
        title: 'Taylor Swift - Cruel Summer [ic8j13piAhQ]',
        duration: 179,
        is_streamable: true,
        play_count: 661,
        user: { name: 'fan', handle: 'fan', is_verified: false },
      },
      {
        id: 'tier1-ver',
        title: 'Cruel Summer',
        duration: 178,
        is_streamable: true,
        play_count: 25000,
        user: { name: 'Taylor Swift', handle: 'taylorswift', is_verified: true },
      },
    ],
    'Cruel Summer',
    'Taylor Swift',
    178,
  );
  assert.equal(withTier1.length, 1);
  assert.equal(withTier1[0].id, 'tier1-ver');
  assert.equal(withTier1[0].tier, 1);
});

test('Archive.org noise filter and file selector reject broadcasts/loops/remixes and pick full original MP3', () => {
  assert.equal(isArchiveOrgNoiseText('VOA Africa Evening Broadcast', 'Tokyo Drift'), true);
  assert.equal(isArchiveOrgNoiseText('Tokyo Drift 1 Hour Loop', 'Tokyo Drift'), true);
  assert.equal(isArchiveOrgNoiseText('NRJ Radio Podcast Episode 42', 'Cruel Summer'), true);
  assert.equal(isArchiveOrgNoiseText('Teriyaki Boyz Tokyo Drift KVSH Trap Remix', 'Tokyo Drift'), true);
  assert.equal(isArchiveOrgNoiseText('01 Teriyaki Boyz - Tokyo Drift (Fast & Furious)', 'Tokyo Drift Teriyaki Boyz'), false);

  assert.equal(parseArchiveOrgDurationSec('255.22'), 255.22);
  assert.equal(parseArchiveOrgDurationSec('04:15'), 255);
  assert.equal(parseArchiveOrgDurationSec('bad'), null);

  const picked = selectArchiveOrgAudioFile(
    [
      { name: 'tiny-preview.mp3', source: 'original', size: '300000', length: '255' },
      { name: 'wrong-dur.mp3', source: 'original', size: '5000000', length: '180' },
      { name: 'tokyo-drift-remix.mp3', source: 'original', size: '9500000', length: '255' },
      { name: '01 Teriyaki Boyz - Tokyo Drift.mp3', source: 'original', size: '10292125', length: '255.22' },
    ],
    'Tokyo Drift',
    'Teriyaki Boyz',
    255,
  );
  assert.ok(picked);
  assert.equal(picked?.name, '01 Teriyaki Boyz - Tokyo Drift.mp3');
  assert.equal(picked?.durationSec, 255);
  assert.equal(picked?.isM4a, false);
});

test('pickValidSoundCloudTranscoding strictly rejects DRM, SNIP, preview URLs, and short clips', () => {
  assert.equal(
    pickValidSoundCloudTranscoding({
      policy: 'SNIP',
      duration: 30_000,
      full_duration: 200_000,
      media: {
        transcodings: [
          {
            url: 'https://api-v2.soundcloud.com/media/sc/progressive',
            format: { protocol: 'progressive', mime_type: 'audio/mpeg' },
          },
        ],
      },
    }),
    null,
  );

  assert.equal(
    pickValidSoundCloudTranscoding({
      policy: 'ALLOW',
      duration: 178_000,
      full_duration: 178_000,
      media: {
        transcodings: [
          {
            url: 'https://api-v2.soundcloud.com/media/sc/cbc',
            format: { protocol: 'cbc-encrypted-hls', mime_type: 'audio/mp4' },
          },
          {
            url: 'https://api-v2.soundcloud.com/media/sc/ctr',
            format: { protocol: 'ctr-encrypted-hls', mime_type: 'audio/mpeg' },
          },
          {
            url: 'https://cf-preview-media.sndcdn.com/preview/0/30/abc',
            format: { protocol: 'progressive', mime_type: 'audio/mpeg' },
          },
        ],
      },
    }),
    null,
  );

  const validHls = pickValidSoundCloudTranscoding({
    policy: 'MONETIZE',
    duration: 245_000,
    full_duration: 245_050,
    media: {
      transcodings: [
        {
          url: 'https://api-v2.soundcloud.com/media/sc/drm',
          format: { protocol: 'cbc-encrypted-hls', mime_type: 'audio/mp4' },
        },
        {
          url: 'https://api-v2.soundcloud.com/media/sc/hls-mp4',
          snipped: false,
          format: { protocol: 'hls', mime_type: 'audio/mp4; codecs="mp4a.40.2"' },
        },
      ],
    },
  });
  assert.deepEqual(validHls, {
    url: 'https://api-v2.soundcloud.com/media/sc/hls-mp4',
    protocol: 'hls',
    mime: 'audio/mp4',
  });
});
