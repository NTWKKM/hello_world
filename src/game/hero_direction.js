// Pure 8-direction camera-relative HD-2D sprite resolver (Node-safe, zero DOM).
// Maps 3D facing vector + active camera yaw into 5 directional sprite buckets
// ('front', 'diag_front', 'side', 'diag_back', 'back') + horizontal flip (+1 / -1)
// with angular hysteresis to prevent boundary flickering, and selects matching clips
// across side.json and hero_dirs.json with continuous action-group phase preservation.

import { selectHeroClip } from '../gfx/cartoon_palette.js';

const SECTOR_SIDE = Math.PI / 8;        // 22.5 deg
const SECTOR_DIAG = (Math.PI * 3) / 8;  // 67.5 deg
const ANGLE_HYSTERESIS = 0.11;          // ~6.3 deg anti-flicker margin
const FLIP_DEADZONE = 0.16;

const DIR_RANGES = {
  front: [-Math.PI * 0.5 - 0.1, -SECTOR_DIAG],
  diag_front: [-SECTOR_DIAG, -SECTOR_SIDE],
  side: [-SECTOR_SIDE, SECTOR_SIDE],
  diag_back: [SECTOR_SIDE, SECTOR_DIAG],
  back: [SECTOR_DIAG, Math.PI * 0.5 + 0.1],
};

function classifyElevation(elevAngle) {
  if (elevAngle >= SECTOR_DIAG) return 'back';
  if (elevAngle >= SECTOR_SIDE) return 'diag_back';
  if (elevAngle <= -SECTOR_DIAG) return 'front';
  if (elevAngle <= -SECTOR_SIDE) return 'diag_front';
  return 'side';
}

export function resolveHeroViewDirection(faceX, faceZ, viewYaw, prevDir = 'side', prevFlip = 1) {
  const fx = Number.isFinite(faceX) ? faceX : 0;
  const fz = Number.isFinite(faceZ) ? faceZ : 0;
  const len = Math.hypot(fx, fz);
  const safeFlip = prevFlip < 0 ? -1 : 1;
  const safeDir = DIR_RANGES[prevDir] ? prevDir : 'side';

  if (len < 1e-4) {
    return { dir: safeDir, flip: safeFlip, screenRight: 0, screenAway: 0 };
  }

  const nx = fx / len;
  const nz = fz / len;
  const yaw = Number.isFinite(viewYaw) ? viewYaw : 0;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  // Camera forward (away from viewer) = (cosY, sinY); screen-right = (-sinY, cosY)
  const screenAway = nx * cosY + nz * sinY;
  const screenRight = -nx * sinY + nz * cosY;

  // Angle from pure side (0) toward pure back (+PI/2) or pure front (-PI/2)
  const elevAngle = Math.atan2(screenAway, Math.abs(screenRight));

  const prevRange = DIR_RANGES[safeDir];
  let dir = safeDir;
  if (elevAngle < prevRange[0] - ANGLE_HYSTERESIS || elevAngle > prevRange[1] + ANGLE_HYSTERESIS) {
    dir = classifyElevation(elevAngle);
  }

  let flip = safeFlip;
  if (Math.abs(screenRight) > FLIP_DEADZONE) {
    flip = screenRight >= 0 ? 1 : -1;
  }

  return { dir, flip, screenRight, screenAway };
}

function classifyActionGroup(sideClip) {
  if (sideClip === 'dash_side') return 'dash';
  if (sideClip === 'spring_launch_side') return 'spring';
  if (sideClip === 'double_jump_side') return 'double_jump';
  if (sideClip === 'jump_side') return 'jump';
  if (sideClip === 'fall_side') return 'fall';
  if (sideClip === 'land_side') return 'land';
  if (sideClip === 'run_side' || sideClip === 'run_reach_side') return 'run';
  return 'idle';
}

