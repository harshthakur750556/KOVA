import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNekoPose,
  getNekoPalette,
  getNextSceneMarker,
  NEKO_HEIGHT,
  NEKO_LEDGE_Y,
  NEKO_OVERHANG_PX,
  NEKO_SCENE_MARKERS,
  NEKO_WIDTH,
} from './neko-cat';

test('Neko canvas dimensions and ledge overhang match exact 224x148 design', () => {
  assert.equal(NEKO_WIDTH, 224);
  assert.equal(NEKO_HEIGHT, 148);
  assert.equal(NEKO_LEDGE_Y, 116);
  assert.equal(NEKO_OVERHANG_PX, 32);
});

test('getNekoPalette returns exact day and night colors from the Neko source', () => {
  const day = getNekoPalette(true);
  assert.equal(day.F, '#dedbd4');
  assert.equal(day.W, '#fffefa');
  assert.equal(day.K, '#202024');
  assert.equal(day.E, '#77746e');
  assert.equal(day.T, '#af9295');

  const night = getNekoPalette(false);
  assert.equal(night.F, '#28282e');
  assert.equal(night.W, '#f5f5f7');
  assert.equal(night.K, '#101014');
  assert.equal(night.E, '#d5d5de');
  assert.equal(night.T, '#a3a3ae');
});

test('computeNekoPose responds cleanly to playing, buffering, idle, and manual timeline override', () => {
  const playPose = computeNekoPose({
    timeSec: 1.0,
    sceneQ: 1.0,
    catState: 'playing',
    manualOverride: false,
    audioAmplitude: 0.6,
  });
  assert.equal(playPose.play, 1);
  assert.equal(playPose.up, 1);
  assert.ok(playPose.ballX >= 8 && playPose.ballX <= 38);

  const bufferPose = computeNekoPose({
    timeSec: 2.0,
    sceneQ: 2.0,
    catState: 'buffering',
    manualOverride: false,
  });
  assert.equal(bufferPose.play, 0);
  assert.equal(bufferPose.up, 0);
  assert.equal(bufferPose.sleep, 0);

  const idleRest = computeNekoPose({
    timeSec: 0.5,
    sceneQ: 0.5,
    catState: 'idle',
    manualOverride: false,
  });
  assert.equal(idleRest.sleep, 0, 'starts in tail-hanging resting pose');

  const idleYawn = computeNekoPose({
    timeSec: 11.0,
    sceneQ: 11.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(idleYawn.yawn > 0.8, 'idle timeline yawns');

  const idleSleep = computeNekoPose({
    timeSec: 17.0,
    sceneQ: 17.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(idleSleep.sleep > 0.9, 'idle timeline curls into sleep with Zs');

  const manualSleep = computeNekoPose({
    timeSec: 26.0,
    sceneQ: 26.0,
    catState: 'playing',
    manualOverride: true,
  });
  assert.ok(manualSleep.sleep > 0.9, 'manual tap-to-skip overrides playback state cleanly');
  assert.equal(manualSleep.play, 0);
});

test('getNextSceneMarker advances through all scene markers and wraps to 0', () => {
  assert.equal(getNextSceneMarker(0), NEKO_SCENE_MARKERS[1]);
  assert.equal(getNextSceneMarker(3), NEKO_SCENE_MARKERS[2]);
  assert.equal(getNextSceneMarker(29.8), 0);
  assert.equal(getNextSceneMarker(31.9), 0);
});

test('computeNekoPose stays calm on silent playback frames and scales sharply with song amplitude', () => {
  const silent = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0, peak: 0, bass: 0, mid: 0, treble: 0, phase: 0, songTimeSec: 12 },
    tailPhase: 0.5,
  });
  assert.equal(silent.play, 1);
  assert.equal(silent.energy, 0);
  assert.equal(silent.beatPulse, 0);
  assert.equal(silent.ballY, 107);
  assert.equal(silent.whiskerVib, 0);
  assert.equal(silent.meow, 0);

  const quiet = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.16, peak: 0.2, bass: 0.14, mid: 0.12, treble: 0.1, phase: Math.PI * 3.0, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });
  const loud = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.92, peak: 1.0, bass: 0.95, mid: 0.82, treble: 0.85, phase: Math.PI * 3.0, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });

  const quietLift = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.16, peak: 0.2, bass: 0.14, mid: 0.12, treble: 0.1, phase: Math.PI * 1.4, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });
  const loudLift = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.92, peak: 1.0, bass: 0.95, mid: 0.82, treble: 0.85, phase: Math.PI * 1.4, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });

  assert.ok(loud.energy > quiet.energy * 4);
  assert.ok(loud.ballY < quiet.ballY, 'louder audio bounces the yarn ball higher');
  assert.ok(loudLift.lift > quietLift.lift, 'louder audio lifts the batting paw higher');
  assert.ok(loud.eyeBoost > quiet.eyeBoost, 'louder peaks widen glossy eyes');
  assert.ok(loud.meow > quiet.meow, 'strong vocal mids open a happy chirp');
  assert.ok(Math.abs(loud.tailSwing) > Math.abs(quiet.tailSwing), 'bass/amplitude scales tail swing');
  assert.ok(loud.earTwitchLeft > quiet.earTwitchLeft || loud.earTwitchRight > quiet.earTwitchRight);
});

test('computeNekoPose locks body bounce and kick pulse to the song beat phase', () => {
  const onBeat = computeNekoPose({
    timeSec: 5.0,
    sceneQ: 5.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.72, peak: 0.8, bass: 0.82, mid: 0.55, treble: 0.5, phase: 0.02, songTimeSec: 8 },
    tailPhase: 1.0,
  });
  const offBeat = computeNekoPose({
    timeSec: 5.0,
    sceneQ: 5.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.72, peak: 0.8, bass: 0.82, mid: 0.55, treble: 0.5, phase: Math.PI * 3.0, songTimeSec: 8.79 },
    tailPhase: 1.0,
  });

  assert.ok(onBeat.beatPulse > offBeat.beatPulse + 0.35, 'kick hits strongly right on beat phase');
  assert.ok(onBeat.hy > offBeat.hy, 'head nods downward on kick beat');
  assert.ok(onBeat.chest < offBeat.chest, 'chest bounces in sync with bass hit');
});
