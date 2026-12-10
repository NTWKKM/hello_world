// Pure 2D Umbrella Holding Physics & Kinematics (Node-safe, zero DOM).
// Computes realistic wind-leaning tilt, running headwind lean, stride bob, jump lift,
// and exact hand-grip anchoring so umbrellas are physically held—never floating above heads.

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export const UMBRELLA_RAIN_THRESHOLD = 0.45;

// Compute realistic held-umbrella pose in local facing-right coordinates (+X forward, +Y down).
// Positive tilt leans the canopy forward (+X) to shield the face from oncoming rain/wind.
export function computeUmbrellaPose({
  vx = 0,
  vy = 0,
  facing = 1,
  grounded = true,
  stepDist = 0,
  squashY = 1,
  bikeActive = false,
  windX = 0,
  rainIntensity = 0,
  time = 0,
} = {}) {
  const active = rainIntensity > UMBRELLA_RAIN_THRESHOLD;
  const dir = facing >= 0 ? 1 : -1;
  const speed = Math.abs(vx);

  // Relative headwind hitting the actor's face (+ = rain blowing into face -> lean umbrella forward)
  const windIntoFace = -(windX * dir);
  const runIntoRain = (vx * dir) * (bikeActive ? 0.42 : 0.55);
  const apparentHeadwind = windIntoFace * 0.65 + runIntoRain;

  // Natural human tilt angle (gentle forward brace in headwind/running, subtle flutter in storm gusts)
  const gust = Math.sin(time * 5.2 + stepDist * 0.04) * (0.018 + Math.min(0.025, Math.abs(windX) * 0.00012));
  let tilt = clamp(apparentHeadwind * 0.00085 + 0.04 + gust, -0.22, 0.30);

  if (!grounded) {
    // Rising jump lifts canopy back slightly; falling pulls it slightly forward
    tilt = clamp(tilt + clamp(vy * 0.00018, -0.09, 0.09), -0.26, 0.32);
  }

  // Stride bob while walking/running, breathing settle when idle, plus landing squash dip
  let bobY = 0;
  let swayX = 0;
  if (grounded && !bikeActive && speed > 16) {
    const walkAmp = Math.min(2.4, 0.8 + speed / 150);
    bobY = Math.sin(stepDist * 0.14) * walkAmp;
    swayX = Math.cos(stepDist * 0.14) * (walkAmp * 0.45);
  } else if (!bikeActive) {
    bobY = Math.sin(time * 2.4) * 0.7;
  }

  const landDip = (1 - squashY) * 10;
  const runForwardReach = !bikeActive && grounded ? clamp((vx * dir) / 300, -0.2, 1) * 3.0 : 0;

  return {
    active,
    tilt,
    bobY: bobY + landDip,
    swayX: swayX + runForwardReach,
    // Hand grip position in 2x screen px for on-foot hero (front shoulder -> chest-height grip)
    heroGripX: 9 + swayX + runForwardReach,
    heroGripY: -49 + bobY + landDip,
  };
}