export function selectDirectionalHeroClip(player, dir, hasDirSheet = true) {
  const base = selectHeroClip(player);
  const actionGroup = classifyActionGroup(base.clip);

  if (!hasDirSheet || dir === 'side' || !DIR_RANGES[dir]) {
    return {
      sheet: 'side',
      clip: base.clip,
      speed: base.speed,
      actionGroup,
    };
  }

  const isBack = dir === 'back' || dir === 'diag_back';

  if (actionGroup === 'dash') {
    return { sheet: 'dirs', clip: isBack ? 'dash_back' : 'dash_front', speed: 1.0, actionGroup };
  }
  if (actionGroup === 'spring' || actionGroup === 'double_jump' || actionGroup === 'jump') {
    return { sheet: 'dirs', clip: isBack ? 'jump_back' : 'jump_front', speed: 1.0, actionGroup };
  }
  if (actionGroup === 'fall') {
    return { sheet: 'dirs', clip: isBack ? 'fall_back' : 'fall_front', speed: 1.0, actionGroup };
  }
  if (actionGroup === 'land') {
    return { sheet: 'dirs', clip: isBack ? 'land_back' : 'land_front', speed: 1.0, actionGroup };
  }
  if (actionGroup === 'run') {
    const absSpeed = Math.hypot(player.vx || 0, player.vz || 0);
    const runSpeed = absSpeed > 245 ? 1.12 : Math.max(0.72, Math.min(1.06, base.speed));
    const runClip =
      dir === 'front' ? 'run_front'
        : dir === 'back' ? 'run_back'
          : dir === 'diag_front' ? 'run_diag_front'
            : 'run_diag_back';
    return {
      sheet: 'dirs',
      clip: runClip,
      speed: runSpeed,
      actionGroup,
    };
  }

  const idleClip =
    dir === 'front' ? 'idle_front'
      : dir === 'back' ? 'idle_back'
        : dir === 'diag_front' ? 'idle_diag_front'
          : 'idle_diag_back';

  return { sheet: 'dirs', clip: idleClip, speed: 1.0, actionGroup: 'idle' };
}

// Straight axial views ('front' and 'back') are symmetrical/canonical and should not flip horizontally.
export function resolveSpriteRenderFlip(dir, flip) {
  if (dir === 'front' || dir === 'back') return 1;
  return flip < 0 ? -1 : 1;
}

// Select the matching clip in side.json or hero_dirs.json from exploration player state
export function selectOpenWorldHeroClip(player, dir, hasDirSheet = true) {
  const speed = Math.hypot(player.vx || 0, player.vz || 0);
  const isBack = dir === 'back' || dir === 'diag_back';
  const useSide = !hasDirSheet || dir === 'side' || !DIR_RANGES[dir];

  // Airborne jump, dedicated two-handed paraglider hang, or composed fall
  if (!player.grounded) {
    if (player.gliding) {
      if (useSide) return { sheet: 'side', clip: 'glide_side', speed: 0.9, group: 'glide' };
      return { sheet: 'dirs', clip: isBack ? 'glide_back' : 'glide_front', speed: 0.9, group: 'glide' };
    }
    if ((player.vy || 0) > 1.0) {
      if (useSide) return { sheet: 'side', clip: 'jump_side', speed: 0.95, group: 'jump' };
      return { sheet: 'dirs', clip: isBack ? 'jump_back' : 'jump_front', speed: 0.95, group: 'jump' };
    }
    if (useSide) return { sheet: 'side', clip: 'fall_side', speed: 0.9, group: 'fall' };
    return { sheet: 'dirs', clip: isBack ? 'fall_back' : 'fall_front', speed: 0.9, group: 'fall' };
  }

  // Inspecting keepsakes, attuning anchors, or resting at Fairy Springs uses calm forward-leaning stance
  if (player.bowTimer > 0) {
    if (useSide) return { sheet: 'side', clip: 'inspect_side', speed: 0.75, group: 'inspect' };
    return { sheet: 'dirs', clip: isBack ? 'land_back' : 'land_front', speed: 0.75, group: 'inspect' };
  }

  // Smooth cushioned landing absorption right after touchdown (unless already breaking into a brisk run)
  if ((player.landTimer || 0) > 0 && speed < 3.6) {
    if (useSide) return { sheet: 'side', clip: 'land_side', speed: 1.0, group: 'land' };
    return { sheet: 'dirs', clip: isBack ? 'land_back' : 'land_front', speed: 1.0, group: 'land' };
  }

  // Walking / Jogging / Sprinting across all 5 directional buckets with speed-proportional natural cadence
  if (speed > 0.55) {
    const runSpd = player.sprinting
      ? 1.18
      : Math.max(0.58, Math.min(1.06, 0.45 + (speed / 7.4) * 0.58));
    if (useSide) {
      return {
        sheet: 'side',
        clip: player.sprinting ? 'run_reach_side' : 'run_side',
        speed: runSpd,
        group: 'run',
      };
    }
    const runClip =
      dir === 'front' ? 'run_front'
        : dir === 'back' ? 'run_back'
          : dir === 'diag_front' ? 'run_diag_front'
            : 'run_diag_back';
    return {
      sheet: 'dirs',
      clip: runClip,
      speed: runSpd,
      group: 'run',
    };
  }

  // Grounded Idle across all 5 directional buckets
  if (useSide) return { sheet: 'side', clip: 'idle_side', speed: 0.95, group: 'idle' };
  const idleClip =
    dir === 'front' ? 'idle_front'
      : dir === 'back' ? 'idle_back'
        : dir === 'diag_front' ? 'idle_diag_front'
          : 'idle_diag_back';
  return { sheet: 'dirs', clip: idleClip, speed: 0.95, group: 'idle' };
}
