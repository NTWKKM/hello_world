import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIKE_GEOM, solveTwoBoneIK, createBikeState, stepBikeKinematics, computeBikePose,
} from './bike_kinematics.js';
import { createPlayer, stepPlayer } from './player.js';

const IDLE_INPUT = {
  left: false,
  right: false,
  down: false,
  sprint: false,
  jumpPressed: false,
  jumpHeld: false,
};

test('2-bone analytical leg IK preserves limb lengths and bends knee forward', () => {
  const hipX = 21;
  const hipY = 29;
  const pedalX = 25;
  const pedalY = 41;
  const { thighLen, shinLen } = BIKE_GEOM;

  const res = solveTwoBoneIK(hipX, hipY, pedalX, pedalY, thighLen, shinLen, 1);
  const d1 = Math.hypot(res.jx - hipX, res.jy - hipY);
  const d2 = Math.hypot(res.tx - res.jx, res.ty - res.jy);

  assert.ok(Math.abs(d1 - thighLen) < 0.05, `Thigh length mismatch: ${d1}`);
  assert.ok(Math.abs(d2 - shinLen) < 0.05, `Shin length mismatch: ${d2}`);
  assert.ok(res.jx > Math.max(hipX, pedalX), `Knee should bend forward (+X), got jx=${res.jx}`);
  assert.ok(Number.isFinite(res.jx) && Number.isFinite(res.jy));
});

test('cycling kinematics smoothly transition across stopped foot-down, pedaling, coasting, braking, and airborne states', () => {
  const player = createPlayer(400, 1);
  player.bikeActive = true;

  // 1. Stopped on ground -> foot planted on pavement, upright seated pose
  for (let i = 0; i < 25; i++) stepPlayer(player, IDLE_INPUT, 1 / 60);
  const stoppedPose = computeBikePose(player.bike, player.grounded);
  assert.equal(stoppedPose.mode, 'foot_down');
  assert.ok(Math.abs(stoppedPose.nearLeg.footY - BIKE_GEOM.groundFootY) < 0.5, 'Stopped near foot should rest on ground');
  assert.ok(stoppedPose.lean < 0.25, 'Stopped rider should sit relatively upright');

  // 2. Actively pedaling right -> wheel & crank rotate, foot lifts to pedal, rider leans forward
  const wheel0 = player.bike.wheelAngle;
  const crank0 = player.bike.crankAngle;
  for (let i = 0; i < 40; i++) stepPlayer(player, { ...IDLE_INPUT, right: true }, 1 / 60);
  assert.equal(player.bike.pedaling, true);
  assert.ok(player.bike.footDown < 0.1, 'Foot should lift onto pedal while riding');
  assert.notEqual(player.bike.wheelAngle, wheel0, 'Wheels should rotate while riding');
  assert.notEqual(player.bike.crankAngle, crank0, 'Crank should rotate while pedaling');

  const pedalPose = computeBikePose(player.bike, player.grounded);
  assert.equal(pedalPose.mode, 'pedal');
  assert.ok(pedalPose.lean > stoppedPose.lean + 0.15, 'Rider should lean further forward at speed');
  assert.ok(
    Math.hypot(pedalPose.nearLeg.footX - pedalPose.nearPedal.x, pedalPose.nearLeg.footY - pedalPose.nearPedal.y) < 0.6,
    'Near foot should track the near pedal while pedaling',
  );
  assert.ok(
    Math.hypot(pedalPose.nearArm.handX - BIKE_GEOM.gripX, pedalPose.nearArm.handY - BIKE_GEOM.gripY) < 0.6,
    'Near hand should grip the handlebar',
  );

  // 3. Freewheel coasting (release right while rolling fast) -> wheel keeps spinning, mode switches to coast
  const coastWheelBefore = player.bike.wheelAngle;
  for (let i = 0; i < 12; i++) stepPlayer(player, IDLE_INPUT, 1 / 60);
  assert.equal(player.bike.coasting, true);
  assert.notEqual(player.bike.wheelAngle, coastWheelBefore, 'Wheels must keep spinning while coasting');
  assert.equal(computeBikePose(player.bike, player.grounded).mode, 'coast');

  // 4. Braking (press left while still rolling right) -> enters braking mode before turning around
  stepPlayer(player, { ...IDLE_INPUT, left: true }, 1 / 60);
  assert.equal(player.bike.braking, true);
  assert.equal(computeBikePose(player.bike, player.grounded).mode, 'brake');

  // 5. Bunny-hop jump -> airborne pose with upward nose pitch while ascending
  stepPlayer(player, { ...IDLE_INPUT, right: true, jumpPressed: true, jumpHeld: true }, 1 / 60);
  for (let i = 0; i < 6; i++) stepPlayer(player, { ...IDLE_INPUT, right: true, jumpHeld: true }, 1 / 60);
  assert.equal(player.grounded, false);
  const airPose = computeBikePose(player.bike, player.grounded);
  assert.equal(airPose.mode, 'air');
  assert.ok(airPose.pitch < -0.02, `Ascending bike jump should pitch nose up (negative rad), got ${airPose.pitch}`);
});

test('stepBikeKinematics aligns bike pitch gently to ground slopes', () => {
  const player = createPlayer(500, 1);
  player.bikeActive = true;
  player.bike = createBikeState();
  // Uphill slope going right (groundY decreases as x increases)
  const uphillGround = (x) => -x * 0.08;
  for (let i = 0; i < 30; i++) {
    stepBikeKinematics(player, IDLE_INPUT, 1 / 60, uphillGround);
  }
  assert.ok(player.bike.pitch < -0.04, `Uphill slope should tilt bike nose up, got ${player.bike.pitch}`);
});
