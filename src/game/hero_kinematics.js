// Pure 360-Degree Articulated Protagonist Kinematics & Pose Solver (Node-safe, zero DOM).
// Computes smooth shortest-angle yaw turning, turn-banking roll, speed-synced 2-bone limb
// stride cycles, idle breathing, jump/double-jump-flip/spring/fall/dash/land pose blending,
// and secondary spring physics for the canvas tote bag and flowing 3D crimson scarf.

const TWO_PI = Math.PI * 2;
const MAX_RUN_SPEED = 295;
const SCARF_SEGMENTS = 6;

export function normalizeAngle(rad) {
  let a = (rad + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

export function shortestAngleDelta(from, to) {
  return normalizeAngle(to - from);
}

export function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function dampAngle(current, target, lambda, dt) {
  return normalizeAngle(current + shortestAngleDelta(current, target) * (1 - Math.exp(-lambda * dt)));
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createHeroAnimState(initialYaw = Math.PI * 0.5) {
  return {
    yaw: normalizeAngle(initialYaw),
    yawVelocity: 0,
    stridePhase: 0,
    idleTime: 0,
    runBlend: 0,
    sprintBlend: 0,
    airBlend: 0,
    riseBlend: 0,
    fallBlend: 0,
    dashBlend: 0,
    springBlend: 0,
    landImpulse: 0,
    flipProgress: 1, // 1 = inactive, [0..1) = active 360 double-jump somersault
    wasGrounded: true,
    prevAirJumps: 1,
    bagSwingX: 0,
    bagSwingZ: 0,
    bagVelX: 0,
    bagVelZ: 0,
    scarfWavePhase: 0,
    scarfSpeedSmooth: 0,
    scarfVySmooth: 0,
  };
}

export function stepHeroKinematics(anim, player, rawDt) {
  const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.0005, 0.05);

  const vx = player.vx || 0;
  const vy = player.vy || 0;
  const vz = player.vz || 0;
  const horizSpeed = Math.hypot(vx, vz);
  const speedNorm = clamp(horizSpeed / MAX_RUN_SPEED, 0, 1.25);
  const grounded = Boolean(player.grounded);
  const dashing = (player.dashTimer || 0) > 0;
  const springLaunch = Boolean(player.springLaunch && !grounded && vy < 40);
  const inWind = Boolean(player.inWind);

  // 1. Continuous 360-degree target facing yaw (local +Z forward -> atan2(dirX, dirZ))
  let dirX = player.faceX;
  let dirZ = player.faceZ;
  if (horizSpeed > 18) {
    dirX = vx / horizSpeed;
    dirZ = vz / horizSpeed;
  }
  const hasDir = Number.isFinite(dirX) && Number.isFinite(dirZ) && Math.hypot(dirX, dirZ) > 0.01;
  const targetYaw = hasDir ? Math.atan2(dirX, dirZ) : anim.yaw;

  const prevYaw = anim.yaw;
  const turnLambda = dashing ? 26 : grounded ? 14.5 : 9.5;
  anim.yaw = dampAngle(anim.yaw, targetYaw, turnLambda, dt);
  const rawYawVel = clamp(shortestAngleDelta(prevYaw, anim.yaw) / dt, -10, 10);
  anim.yawVelocity = damp(anim.yawVelocity, rawYawVel, 12, dt);

  // 2. Detect landing cushion & double-jump somersault transitions
  if (!anim.wasGrounded && grounded) {
    anim.landImpulse = 1.0;
    anim.bagVelX += 5.5;
  }
  anim.wasGrounded = grounded;
  anim.landImpulse = Math.max(0, anim.landImpulse - dt * 5.2);

  const airJumpsLeft = typeof player.airJumpsLeft === 'number' ? player.airJumpsLeft : 1;
  if (!grounded && airJumpsLeft < anim.prevAirJumps && vy < -120 && !dashing) {
    anim.flipProgress = 0;
  }
  anim.prevAirJumps = airJumpsLeft;
  if (grounded || dashing) {
    anim.flipProgress = 1;
  } else if (anim.flipProgress < 1) {
    anim.flipProgress = Math.min(1, anim.flipProgress + dt * 2.85);
  }

  // 3. Smooth state blend weights (no snapping!)
  const movingOnGround = grounded && !dashing && horizSpeed > 12;
  const targetRun = movingOnGround ? clamp((horizSpeed - 10) / 110, 0, 1) : 0;
  const targetSprint = movingOnGround ? clamp((horizSpeed - 180) / 115, 0, 1) : 0;
  const targetAir = !grounded && !dashing ? 1 : 0;
  const targetRise = !grounded && !dashing && vy < -35 ? 1 : 0;
  const targetFall = !grounded && !dashing && vy >= -35 ? 1 : 0;
  const targetDash = dashing ? 1 : 0;
  const targetSpring = springLaunch ? 1 : 0;

  anim.runBlend = damp(anim.runBlend, targetRun, 11, dt);
  anim.sprintBlend = damp(anim.sprintBlend, targetSprint, 9, dt);
  anim.airBlend = damp(anim.airBlend, targetAir, 13, dt);
  anim.riseBlend = damp(anim.riseBlend, targetRise, 12, dt);
  anim.fallBlend = damp(anim.fallBlend, targetFall, 10, dt);
  anim.dashBlend = damp(anim.dashBlend, targetDash, 22, dt);
  anim.springBlend = damp(anim.springBlend, targetSpring, 12, dt);

  // 4. Advance continuous clocks & speed-locked stride phase (natural cadence ~1.75 cycles/sec at full run)
  anim.idleTime += dt;
  if (anim.runBlend > 0.015) {
    const strideRate = 4.6 + clamp(speedNorm, 0, 1.15) * 6.4; // rad/s (~11 rad/s => 1.75 full cycles/sec)
    anim.stridePhase = (anim.stridePhase + strideRate * dt) % TWO_PI;
  } else {
    // Gently return stride phase toward neutral zero when stopped
    const nearestZero = Math.round(anim.stridePhase / Math.PI) * Math.PI;
    anim.stridePhase = damp(anim.stridePhase, nearestZero, 8, dt) % TWO_PI;
  }

  // 5. Compute Idle + Ground Locomotion Base Pose
  const breathe = Math.sin(anim.idleTime * 2.2);
  const idleSway = Math.sin(anim.idleTime * 1.15);

  const phL = anim.stridePhase;
  const phR = anim.stridePhase + Math.PI;
  const sinL = Math.sin(phL);
  const sinR = Math.sin(phR);
  const cosL = Math.cos(phL);
  const cosR = Math.cos(phR);

  const strideAmp = lerp(0.46, 0.92, anim.sprintBlend) * anim.runBlend;
  const kneeLiftAmp = lerp(0.55, 1.12, anim.sprintBlend) * anim.runBlend;

  // Ground leg angles (negative X swings leg forward toward +Z; positive kneeX bends shin backward)
  let lHipX = -sinL * strideAmp;
  let rHipX = -sinR * strideAmp;
  let lKneeX = Math.max(0, -cosL) * kneeLiftAmp + Math.max(0, sinL) * 0.22 * anim.runBlend + 0.06 * (1 - anim.runBlend);
  let rKneeX = Math.max(0, -cosR) * kneeLiftAmp + Math.max(0, sinR) * 0.22 * anim.runBlend + 0.06 * (1 - anim.runBlend);
  let lAnkleX = clamp(cosL * 0.26 * anim.runBlend, -0.3, 0.35);
  let rAnkleX = clamp(cosR * 0.26 * anim.runBlend, -0.3, 0.35);
  let lHipZ = 0.04 * (1 - anim.runBlend);
  let rHipZ = -0.04 * (1 - anim.runBlend);

  // Ground arm angles (opposing legs, relaxed slight elbow curve at idle)
  const armAmp = lerp(0.42, 0.88, anim.sprintBlend) * anim.runBlend;
  let lShX = sinL * armAmp + breathe * 0.03 * (1 - anim.runBlend);
  let rShX = sinR * armAmp - breathe * 0.03 * (1 - anim.runBlend);
  let lShZ = 0.12 + 0.06 * anim.runBlend;
  let rShZ = -(0.12 + 0.06 * anim.runBlend);
  let lElbX = -(0.18 + (0.38 + Math.max(0, -sinL) * 0.58) * anim.runBlend);
  let rElbX = -(0.18 + (0.38 + Math.max(0, -sinR) * 0.58) * anim.runBlend);

  // Ground body posture (bounce, lean, twist, landing crouch)
  const strideBounce = Math.abs(Math.sin(phL)) * lerp(0.06, 0.14, anim.sprintBlend) * anim.runBlend;
  const landCrouch = Math.sin(anim.landImpulse * Math.PI) * 0.24;
  let hipY = strideBounce + breathe * 0.018 * (1 - anim.runBlend) - landCrouch;
  let hipYaw = -sinL * 0.14 * anim.runBlend;
  let torsoPitch = lerp(0.02, 0.14, anim.runBlend) + 0.14 * anim.sprintBlend + landCrouch * 0.7;
  let torsoTwist = sinL * 0.22 * anim.runBlend;
  let bodyPitch = 0;

  // Add landing knee bend
  if (landCrouch > 0.005) {
    lHipX -= landCrouch * 1.4;
    rHipX -= landCrouch * 1.4;
    lKneeX += landCrouch * 2.6;
    rKneeX += landCrouch * 2.6;
    lShZ += landCrouch * 0.6;
    rShZ -= landCrouch * 0.6;
  }

  // 6. Blend Airborne Rise / Jump Pose
  if (anim.riseBlend > 0.005) {
    const t = anim.riseBlend;
    lHipX = lerp(lHipX, -0.82, t);
    lKneeX = lerp(lKneeX, 1.18, t);
    rHipX = lerp(rHipX, 0.28, t);
    rKneeX = lerp(rKneeX, 0.34, t);
    lShX = lerp(lShX, -1.75, t);
    lElbX = lerp(lElbX, -0.42, t);
    lShZ = lerp(lShZ, 0.32, t);
    rShX = lerp(rShX, 0.52, t);
    rElbX = lerp(rElbX, -0.65, t);
    rShZ = lerp(rShZ, -0.28, t);
    torsoPitch = lerp(torsoPitch, 0.08, t);
    hipY = lerp(hipY, 0.08, t);
  }

  // 7. Blend Spring Launch Joy Pose
  if (anim.springBlend > 0.005) {
    const t = anim.springBlend;
    lShX = lerp(lShX, -2.55, t);
    rShX = lerp(rShX, -2.55, t);
    lShZ = lerp(lShZ, 0.48, t);
    rShZ = lerp(rShZ, -0.48, t);
    lElbX = lerp(lElbX, -0.22, t);
    rElbX = lerp(rElbX, -0.22, t);
    lHipX = lerp(lHipX, -0.35, t);
    rHipX = lerp(rHipX, 0.22, t);
    lKneeX = lerp(lKneeX, 0.68, t);
    rKneeX = lerp(rKneeX, 0.24, t);
    torsoPitch = lerp(torsoPitch, -0.14, t);
  }

  // 8. Blend Airborne Fall / Float Pose
  if (anim.fallBlend > 0.005) {
    const t = anim.fallBlend;
    const flutter = Math.sin(anim.idleTime * 8.5);
    lHipX = lerp(lHipX, -0.34 + flutter * 0.12, t);
    lKneeX = lerp(lKneeX, 0.56, t);
    rHipX = lerp(rHipX, 0.14 - flutter * 0.12, t);
    rKneeX = lerp(rKneeX, 0.78, t);
    lShX = lerp(lShX, -0.62 + flutter * 0.14, t);
    rShX = lerp(rShX, -0.58 - flutter * 0.14, t);
    lShZ = lerp(lShZ, 0.72 + flutter * 0.12, t);
    rShZ = lerp(rShZ, -(0.72 - flutter * 0.12), t);
    lElbX = lerp(lElbX, -0.32, t);
    rElbX = lerp(rElbX, -0.32, t);
    torsoPitch = lerp(torsoPitch, 0.10, t);
  }

  // 9. Blend Double-Jump Tucked Somersault
  let flipPitch = 0;
  if (anim.flipProgress < 1) {
    const u = anim.flipProgress;
    // Ease-out cubic spin for crisp gymnastic feel
    const eased = 1 - Math.pow(1 - u, 2.4);
    flipPitch = eased * TWO_PI;
    const tuck = Math.sin(u * Math.PI);
    lHipX = lerp(lHipX, -1.35, tuck * 0.85);
    rHipX = lerp(rHipX, -1.25, tuck * 0.85);
    lKneeX = lerp(lKneeX, 1.85, tuck * 0.85);
    rKneeX = lerp(rKneeX, 1.75, tuck * 0.85);
    lShX = lerp(lShX, -0.85, tuck * 0.8);
    rShX = lerp(rShX, -0.85, tuck * 0.8);
    lElbX = lerp(lElbX, -1.25, tuck * 0.8);
    rElbX = lerp(rElbX, -1.25, tuck * 0.8);
  }

  // 10. Blend High-Speed 3D Dash Pose
  if (anim.dashBlend > 0.005) {
    const t = anim.dashBlend;
    bodyPitch = lerp(bodyPitch, 0.44, t);
    torsoPitch = lerp(torsoPitch, 0.34, t);
    lHipX = lerp(lHipX, -0.78, t);
    lKneeX = lerp(lKneeX, 0.92, t);
    rHipX = lerp(rHipX, 0.86, t);
    rKneeX = lerp(rKneeX, 0.28, t);
    lShX = lerp(lShX, 1.05, t);
    rShX = lerp(rShX, 0.92, t);
    lShZ = lerp(lShZ, 0.24, t);
    rShZ = lerp(rShZ, -0.24, t);
    lElbX = lerp(lElbX, -0.28, t);
    rElbX = lerp(rElbX, -0.28, t);
    hipY = lerp(hipY, 0.05, t);
  }

  // 11. Banking Roll & Expressive Head Tracking
  const turnBank = clamp(-anim.yawVelocity * 0.026 * anim.runBlend, -0.13, 0.13);
  const bodyRoll = turnBank + idleSway * 0.012 * (1 - anim.runBlend) * (1 - anim.airBlend);
  const headYaw = clamp(anim.yawVelocity * 0.065, -0.32, 0.32) + idleSway * 0.055 * (1 - anim.runBlend) * (1 - anim.airBlend);
  const headPitch = clamp(-torsoPitch * 0.45 + (vy < -60 ? -0.14 : vy > 120 ? 0.16 : 0), -0.30, 0.30);

  // 12. Secondary Spring Physics for Canvas Tote Bag
  const targetBagX = clamp(0.18 * anim.runBlend + 0.35 * anim.dashBlend + (vy > 40 ? -0.25 : 0) - sinL * 0.14 * anim.runBlend, -0.45, 0.72);
  const targetBagZ = clamp(-turnBank * 1.45 - 0.06 - 0.05 * anim.runBlend, -0.48, 0.38);
  const bagK = 48;
  const bagDamp = 7.5;
  anim.bagVelX += ((targetBagX - anim.bagSwingX) * bagK - anim.bagVelX * bagDamp) * dt;
  anim.bagVelZ += ((targetBagZ - anim.bagSwingZ) * bagK - anim.bagVelZ * bagDamp) * dt;
  anim.bagSwingX = clamp(anim.bagSwingX + anim.bagVelX * dt, -0.65, 0.85);
  anim.bagSwingZ = clamp(anim.bagSwingZ + anim.bagVelZ * dt, -0.6, 0.55);

  // 13. Secondary Physics for 6-Segment Flowing 3D Crimson Scarf Tail
  anim.scarfSpeedSmooth = damp(anim.scarfSpeedSmooth, dashing ? 1.5 : speedNorm, 9, dt);
  anim.scarfVySmooth = damp(anim.scarfVySmooth, clamp(vy / 550, -1, 1.2), 10, dt);
  const windBoost = inWind ? 0.65 : 0;
  const waveRate = 4.2 + anim.scarfSpeedSmooth * 6.8 + windBoost * 5.0;
  anim.scarfWavePhase = (anim.scarfWavePhase + waveRate * dt) % TWO_PI;

  const scarf = [];
  for (let i = 0; i < SCARF_SEGMENTS; i++) {
    const f = i / (SCARF_SEGMENTS - 1);
    const delay = i * 0.68;
    const wave = Math.sin(anim.scarfWavePhase - delay);
    const crossWave = Math.cos(anim.scarfWavePhase * 0.7 - delay * 0.85);
    // At idle scarf drapes gracefully down-back; running/dashing lifts it horizontally; falling/wind lifts it upward!
    const baseLift = i === 0
      ? lerp(-0.55, 0.18, clamp(anim.scarfSpeedSmooth, 0, 1)) + anim.scarfVySmooth * 0.42 + windBoost * 0.45
      : lerp(-0.18, 0.06, clamp(anim.scarfSpeedSmooth, 0, 1)) + anim.scarfVySmooth * 0.14 + windBoost * 0.16;
    const pitch = baseLift + wave * (0.08 + 0.16 * anim.scarfSpeedSmooth + 0.12 * windBoost) * (0.4 + f * 0.9);
    const yaw = clamp(-anim.yawVelocity * 0.055 * (1 + f), -0.38, 0.38) + crossWave * (0.05 + 0.10 * anim.scarfSpeedSmooth) * (0.3 + f);
    scarf.push({ pitch, yaw });
  }

  // 14. Volume-Preserving 3D Squash & Stretch
  const sqY = clamp(player.squashY || 1, 0.65, 1.4);
  const sqXZ = clamp(player.squashX || (1 / Math.sqrt(sqY)), 0.72, 1.38);

  return {
    yaw: anim.yaw,
    bodyPitch,
    bodyRoll,
    flipPitch,
    hipY,
    hipYaw,
    torsoPitch,
    torsoTwist,
    headYaw,
    headPitch,
    leftLeg: { hipX: lHipX, hipZ: lHipZ, kneeX: lKneeX, ankleX: lAnkleX },
    rightLeg: { hipX: rHipX, hipZ: rHipZ, kneeX: rKneeX, ankleX: rAnkleX },
    leftArm: { shoulderX: lShX, shoulderZ: lShZ, elbowX: lElbX },
    rightArm: { shoulderX: rShX, shoulderZ: rShZ, elbowX: rElbX },
    bag: { swingX: anim.bagSwingX, swingZ: anim.bagSwingZ },
    scarf,
    squashX: sqXZ,
    squashY: sqY,
    squashZ: sqXZ,
    speedNorm,
  };
}
