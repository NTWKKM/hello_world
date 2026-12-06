import { moveAndCollide, TILE_SIZE } from './physics.js';

export const PLAYER_CONFIG = {
  width: 12,
  height: 24,
  maxRunSpeed: 108,
  maxDashSpeed: 158,
  groundAccel: 920,
  groundDecel: 1050,
  airAccel: 620,
  airDecel: 260,
  jumpVelocity: -252,
  jumpCutMultiplier: 0.48,
  gravityUp: 690,
  gravityDown: 1080,
  maxFallSpeed: 310,
  coyoteFrames: 6,
  jumpBufferFrames: 6,
  landFrames: 6,
  stompBounceVelocity: -205,
};

export function createPlayer(spawnX, spawnY) {
  return {
    x: spawnX,
    y: spawnY,
    w: PLAYER_CONFIG.width,
    h: PLAYER_CONFIG.height,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    onGround: false,
    wasOnGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landTimer: 0,
    dropThrough: false,
    state: 'idle', // idle | run | dash | jump | fall | land | dead
    clip: 'idle_side',
    scaleX: 1,
    scaleY: 1,
    invulnTimer: 0,
    dead: false,
    events: [],
  };
}

export function resetPlayerTo(player, spawnX, spawnY) {
  player.x = spawnX;
  player.y = spawnY;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.wasOnGround = false;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.landTimer = 0;
  player.dropThrough = false;
  player.state = 'idle';
  player.clip = 'idle_side';
  player.scaleX = 1;
  player.scaleY = 1;
  player.dead = false;
  player.events = [];
}

export function stepPlayer(player, input, grid, dt) {
  player.events = [];

  if (player.dead) {
    return;
  }

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }

  player.wasOnGround = player.onGround;

  // Horizontal movement
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dashing = Boolean(input.dash && moveDir !== 0);
  const maxSpeed = dashing ? PLAYER_CONFIG.maxDashSpeed : PLAYER_CONFIG.maxRunSpeed;
  const accel = player.onGround ? PLAYER_CONFIG.groundAccel : PLAYER_CONFIG.airAccel;
  const decel = player.onGround ? PLAYER_CONFIG.groundDecel : PLAYER_CONFIG.airDecel;

  if (moveDir !== 0) {
    player.facing = moveDir;
    const targetVx = moveDir * maxSpeed;
    if (player.vx < targetVx) {
      player.vx = Math.min(targetVx, player.vx + accel * dt);
    } else if (player.vx > targetVx) {
      player.vx = Math.max(targetVx, player.vx - accel * dt);
    }
  } else {
    if (player.vx > 0) {
      player.vx = Math.max(0, player.vx - decel * dt);
    } else if (player.vx < 0) {
      player.vx = Math.min(0, player.vx + decel * dt);
    }
  }

  // Coyote time & jump buffer
  if (player.onGround) {
    player.coyoteTimer = PLAYER_CONFIG.coyoteFrames;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer--;
  }

  if (input.jumpPressed) {
    player.jumpBufferTimer = PLAYER_CONFIG.jumpBufferFrames;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer--;
  }

  // Drop through one-way platforms when holding down + pressing jump
  player.dropThrough = Boolean(input.down && input.jumpPressed && player.onGround);

  // Execute jump
  if (!player.dropThrough && player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = PLAYER_CONFIG.jumpVelocity;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.landTimer = 0;
    player.scaleX = 0.78;
    player.scaleY = 1.24;
    player.events.push('jump');
  }

  // Variable jump height (cut upward velocity on release)
  if (input.jumpReleased && player.vy < 0) {
    player.vy *= PLAYER_CONFIG.jumpCutMultiplier;
  }

  // Gravity (faster on descent)
  const gravity = player.vy < 0 ? PLAYER_CONFIG.gravityUp : PLAYER_CONFIG.gravityDown;
  player.vy = Math.min(PLAYER_CONFIG.maxFallSpeed, player.vy + gravity * dt);

  // Physics collision
  const col = moveAndCollide(player, grid, dt);
  player.onGround = col.onGround;

  // Landing detection
  if (!player.wasOnGround && player.onGround) {
    player.landTimer = PLAYER_CONFIG.landFrames;
    player.scaleX = 1.24;
    player.scaleY = 0.78;
    player.events.push('land');
  } else if (player.landTimer > 0) {
    player.landTimer--;
  }

  // Squash & stretch recovery
  player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 16);
  player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 16);

  // Hazard or pit death
  const worldHeight = grid.length * TILE_SIZE;
  if (col.hitHazard || player.y > worldHeight + 32) {
    player.dead = true;
    player.state = 'dead';
    player.events.push('die');
    return;
  }

  // State machine & animation clip mapping
  if (!player.onGround) {
    if (player.vy < 0) {
      player.state = 'jump';
      player.clip = 'jump_side';
    } else {
      player.state = 'fall';
      player.clip = 'fall_side';
    }
  } else if (player.landTimer > 0 && Math.abs(player.vx) < 20) {
    player.state = 'land';
    player.clip = 'land_side';
  } else if (Math.abs(player.vx) > 8) {
    if (dashing || Math.abs(player.vx) > PLAYER_CONFIG.maxRunSpeed + 6) {
      player.state = 'dash';
      player.clip = 'run_reach_side';
    } else {
      player.state = 'run';
      player.clip = 'run_side';
    }
  } else {
    player.state = 'idle';
    player.clip = 'idle_side';
  }
}
