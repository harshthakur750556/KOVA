import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRetryBackoffMs,
  isConstrainedNetwork,
  isMeteredOrCellular,
  resolveEffectiveApiQuality,
  resolveTargetBitrateTier,
  shouldAutoCachePlayingTrack,
  shouldPrefetchUpcomingTrack,
} from './network-policy';

describe('network-policy', () => {
  it('detects constrained connections accurately', () => {
    assert.equal(isConstrainedNetwork({ online: true, saveData: true }), true);
    assert.equal(isConstrainedNetwork({ online: true, effectiveType: '3g' }), true);
    assert.equal(isConstrainedNetwork({ online: true, effectiveType: '2g' }), true);
    assert.equal(isConstrainedNetwork({ online: true, downlinkMbps: 1.2 }), true);
    assert.equal(isConstrainedNetwork({ online: true, effectiveType: '4g', downlinkMbps: 12 }), false);
  });

  it('picks adaptive bitrate tiers honoring Data Saver and slow cellular links', () => {
    assert.equal(resolveTargetBitrateTier('original', { saveData: true }), '96');
    assert.equal(resolveTargetBitrateTier('data_saver', { effectiveType: '4g', downlinkMbps: 25 }), '96');
    assert.equal(resolveTargetBitrateTier('original', { effectiveType: '3g' }), '160');
    assert.equal(resolveTargetBitrateTier('original', { downlinkMbps: 2.5 }), '160');
    assert.equal(resolveTargetBitrateTier('high_320', { effectiveType: '4g', downlinkMbps: 20 }), '160');
    assert.equal(resolveTargetBitrateTier('original', { effectiveType: '4g', downlinkMbps: 20 }), '320');
  });

  it('maps effective API quality accurately', () => {
    assert.equal(resolveEffectiveApiQuality('original', { saveData: true }), 'data_saver');
    assert.equal(resolveEffectiveApiQuality('original', { effectiveType: '3g' }), 'high_320');
    assert.equal(resolveEffectiveApiQuality('original', { effectiveType: '4g', downlinkMbps: 20 }), 'original');
  });

  it('gates background auto-caching behind buffer readiness, toggle, and network policy', () => {
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'original',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 12 },
        hasBufferedEnough: true,
        alreadyCached: false,
      }),
      true,
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: false,
        qualityMode: 'original',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 12 },
        hasBufferedEnough: true,
        alreadyCached: false,
      }),
      false,
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'original',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 12 },
        hasBufferedEnough: false,
        alreadyCached: false,
      }),
      false,
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'data_saver',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 12 },
        hasBufferedEnough: true,
        alreadyCached: false,
      }),
      false,
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'original',
        signals: { online: true, saveData: true },
        hasBufferedEnough: true,
        alreadyCached: false,
      }),
      false,
    );
  });

  it('skips speculative prefetching on Data Saver or slow links', () => {
    assert.equal(
      shouldPrefetchUpcomingTrack({
        qualityMode: 'original',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 15 },
      }),
      true,
    );
    assert.equal(
      shouldPrefetchUpcomingTrack({
        qualityMode: 'data_saver',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 15 },
      }),
      false,
    );
    assert.equal(
      shouldPrefetchUpcomingTrack({
        qualityMode: 'original',
        signals: { online: true, effectiveType: '3g' },
      }),
      false,
    );
    assert.equal(
      shouldPrefetchUpcomingTrack({
        qualityMode: 'original',
        signals: { online: false },
      }),
      false,
    );
    assert.equal(
      shouldPrefetchUpcomingTrack({
        qualityMode: 'original',
        signals: { online: true, effectiveType: '4g', downlinkMbps: 25 },
        batteryDataSaver: true,
      }),
      false,
    );
  });

  it('enforces Battery & Data Saver and Wi-Fi-only auto-caching on cellular links', () => {
    assert.equal(isMeteredOrCellular({ connectionType: 'cellular' }), true);
    assert.equal(isMeteredOrCellular({ connectionType: 'wifi' }), false);
    assert.equal(
      resolveTargetBitrateTier('original', { connectionType: 'cellular' }, { batteryDataSaver: true }),
      '96',
    );
    assert.equal(
      resolveTargetBitrateTier('original', { connectionType: 'wifi' }, { batteryDataSaver: true }),
      '160',
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'original',
        signals: { online: true, connectionType: 'cellular', effectiveType: '4g', downlinkMbps: 20 },
        hasBufferedEnough: true,
        alreadyCached: false,
        wifiOnlyAutoCache: true,
      }),
      false,
    );
    assert.equal(
      shouldAutoCachePlayingTrack({
        playlistCacheEnabled: true,
        qualityMode: 'original',
        signals: { online: true, connectionType: 'wifi', effectiveType: '4g', downlinkMbps: 20 },
        hasBufferedEnough: true,
        alreadyCached: false,
        wifiOnlyAutoCache: true,
        batteryDataSaver: true,
      }),
      true,
    );
  });

  it('computes bounded exponential retry backoff with jitter', () => {
    assert.equal(computeRetryBackoffMs(0, 0.5), 1500);
    assert.equal(computeRetryBackoffMs(2, 0.25), 4250);
    assert.equal(computeRetryBackoffMs(10, 0), 30000);
    assert.equal(computeRetryBackoffMs(10, 1), 31000);
  });
});
