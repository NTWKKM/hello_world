// 2D Sidescrolling Player Physics (Node-safe, pure logic).
// Implements responsive run/sprint/bike movement, coyote time, jump buffering,
// variable jump height, double jump, and one-way awning/rooftop platform drop-through.

import { WORLD_WIDTH, PLATFORMS, groundYAt } from '../data/world_data.js';
import { createBikeState, stepBikeKinematics } from './bike_kinematics.js';

const GRAVITY = 1380;
const JUMP_VEL = -540;
const DOUBLE_JUMP_VEL = -490;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER = 0.12;

export function createPlayer(x = 240, facing = 1) {
  return {
    x,
    y: groundYAt(x),
    vx: 0,
    vy: 0,
    facing, // 1 = right, -1 = left
    grounded: true,
    onPlatformId: null,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    airJumpsLeft: 1,
    dropTimer: 0,
    stepDist: 0,
    squashX: 1,
    squashY: 1,
    bikeActive: false,
    bike: createBikeState(),
    events: [],
  };
}

export function stepPlayer(player, input, dt) {
  player.events = [];

  const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveX !== 0) {
    // On a bicycle, only flip visual facing once slowed down from opposite momentum (feels like real braking before turning!)
    if (!player.bikeActive || !player.grounded || Math.abs(player.vx) < 75 || Math.sign(player.vx) === moveX) {
      player.facing = moveX;
    }
  }

  const maxSpeed = player.bikeActive
    ? 400
    : input.sprint
      ? 315
      : 215;

  const isBrakingBike = player.bikeActive && player.grounded && moveX !== 0 && player.vx !== 0 && Math.sign(player.vx) !== moveX;
  const accel = player.grounded
    ? (player.bikeActive ? (isBrakingBike ? 1750 : 1280) : 1900)
    : 1150;
  const friction = player.grounded ? (player.bikeActive ? 540 : 1850) : 220;

  if (moveX !== 0) {
    player.vx += moveX * accel * dt;
    if (Math.abs(player.vx) > maxSpeed) {
      player.vx = Math.sign(player.vx) * maxSpeed;
    }
  } else {
    const decel = friction * dt;
    if (Math.abs(player.vx) <= decel) player.vx = 0;
    else player.vx -= Math.sign(player.vx) * decel;
  }

  // Coyote time & jump buffer
  if (player.grounded) {
    player.coyoteTimer = COYOTE_TIME;
    player.airJumpsLeft = 1;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpPressed) {
    player.jumpBufferTimer = JUMP_BUFFER;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  player.dropTimer = Math.max(0, player.dropTimer - dt);

  // Drop through one-way awning/rooftop platform with Down + Jump
  if (input.down && input.jumpPressed && player.onPlatformId) {
    player.dropTimer = 0.24;
    player.grounded = false;
    player.onPlatformId = null;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.y += 4;
  } else if (player.jumpBufferTimer > 0) {
    if (player.coyoteTimer > 0) {
      player.vy = JUMP_VEL;
      player.grounded = false;
      player.onPlatformId = null;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.squashX = 0.84;
      player.squashY = 1.18;
      player.events.push('jump');
    } else if (player.airJumpsLeft > 0) {
      player.vy = DOUBLE_JUMP_VEL;
      player.airJumpsLeft -= 1;
      player.jumpBufferTimer = 0;
      player.squashX = 0.86;
      player.squashY = 1.15;
      player.events.push('airjump');
    }
  }

  // Variable jump height cut when jump key is released early while ascending
  if (!input.jumpHeld && player.vy < -170) {
    player.vy *= 0.56;
  }

  // Integrate horizontal & vertical position
  const prevY = player.y;
  player.vy = Math.min(920, player.vy + GRAVITY * dt);
  player.x = Math.max(24, Math.min(WORLD_WIDTH - 24, player.x + player.vx * dt));
  player.y += player.vy * dt;

  const wasGrounded = player.grounded;
  player.grounded = false;
  player.onPlatformId = null;

  // Check one-way awning / rooftop / viaduct platforms when falling
  if (player.vy >= 0 && player.dropTimer <= 0) {
    for (const pl of PLATFORMS) {
      if (player.x >= pl.x0 && player.x <= pl.x1) {
        if (prevY <= pl.y + 8 && player.y >= pl.y) {
          player.y = pl.y;
          player.vy = 0;
          player.grounded = true;
          player.onPlatformId = pl.id;
          break;
        }
      }
    }
  }

  // Check continuous ground elevation
  const gY = groundYAt(player.x);
  if (!player.grounded && player.y >= gY) {
    player.y = gY;
    player.vy = 0;
    player.grounded = true;
    player.onPlatformId = null;
  }

  // Landing squash & audio cue
  if (!wasGrounded && player.grounded) {
    player.squashX = 1.2;
    player.squashY = 0.8;
    player.events.push('land');
  }

  // Smooth squash-and-stretch recovery
  const sqK = 1 - Math.exp(-14 * dt);
  player.squashX += (1 - player.squashX) * sqK;
  player.squashY += (1 - player.squashY) * sqK;

  if (player.grounded) {
    player.stepDist += Math.abs(player.vx) * dt;
  }

  if (player.bikeActive) {
    stepBikeKinematics(player, input, dt, groundYAt);
  }
}
