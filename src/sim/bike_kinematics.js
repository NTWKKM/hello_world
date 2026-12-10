// Pure 2D Bicycle Kinematics & 2-Bone Analytical Leg IK (Node-safe, zero DOM).
// Shared geometry constants (in 1x logical pixels, rendered at 2x screen scale) guarantee
// the rider's hips stay planted on the saddle, hands grip the handlebars, feet track the
// spinning crank pedals (or plant firmly on the ground when stopped), and knees bend naturally.

const TWO_PI = Math.PI * 2;

export const BIKE_GEOM = {
  // Offscreen sprite dimensions (1x logical px -> 2x screen px = 120x114)
  width: 60,
  height: 57,
  anchorX: 29,
  anchorY: 54,

  // Ground & wheel hubs (8px wheel radius -> tires sit flush at y=54)
  groundY: 54,
  wheelRadius: 8,
  rearHubX: 14,
  frontHubX: 43,
  hubY: 46,

  // Bottom bracket raised slightly for crisp ground clearance under lowest pedal
  bbX: 25,
  bbY: 44.5,
  crankRadius: 4.4,

  // Spacious vintage city-bike cockpit (saddle -> handlebar grip = ~14.5px)
  saddleX: 19.5,
  saddleY: 31,
  headTopX: 37.5,
  headTopY: 26,
  gripX: 33.5,
  gripY: 23.5,

  // Seated rider anatomy (matches ~41px tall protagonist in assets/sprites/hd/side.png)
  thighLen: 11.3,
  shinLen: 11.3,
  torsoLen: 12.6,
  upperArmLen: 6.8,
  forearmLen: 6.8,
  groundFootX: 23.5,
  groundFootY: 52.2,
};

function wrapAngle(a) {
  let r = a % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r;
}

