import test from 'node:test';
import assert from 'node:assert/strict';
import { computeUmbrellaPose } from './umbrella_kinematics.js';
import { BIKE_GEOM, createBikeState, computeBikePose } from './bike_kinematics.js';

test('umbrella kinematics activate in rain and tilt realistically into oncoming wind and running speed', () => {
  const dry = computeUmbrellaPose({ rainIntensity: 0.2, windX: -120 });
  assert.equal(dry.active, false);

  // Facing right into leftward monsoon wind (-160) & running right (+260) -> strong forward lean (+tilt)
  const intoStorm = computeUmbrellaPose({
    rainIntensity: 0.9,
    facing: 1,
    vx: 260,
    windX: -160,
    grounded: true,
    stepDist: 0,
    time: 0,
  });
  assert.equal(intoStorm.active, true);
  assert.ok(intoStorm.tilt > 0.14 && intoStorm.tilt <= 0.30, `Expected forward storm tilt, got ${intoStorm.tilt}`);

  // Standing with wind pushing from behind (+160 while facing right) -> leans slightly backward compared to headwind
  const tailwind = computeUmbrellaPose({
    rainIntensity: 0.9,
    facing: 1,
    vx: 0,
    windX: 160,
    grounded: true,
    stepDist: 0,
    time: 0,
  });
  assert.ok(tailwind.tilt < intoStorm.tilt - 0.12, `Tailwind tilt (${tailwind.tilt}) should be less forward than headwind (${intoStorm.tilt})`);

  // Landing squash dips the held umbrella downward
  const landed = computeUmbrellaPose({
    rainIntensity: 0.9,
    facing: 1,
    vx: 0,
    squashY: 0.8,
    grounded: true,
    time: 0,
  });
  const neutral = computeUmbrellaPose({
    rainIntensity: 0.9,
    facing: 1,
    vx: 0,
    squashY: 1.0,
    grounded: true,
    time: 0,
  });
  assert.ok(landed.heroGripY > neutral.heroGripY + 1.0, 'Landing squash should dip the umbrella grip downward');
});

test('cycling with an umbrella keeps far hand steering handlebar while raising near hand to grip umbrella', () => {
  const bike = createBikeState();
  bike.lean = 0.4;
  bike.footDown = 0;

  const dryPose = computeBikePose(bike, true, false);
  const rainPose = computeBikePose(bike, true, true);

  // Far hand stays locked on handlebar in both dry and rainy weather
  assert.ok(
    Math.hypot(rainPose.farArm.handX - (BIKE_GEOM.gripX + 1.2), rainPose.farArm.handY - (BIKE_GEOM.gripY - 0.3)) < 1.2,
    'Far hand must remain on the handlebar to steer while holding umbrella',
  );

  // Near hand raises cleanly above the handlebar grip to hold the umbrella at chest/shoulder height
  assert.ok(rainPose.nearArm.handY < dryPose.nearArm.handY - 2.0, 'Near hand should raise to chest/shoulder height to hold umbrella');
  assert.equal(rainPose.hasUmbrella, true);
});
