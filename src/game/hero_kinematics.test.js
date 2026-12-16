import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAngle,
  shortestAngleDelta,
  dampAngle,
  createHeroAnimState,
  stepHeroKinematics,
} from './hero_kinematics.js';

function basePlayer(overrides = {}) {
  return {
    vx: 0,
    vy: 0,
    vz: 0,
    faceX: 1,
    faceZ: 0,
    grounded: true,
    dashTimer: 0,
    airJumpsLeft: 1,
    springLaunch: false,
    inWind: false,
    squashX: 1,
    squashY: 1,
    ...overrides,
  };
}

test('angle helpers wrap smoothly and pick shortest path across +/-PI boundary', () => {
  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-6 || Math.abs(normalizeAngle(Math.PI * 3) + Math.PI) < 1e-6);
  const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(delta - 0.2) < 1e-6, `expected +0.2 across seam, got ${delta}`);

  const damped = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 20, 0.05);
  assert.ok(Math.abs(shortestAngleDelta(damped, -Math.PI + 0.1)) < 0.15);
});

test('hero faces any 360-degree direction smoothly across cardinal and diagonal vectors', () => {
  const directions = [
    { x: 1, z: 0, yaw: Math.PI * 0.5 },       // East (+X)
    { x: 0, z: 1, yaw: 0 },                   // South (+Z toward camera)
    { x: -1, z: 0, yaw: -Math.PI * 0.5 },     // West (-X)
    { x: 0, z: -1, yaw: Math.PI },            // North (-Z away from camera)
    { x: Math.SQRT1_2, z: Math.SQRT1_2, yaw: Math.PI * 0.25 }, // SE diagonal
    { x: -Math.SQRT1_2, z: -Math.SQRT1_2, yaw: -Math.PI * 0.75 }, // NW diagonal
  ];

  const anim = createHeroAnimState();
  for (const d of directions) {
    let pose;
    for (let i = 0; i < 45; i++) {
      pose = stepHeroKinematics(anim, basePlayer({ vx: d.x * 260, vz: d.z * 260, faceX: d.x, faceZ: d.z }), 1 / 60);
    }
    const err = Math.abs(shortestAngleDelta(pose.yaw, d.yaw));
    assert.ok(err < 0.03, `expected yaw near ${d.yaw}, got ${pose.yaw} (err=${err})`);
  }
});

test('running produces opposing leg/arm stride, forward lean, and flowing scarf lift', () => {
  const anim = createHeroAnimState();
  let idlePose;
  for (let i = 0; i < 30; i++) {
    idlePose = stepHeroKinematics(anim, basePlayer(), 1 / 60);
  }
  assert.ok(idlePose.torsoPitch < 0.05, 'idle stands upright');
  assert.equal(idlePose.scarf.length, 6);

  let runPose;
  let maxLegDiff = 0;
  for (let i = 0; i < 40; i++) {
    runPose = stepHeroKinematics(anim, basePlayer({ vx: 295, vz: 0, faceX: 1, faceZ: 0 }), 1 / 60);
    maxLegDiff = Math.max(maxLegDiff, Math.abs(runPose.leftLeg.hipX - runPose.rightLeg.hipX));
  }
  assert.ok(maxLegDiff > 0.9, `legs should stride cleanly in opposition, maxDiff=${maxLegDiff}`);
  assert.ok(runPose.torsoPitch > 0.2, 'running leans torso forward');
  assert.ok(runPose.scarf[0].pitch > idlePose.scarf[0].pitch, 'scarf lifts when running');
});

test('double jump triggers smooth 360-degree forward somersault and resets on landing', () => {
  const anim = createHeroAnimState();
  // Normal jump
  stepHeroKinematics(anim, basePlayer({ grounded: false, vy: -520, airJumpsLeft: 1 }), 1 / 60);
  assert.equal(anim.flipProgress, 1, 'first jump does not somersault');

  // Double jump triggers flip
  const pStart = stepHeroKinematics(anim, basePlayer({ grounded: false, vy: -500, airJumpsLeft: 0 }), 1 / 60);
  assert.ok(pStart.flipPitch > 0 && pStart.flipPitch < Math.PI * 2, 'double jump begins forward flip');

  // Mid-flip
  let midFlip = 0;
  for (let i = 0; i < 10; i++) {
    const p = stepHeroKinematics(anim, basePlayer({ grounded: false, vy: -260, airJumpsLeft: 0 }), 1 / 60);
    midFlip = p.flipPitch;
  }
  assert.ok(midFlip > Math.PI * 0.5, `flip should advance smoothly, got ${midFlip}`);

  // Landing resets flip and triggers cushion impulse
  const pLand = stepHeroKinematics(anim, basePlayer({ grounded: true, vy: 0, airJumpsLeft: 1 }), 1 / 60);
  assert.equal(pLand.flipPitch, 0);
  assert.ok(anim.landImpulse > 0.5, 'landing triggers cushion impulse');
});

test('dash pose leans aggressively forward and keeps all pose outputs finite', () => {
  const anim = createHeroAnimState();
  let pose;
  for (let i = 0; i < 10; i++) {
    pose = stepHeroKinematics(anim, basePlayer({ vx: 660, vz: 0, grounded: false, dashTimer: 0.12 }), 1 / 60);
  }
  assert.ok(pose.bodyPitch > 0.3, 'dash pitches body forward');
  assert.ok(pose.leftArm.shoulderX > 0.6, 'dash sweeps arms backward');
  assert.ok(Number.isFinite(pose.hipY) && Number.isFinite(pose.bag.swingX));
});