function shortestAngleDiff(from, to) {
  let d = (to - from) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Analytical 2-bone Inverse Kinematics in 2D (facing right, +X forward, +Y downward).
// bendSign = +1 bends the joint forward (knee), bendSign = -1 bends the joint downward/back (elbow).
export function solveTwoBoneIK(ax, ay, bx, by, len1, len2, bendSign = 1) {
  const dx = bx - ax;
  const dy = by - ay;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.max(0.5, Math.abs(len1 - len2) + 0.25);
  const maxDist = Math.max(minDist, len1 + len2 - 0.15);
  const dist = clamp(rawDist, minDist, maxDist);

  const ux = rawDist > 1e-4 ? dx / rawDist : 0;
  const uy = rawDist > 1e-4 ? dy / rawDist : 1;

  // Law of cosines for distance along (A -> B) and perpendicular offset
  const along = (len1 * len1 - len2 * len2 + dist * dist) / (2 * dist);
  const perpSq = Math.max(0, len1 * len1 - along * along);
  const perp = Math.sqrt(perpSq);

  // Perpendicular vector pointing forward (+X when limb points mostly downward +Y)
  const px = uy * bendSign;
  const py = -ux * bendSign;

  return {
    jx: ax + ux * along + px * perp,
    jy: ay + uy * along + py * perp,
    tx: ax + ux * dist,
    ty: ay + uy * dist,
  };
}

export function createBikeState() {
  return {
    wheelAngle: 0,
    crankAngle: 0.35, // Comfortable starting angle (far foot resting high, near foot ready)
    lean: 0.15,
    pitch: 0,
    footDown: 1, // 1 = stopped with near foot planted on ground, 0 = feet on pedals
    cadenceBob: 0,
    pedaling: false,
    coasting: false,
    braking: false,
  };
}

// Step bicycle kinematics inside player physics update (deterministic, Node-safe).
export function stepBikeKinematics(player, input, dt, groundYAtFn) {
  if (!player.bike) player.bike = createBikeState();
  const b = player.bike;
  if (!player.bikeActive || dt <= 0) return;

  const facing = player.facing || 1;
  const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const forwardSpeed = player.vx * facing;
  const absSpeed = Math.abs(player.vx);

  // 1. Wheel rotation directly from real linear travel (2x screen px -> 16px screen radius)
  const screenWheelRadius = BIKE_GEOM.wheelRadius * 2;
  const wheelDelta = (forwardSpeed * dt) / screenWheelRadius;
  b.wheelAngle = wrapAngle(b.wheelAngle + wheelDelta);

  // 2. Riding mode flags: pedaling vs coasting (freewheel) vs braking vs stopped
  const activelyPushing = moveX !== 0 && moveX === facing;
  const braking = player.grounded && moveX !== 0 && moveX !== Math.sign(player.vx) && absSpeed > 35;
  const moving = absSpeed > 18;
  const pedaling = player.grounded && activelyPushing && absSpeed > 8;
  const coasting = player.grounded && moving && !pedaling && !braking;

  b.pedaling = pedaling;
  b.coasting = coasting;
  b.braking = braking;

  // 3. Crank angle: drives proportionally to speed while pedaling; settles comfortably when coasting/stopped
  if (pedaling) {
    // Realistic city-bike gear ratio (~0.56 crank revolutions per wheel revolution)
    const crankRate = Math.max(2.6, (absSpeed / screenWheelRadius) * 0.56);
    b.crankAngle = wrapAngle(b.crankAngle + crankRate * dt);
  } else if (!player.grounded) {
    // Airborne bunny-hop: brace level pedals (near pedal slightly forward-down)
    const diff = shortestAngleDiff(b.crankAngle, 0.25);
    b.crankAngle = wrapAngle(b.crankAngle + diff * (1 - Math.exp(-8 * dt)));
  } else if (coasting || braking) {
    // Freewheel coasting: crank gently settles to level cruising stance (front foot forward)
    const diff = shortestAngleDiff(b.crankAngle, 0.18);
    b.crankAngle = wrapAngle(b.crankAngle + diff * (1 - Math.exp(-5.5 * dt)));
  } else {
    // Stopped with near foot down: far pedal stays comfortably lifted ready to push off
    const diff = shortestAngleDiff(b.crankAngle, 0.65);
    b.crankAngle = wrapAngle(b.crankAngle + diff * (1 - Math.exp(-6 * dt)));
  }

  // 4. Foot-down blend (plant near foot on ground when nearly stopped & grounded)
  const wantFootDown = player.grounded && absSpeed < 20 && !activelyPushing ? 1 : 0;
  b.footDown += (wantFootDown - b.footDown) * (1 - Math.exp(-13 * dt));
  if (Math.abs(b.footDown - wantFootDown) < 0.01) b.footDown = wantFootDown;

  // 5. Torso lean: upright when stopped/braking, natural athletic lean when cruising/sprinting
  const speedRatio = clamp(absSpeed / 400, 0, 1);
  let targetLean = 0.14;
  if (!player.grounded) targetLean = 0.42;
  else if (braking) targetLean = 0.05;
  else if (pedaling) targetLean = 0.26 + speedRatio * 0.34;
  else if (coasting) targetLean = 0.20 + speedRatio * 0.18;
  b.lean += (targetLean - b.lean) * (1 - Math.exp(-9 * dt));

  // 6. Subtle torso/hip cadence pulse synchronized to each pedal power stroke
  const targetBob = pedaling ? Math.sin(b.crankAngle * 2) * (0.45 + speedRatio * 0.55) : 0;
  b.cadenceBob += (targetBob - b.cadenceBob) * (1 - Math.exp(-14 * dt));

  // 7. Ground slope & jump pitch alignment (gentle, crisp limits)
  let targetPitch = 0;
  if (!player.grounded) {
    // Nose up on bunny-hop ascent, levels gently on descent
    targetPitch = clamp(player.vy * 0.00028, -0.15, 0.09);
  } else if (typeof groundYAtFn === 'function') {
    const sampleDx = 20;
    const yBack = groundYAtFn(player.x - sampleDx * facing);
    const yFront = groundYAtFn(player.x + sampleDx * facing);
    const slope = Math.atan2(yFront - yBack, sampleDx * 2);
    const brakeKick = braking ? -0.045 : 0;
    targetPitch = clamp(slope + brakeKick, -0.12, 0.12);
  }
  b.pitch += (targetPitch - b.pitch) * (1 - Math.exp(-11 * dt));
}

// Compute complete joint coordinates in 1x logical sprite space for any bike state.
// When hasUmbrella is true, the far hand steers the handlebar while the near hand raises to grip the umbrella handle.
export function computeBikePose(bikeState, grounded = true, hasUmbrella = false) {
  const b = bikeState || createBikeState();
  const G = BIKE_GEOM;
  const lean = clamp(b.lean ?? 0.2, 0, 1);
  const footDown = grounded ? clamp(b.footDown ?? 0, 0, 1) : 0;
  const bob = b.cadenceBob ?? 0;

  // Mode classification (drives visual details & sprite cache quantization)
  let mode = 'pedal';
  if (!grounded) mode = 'air';
  else if (footDown > 0.55) mode = 'foot_down';
  else if (b.braking) mode = 'brake';
  else if (b.coasting) mode = 'coast';

  // Hip sits cleanly on the vintage saddle (lifts slightly during bunny-hop)
  const airLift = !grounded ? -1.4 : 0;
  const hipX = G.saddleX + lean * 1.1;
  const hipY = G.saddleY - 0.8 + bob * 0.55 + airLift;

  // Poised, uncramped torso leaning naturally toward the handlebars
  const shoulderX = hipX + 1.8 + lean * 3.8;
  const shoulderY = hipY - G.torsoLen + lean * 1.2 + bob * 0.35;

  // Head sits cleanly above neck & shoulders looking ahead down the street
  const headX = shoulderX + 1.2 + lean * 0.6;
  const headY = shoulderY - 9.0 + lean * 0.35;

  // Crank pedal positions (far pedal is 180 deg opposite near pedal)
  const crank = b.crankAngle || 0;
  const nearPedalX = G.bbX + Math.cos(crank) * G.crankRadius;
  const nearPedalY = G.bbY + Math.sin(crank) * G.crankRadius;
  const farPedalX = G.bbX + Math.cos(crank + Math.PI) * G.crankRadius;
  const farPedalY = G.bbY + Math.sin(crank + Math.PI) * G.crankRadius;

  // Near foot either tracks near pedal or plants firmly onto the pavement when stopped
  const nearFootX = nearPedalX * (1 - footDown) + G.groundFootX * footDown;
  const nearFootY = nearPedalY * (1 - footDown) + G.groundFootY * footDown;

  // Solve 2-bone IK for both legs (knees bend forward: bendSign = +1)
  const farLeg = solveTwoBoneIK(hipX + 0.6, hipY + 0.4, farPedalX, farPedalY, G.thighLen, G.shinLen, 1);
  const nearLeg = solveTwoBoneIK(hipX - 0.4, hipY + 0.4, nearFootX, nearFootY, G.thighLen, G.shinLen, 1);

  // Far arm always grips the handlebar to steer; near arm either grips handlebar or holds the umbrella!
  const gripX = G.gripX;
  const gripY = G.gripY;
  const umbGripX = shoulderX + 5.4;
  const umbGripY = shoulderY + 1.4;
  const nearTargetX = hasUmbrella ? umbGripX : gripX;
  const nearTargetY = hasUmbrella ? umbGripY : gripY;

  const farArm = solveTwoBoneIK(shoulderX + 1.6, shoulderY + 1.8, gripX + 1.2, gripY - 0.3, G.upperArmLen, G.forearmLen, -1);
  const nearArm = solveTwoBoneIK(shoulderX - 0.8, shoulderY + 2.2, nearTargetX, nearTargetY, G.upperArmLen, G.forearmLen, -1);

  return {
    mode,
    lean,
    footDown,
    hasUmbrella,
    pitch: b.pitch || 0,
    wheelAngle: b.wheelAngle || 0,
    crankAngle: crank,
    hip: { x: hipX, y: hipY },
    shoulder: { x: shoulderX, y: shoulderY },
    head: { x: headX, y: headY },
    grip: { x: gripX, y: gripY },
    umbrellaGrip: { x: nearArm.tx, y: nearArm.ty },
    nearPedal: { x: nearPedalX, y: nearPedalY },
    farPedal: { x: farPedalX, y: farPedalY },
    farLeg: {
      hipX: hipX + 0.6, hipY: hipY + 0.4,
      kneeX: farLeg.jx, kneeY: farLeg.jy,
      footX: farLeg.tx, footY: farLeg.ty,
    },
    nearLeg: {
      hipX: hipX - 0.4, hipY: hipY + 0.4,
      kneeX: nearLeg.jx, kneeY: nearLeg.jy,
      footX: nearLeg.tx, footY: nearLeg.ty,
    },
    farArm: {
      shX: shoulderX + 1.6, shY: shoulderY + 1.8,
      elX: farArm.jx, elY: farArm.jy,
      handX: farArm.tx, handY: farArm.ty,
    },
    nearArm: {
      shX: shoulderX - 0.8, shY: shoulderY + 2.2,
      elX: nearArm.jx, elY: nearArm.jy,
      handX: nearArm.tx, handY: nearArm.ty,
    },
  };
}
