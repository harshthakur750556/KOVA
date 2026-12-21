import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNearForelegPose,
  computeNekoPose,
  getNekoPalette,
  getNextSceneMarker,
  LOCKED_GINGER_TABBY_COAT,
  NEKO_HEIGHT,
  NEKO_LEDGE_Y,
  NEKO_OVERHANG_PX,
  NEKO_SCENE_MARKERS,
  NEKO_WIDTH,
  shouldDrawNearHindleg,
} from './neko-cat';

test('Neko canvas dimensions and ledge overhang match exact 224x148 design', () => {
  assert.equal(NEKO_WIDTH, 224);
  assert.equal(NEKO_HEIGHT, 148);
  assert.equal(NEKO_LEDGE_Y, 116);
  assert.equal(NEKO_OVERHANG_PX, 32);
});

test('getNekoPalette locks identical ginger tabby + white patch coat colors across day and night themes', () => {
  const day = getNekoPalette(true);
  const night = getNekoPalette(false);

  // Every coat, stripe, patch, eye, nose, mouth, whisker, yarn, and outline token MUST be identical
  for (const key of Object.keys(LOCKED_GINGER_TABBY_COAT) as Array<keyof typeof LOCKED_GINGER_TABBY_COAT>) {
    assert.equal(
      day[key],
      night[key],
      `Expected coat token "${key}" to stay locked identically across light and dark themes`,
    );
  }

  // Confirm warm marmalade orange base, deep cinnamon stripes, crisp white patches & dark espresso outline
  assert.equal(day.F, '#ee8933');
  assert.equal(day.M, '#aa4111');
  assert.equal(day.W, '#fffaf3');
  assert.equal(day.E, '#2e1b11');

  // Ensure zero cold gray tones remain in eyes or mouth interior
  assert.notEqual(day.eyeIris, '#62626c');
  assert.notEqual(day.mouthInterior, '#303037');

  // Only ground & yarn shadows adapt subtly to surface brightness
  assert.notEqual(day.shadow, night.shadow);
  assert.notEqual(day.ballShadow, night.ballShadow);
});

