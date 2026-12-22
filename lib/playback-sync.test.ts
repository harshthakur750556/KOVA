import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInPlaceResumeUrl,
  resolvePlayButtonVisualState,
  shouldTriggerMidStreamRecovery,
} from './playback-sync';
import {
  buildSilentKeepAliveWavBytes,
  shouldAutoRecoverBackgroundPause,
  shouldUseSilentKeepAliveAudio,
} from './background-daemon';
import { buildClockSyncedWaveFrame } from './audio-wave';

describe('playback-sync, background daemon WAV, and zero-motion idle wave', () => {
  it('never shows a loading spinner on the center button while audio is actively advancing', () => {
    const advancingWithStaleBuffering = resolvePlayButtonVisualState({
      isPlaying: true,
      isBuffering: true,
      currentTimeSec: 12.5,
      lastAdvancingTimeSec: 12.0,
    });
    assert.equal(advancingWithStaleBuffering.showSpinner, false);
    assert.equal(advancingWithStaleBuffering.showPauseIcon, true);
    assert.equal(advancingWithStaleBuffering.ariaLabel, 'Pause');

    const genuinelyLoading = resolvePlayButtonVisualState({
      isPlaying: false,
      isBuffering: true,
      currentTimeSec: 0,
      lastAdvancingTimeSec: 0,
    });
    assert.equal(genuinelyLoading.showSpinner, true);
    assert.equal(genuinelyLoading.showPauseIcon, false);

    const paused = resolvePlayButtonVisualState({
      isPlaying: false,
      isBuffering: false,
      currentTimeSec: 45,
      lastAdvancingTimeSec: 45,
    });
    assert.equal(paused.showSpinner, false);
    assert.equal(paused.showPauseIcon, false);
    assert.equal(paused.ariaLabel, 'Play');
  });

  it('detects mid-song silent stalls accurately without false positives during normal playback', () => {
    assert.equal(
      shouldTriggerMidStreamRecovery({
        isPlaying: true,
        isResolving: false,
        paused: false,
        currentTimeSec: 42.1,
        lastProgressSec: 42.1,
        lastProgressAtMs: 10_000,
        nowMs: 15_500,
      }),
      true,
    );

    assert.equal(
      shouldTriggerMidStreamRecovery({
        isPlaying: true,
        isResolving: false,
        paused: false,
        currentTimeSec: 43.0,
        lastProgressSec: 42.1,
        lastProgressAtMs: 10_000,
        nowMs: 16_000,
      }),
      false,
    );

    assert.equal(
      shouldTriggerMidStreamRecovery({
        isPlaying: true,
        isResolving: true,
        paused: false,
        currentTimeSec: 42.1,
        lastProgressSec: 42.1,
        lastProgressAtMs: 10_000,
        nowMs: 20_000,
      }),
      false,
    );

    assert.equal(
      shouldTriggerMidStreamRecovery({
        isPlaying: true,
        isResolving: false,
        paused: false,
        currentTimeSec: 42.1,
        lastProgressSec: 42.1,
        lastProgressAtMs: 10_000,
        nowMs: 25_000,
        documentHidden: true,
        hasMediaError: false,
      }),
      false,
    );

    assert.equal(
      shouldTriggerMidStreamRecovery({
        isPlaying: true,
        isResolving: false,
        paused: false,
        currentTimeSec: 42.1,
        lastProgressSec: 42.1,
        lastProgressAtMs: 10_000,
        nowMs: 25_000,
        documentHidden: true,
        hasMediaError: true,
      }),
      true,
    );
  });

  it('builds cache-busted reconnect URLs without breaking blob URLs or existing query params', () => {
    assert.equal(buildInPlaceResumeUrl('blob:https://kova.app/123', 2), 'blob:https://kova.app/123');
    assert.equal(
      buildInPlaceResumeUrl('/api/audio-proxy?url=abc', 1),
      '/api/audio-proxy?url=abc&_retry=1',
    );
    assert.equal(
      buildInPlaceResumeUrl('/api/audio-proxy?url=abc&_retry=1', 3),
      '/api/audio-proxy?url=abc&_retry=3',
    );
  });

  it('generates a valid 2-second 8kHz silent PCM WAV buffer for background daemon keep-alive', () => {
    const wav = buildSilentKeepAliveWavBytes(2, 8000);
    assert.equal(wav.byteLength, 44 + 16000);
    const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
    const format = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
    assert.equal(header, 'RIFF');
    assert.equal(format, 'WAVE');
    assert.equal(wav[44], 128);
    assert.equal(wav[wav.byteLength - 1], 128);
  });

  it('returns strictly zero amplitude wave frame when paused so hero wave & studio cats never move on their own', () => {
    const pausedFrame = buildClockSyncedWaveFrame({
      isPlaying: false,
      songTimeSec: 32.4,
      bpm: 120,
      barCount: 24,
      waveformCount: 32,
    });
    assert.equal(pausedFrame.amplitude, 0);
    assert.equal(pausedFrame.peak, 0);
    assert.equal(pausedFrame.bass, 0);
    assert.equal(pausedFrame.mid, 0);
    assert.equal(pausedFrame.treble, 0);
    assert.ok(pausedFrame.bands.every((b) => b === 0));
    assert.ok(pausedFrame.waveform.every((w) => w === 0));
  });

  it('auto-recovers involuntary OS/window-hide pauses when background daemon is enabled but respects manual user pauses', () => {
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
        wantsPlayback: false,
        userPaused: true,
      }),
      false,
    );

    assert.equal(
      shouldAutoRecoverBackgroundPause({
        backgroundRunning: false,
        wantsPlayback: true,
        userPaused: false,
      }),
      false,
    );

    assert.equal(
      shouldAutoRecoverBackgroundPause({
        backgroundRunning: true,
        wantsPlayback: true,
        userPaused: false,
        ended: true,
      }),
      false,
    );
  });

  it('only activates silent keep-alive audio when desktop is hidden, never competing with Android/mobile or visible playback', () => {
    assert.equal(
      shouldUseSilentKeepAliveAudio({
        hasNativeAndroidBridge: true,
        isMobileUa: true,
        documentHidden: true,
      }),
      false,
    );
    assert.equal(
      shouldUseSilentKeepAliveAudio({
        hasNativeAndroidBridge: false,
        isMobileUa: true,
        documentHidden: true,
      }),
      false,
    );
    assert.equal(
      shouldUseSilentKeepAliveAudio({
        hasNativeAndroidBridge: false,
        isMobileUa: false,
        documentHidden: false,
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
});