test('idle life cycle cycles through look, groom, stretch, yawn, and sleep', () => {
  const lookPose = computeNekoPose({
    timeSec: 2.0,
    sceneQ: 2.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(lookPose.look > 0.8, 'idle starts looking around curiously');
  assert.equal(lookPose.sleep, 0);

  const groomPose = computeNekoPose({
    timeSec: 8.8,
    sceneQ: 8.8,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(groomPose.groom > 0.8, 'idle enters face-grooming pose with raised paw');
  assert.ok(groomPose.up > 0.35, 'grooming gently perches the chest');

  const stretchPose = computeNekoPose({
    timeSec: 14.0,
    sceneQ: 14.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(stretchPose.stretch > 0.8, 'idle performs deep stretch');

  const yawnPose = computeNekoPose({
    timeSec: 17.8,
    sceneQ: 17.8,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(yawnPose.yawn > 0.8, 'idle yawns');

  const sleepPose = computeNekoPose({
    timeSec: 24.0,
    sceneQ: 24.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(sleepPose.sleep > 0.9, 'idle curls into breathing nap with Zzzs');

  const manualSleep = computeNekoPose({
    timeSec: 29.0,
    sceneQ: 29.0,
    catState: 'playing',
    manualOverride: true,
  });
  assert.ok(manualSleep.sleep > 0.9, 'manual tap override cycles cleanly to nap');
  assert.equal(manualSleep.play, 0);
});

test('getNextSceneMarker advances through look, groom, play, stretch, yawn, nap and wraps to 0', () => {
  assert.equal(NEKO_SCENE_MARKERS.length, 6);
  assert.equal(getNextSceneMarker(0), NEKO_SCENE_MARKERS[1]);
  assert.equal(getNextSceneMarker(5.4), NEKO_SCENE_MARKERS[2]);
  assert.equal(getNextSceneMarker(26.2), 0);
  assert.equal(getNextSceneMarker(33.9), 0);
});

test('computeNekoPose stays calm on silent playback frames and drives yarn bounce, squash, tail & ears with audio', () => {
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
  assert.equal(silent.ballSquash, 0);
  assert.equal(silent.whiskerVib, 0);

  const quiet = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.16, peak: 0.2, bass: 0.14, mid: 0.12, treble: 0.1, phase: Math.PI * 2 * 2.16, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });
  const loud = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.92, peak: 1.0, bass: 0.95, mid: 0.82, treble: 0.85, phase: Math.PI * 2 * 2.16, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });
  const impact = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    // phraseU = 0.676 -> hitT = (0.676 - 0.41)/0.43 = 0.619 (first bounce impact!)
    audio: { amplitude: 0.88, peak: 0.9, bass: 0.9, mid: 0.7, treble: 0.6, phase: Math.PI * 2 * 2.704, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });

  const quietLift = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.16, peak: 0.2, bass: 0.14, mid: 0.12, treble: 0.1, phase: Math.PI * 2 * 1.4, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });
  const loudLift = computeNekoPose({
    timeSec: 4.0,
    sceneQ: 4.0,
    catState: 'playing',
    manualOverride: false,
    audio: { amplitude: 0.92, peak: 1.0, bass: 0.95, mid: 0.82, treble: 0.85, phase: Math.PI * 2 * 1.4, songTimeSec: 12 },
    tailPhase: Math.PI / 2,
  });

  assert.ok(loud.energy > quiet.energy * 4);
  assert.ok(loud.ballY < quiet.ballY, 'louder audio bounces the yarn ball higher');
  assert.ok(impact.ballSquash > 0.6, 'yarn ball squashes visibly on ledge bounce impact');
  assert.ok(loudLift.lift > quietLift.lift, 'louder audio lifts the batting paw higher');
  assert.ok(loud.eyeBoost > quiet.eyeBoost, 'louder peaks widen glossy eyes');
  assert.ok(loud.meow <= 0.24, 'mouth stays cute during playback');
  assert.ok(Math.abs(loud.tailSwing) > Math.abs(quiet.tailSwing), 'bass/amplitude scales tail whip');
  assert.ok(loud.earTwitchLeft > quiet.earTwitchLeft || loud.earTwitchRight > quiet.earTwitchRight);
});

test('computeNekoPose grooves head and chest together cohesively on beat phase', () => {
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
    audio: { amplitude: 0.72, peak: 0.8, bass: 0.82, mid: 0.55, treble: 0.5, phase: Math.PI * 1.0, songTimeSec: 8.79 },
    tailPhase: 1.0,
  });

  assert.ok(onBeat.beatPulse > offBeat.beatPulse + 0.35, 'kick hits strongly right on beat phase');
  assert.ok(onBeat.chest < offBeat.chest, 'chest grooves up on kick beat');
  assert.ok(onBeat.hy < offBeat.hy, 'head grooves cohesively together with chest');
  assert.ok(Math.abs(onBeat.angle) < 0.25, 'head tilt stays smooth and natural');
});

test('computeNearForelegPose smoothly lifts the single near foreleg to the cheek during grooming without extra limbs', () => {
  const idlePose = computeNekoPose({
    timeSec: 2.0,
    sceneQ: 2.0,
    catState: 'idle',
    manualOverride: false,
  });
  const idleForeleg = computeNearForelegPose(idlePose);
  assert.equal(idleForeleg.groomBlend, 0);
  assert.equal(idleForeleg.pawInFrontOfHead, false);
  assert.ok(idleForeleg.py >= 109, 'resting foreleg stays planted on the ledge');

  const groomPose = computeNekoPose({
    timeSec: 8.6,
    sceneQ: 8.6,
    catState: 'idle',
    manualOverride: false,
  });
  const groomForeleg = computeNearForelegPose(groomPose);
  assert.ok(groomForeleg.groomBlend > 0.9, 'near foreleg blends fully into grooming motion');
  assert.equal(groomForeleg.pawInFrontOfHead, true, 'grooming forearm & paw layer cleanly in front of head');
  assert.ok(groomForeleg.py < 92, 'grooming paw rises cleanly beside the face instead of resting on the ledge');
  assert.ok(
    Math.hypot(groomForeleg.px - (groomPose.hx - 7.5), groomForeleg.py - (groomPose.hy + 11.5)) < 8,
    'grooming paw tracks close to mouth/cheek for licking',
  );
  assert.ok(
    groomForeleg.px <= groomForeleg.ex + 4 && groomForeleg.py <= groomForeleg.ey + 16,
    'elbow stays neatly anchored below/behind paw so forearm curves monotonically without S-kinks',
  );
});

test('shouldDrawNearHindleg keeps near hindleg connected during stretch as well as upright poses', () => {
  const loafPose = computeNekoPose({
    timeSec: 2.0,
    sceneQ: 2.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.equal(shouldDrawNearHindleg(loafPose), false);

  const stretchPose = computeNekoPose({
    timeSec: 14.0,
    sceneQ: 14.0,
    catState: 'idle',
    manualOverride: false,
  });
  assert.ok(stretchPose.stretch > 0.8);
  assert.equal(shouldDrawNearHindleg(stretchPose), true);
});
