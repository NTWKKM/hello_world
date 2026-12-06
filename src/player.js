import { moveAndCollide, TILE_SIZE } from './physics.js';

export const PLAYER_CONFIG = {
  width: 12,
  height: 24,
  maxRunSpeed: 108,
  maxDashSpeed: 158,
  impulseDashSpeed: 285,
  impulseDashDuration: 0.16,
  impulseDashCooldown: 0.32,
  slashDuration: 0.16,
  slashCooldown: 0.24,
  wallSlideSpeed: 56,
  wallJumpVx: 155,
  wallJumpVy: -242,
  waterGravity: 190,
  waterMaxFall: 75,
  waterSwimVy: -145,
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
    hp: 5,
    maxHp: 5,
    soul: 0,
    dashTimer: 0,
    dashCooldown: 0,
    canAirDash: true,
    dashTrail: [],
    slashTimer: 0,
    slashCooldown: 0,
    slashDir: 'side',
    slashHitIds: new Set(),
    wallSlideDir: 0,
    inWater: false,
    wasInWater: false,
    animTime: 0,
    state: 'idle', // idle | run | dash | jump | fall | land | wall | swim | dead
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
  player.hp = player.maxHp;
  player.dashTimer = 0;
  player.dashCooldown = 0;
  player.canAirDash = true;
  player.dashTrail = [];
  player.slashTimer = 0;
  player.slashCooldown = 0;
  player.wallSlideDir = 0;
  player.inWater = false;
  player.wasInWater = false;
  player.state = 'idle';
  player.clip = 'idle_side';
  player.scaleX = 1;
  player.scaleY = 1;
  player.dead = false;
  player.events = [];
}

export function getSlashHitbox(player) {
  if (player.slashTimer <= 0) return null;
  if (player.slashDir === 'down') {
    return {
      x: player.x - 10,
      y: player.y + player.h - 2,
      w: player.w + 20,
      h: 22,
    };
  }
  const reach = 26;
  return {
    x: player.facing > 0 ? player.x + player.w - 2 : player.x - reach + 2,
    y: player.y + 2,
    w: reach,
    h: player.h - 4,
  };
}

export function damagePlayer(player, amount = 1, knockDir = 0) {
  if (player.dead || player.invulnTimer > 0) return false;
  player.hp = Math.max(0, player.hp - amount);
  player.invulnTimer = 1.05;
  if (player.hp <= 0) {
    player.dead = true;
    player.state = 'dead';
    player.events.push('die');
  } else {
    player.vy = -165;
    player.vx = (knockDir || -player.facing) * 120;
    player.events.push('hurt');
  }
  return true;
}

export function stepPlayer(player, input, grid, dt) {
  player.events = [];

  if (player.dead) {
    return;
  }

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }
  if (player.slashTimer > 0) {
    player.slashTimer = Math.max(0, player.slashTimer - dt);
  }
  if (player.slashCooldown > 0) {
    player.slashCooldown = Math.max(0, player.slashCooldown - dt);
  }
  player.animTime += dt;

  // Decay dash trail afterimages
  for (let i = player.dashTrail.length - 1; i >= 0; i--) {
    player.dashTrail[i].life -= dt;
    if (player.dashTrail[i].life <= 0) player.dashTrail.splice(i, 1);
  }

  player.wasOnGround = player.onGround;
  player.wasInWater = player.inWater;

  // Trigger needle slash
  if (input.attackPressed && player.slashCooldown <= 0) {
    player.slashTimer = PLAYER_CONFIG.slashDuration;
    player.slashCooldown = PLAYER_CONFIG.slashCooldown;
    player.slashDir = !player.onGround && input.down ? 'down' : 'side';
    player.slashHitIds = new Set();
    player.events.push('slash');
  }

  // Trigger impulse dash
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0) {
    player.facing = moveDir;
  }

  if (
    input.dashPressed &&
    player.dashCooldown <= 0 &&
    (player.onGround || player.canAirDash || player.wallSlideDir !== 0)
  ) {
    if (player.wallSlideDir !== 0 && !player.onGround) {
      player.facing = -player.wallSlideDir;
    }
    player.dashTimer = PLAYER_CONFIG.impulseDashDuration;
    player.dashCooldown = PLAYER_CONFIG.impulseDashCooldown;
    if (!player.onGround) player.canAirDash = false;
    player.vx = player.facing * PLAYER_CONFIG.impulseDashSpeed;
    player.vy = 0;
    player.scaleX = 1.28;
    player.scaleY = 0.78;
    player.events.push('dash');
  }

  const dashing = Boolean((input.dash && moveDir !== 0) || player.dashTimer > 0);

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.facing * PLAYER_CONFIG.impulseDashSpeed;
    player.vy = 0;
    player.dashTrail.push({
      x: player.x,
      y: player.y,
      facing: player.facing,
      life: 0.18,
      maxLife: 0.18,
    });
  } else {
    // Horizontal movement
    const maxSpeed = dashing ? PLAYER_CONFIG.maxDashSpeed : PLAYER_CONFIG.maxRunSpeed;
    const accel = player.onGround ? PLAYER_CONFIG.groundAccel : PLAYER_CONFIG.airAccel;
    const decel = player.onGround ? PLAYER_CONFIG.groundDecel : PLAYER_CONFIG.airDecel;

    if (moveDir !== 0) {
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
  }

  // Coyote time & jump buffer
  if (player.onGround) {
    player.coyoteTimer = PLAYER_CONFIG.coyoteFrames;
    player.canAirDash = true;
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

  // Execute jump (ground, wall-jump, or swim stroke)
  if (!player.dropThrough && player.jumpBufferTimer > 0) {
    if (player.coyoteTimer > 0) {
      player.vy = PLAYER_CONFIG.jumpVelocity;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.landTimer = 0;
      player.scaleX = 0.78;
      player.scaleY = 1.24;
      player.events.push('jump');
    } else if (player.wallSlideDir !== 0) {
      player.vx = -player.wallSlideDir * PLAYER_CONFIG.wallJumpVx;
      player.vy = PLAYER_CONFIG.wallJumpVy;
      player.facing = -player.wallSlideDir;
      player.wallSlideDir = 0;
      player.jumpBufferTimer = 0;
      player.canAirDash = true;
      player.scaleX = 0.78;
      player.scaleY = 1.24;
      player.events.push('jump');
    } else if (player.inWater) {
      player.vy = PLAYER_CONFIG.waterSwimVy;
      player.jumpBufferTimer = 0;
      player.events.push('splash');
    }
  }

  // Variable jump height (cut upward velocity on release)
  if (input.jumpReleased && player.vy < 0 && !player.inWater) {
    player.vy *= PLAYER_CONFIG.jumpCutMultiplier;
  }

  // Gravity (zero during impulse dash, gentle in water, faster on descent)
  if (player.dashTimer <= 0) {
    if (player.inWater) {
      player.vy = Math.min(
        PLAYER_CONFIG.waterMaxFall,
        player.vy + PLAYER_CONFIG.waterGravity * dt
      );
      player.vx *= Math.max(0.75, 1 - 1.8 * dt);
    } else {
      const gravity = player.vy < 0 ? PLAYER_CONFIG.gravityUp : PLAYER_CONFIG.gravityDown;
      player.vy = Math.min(PLAYER_CONFIG.maxFallSpeed, player.vy + gravity * dt);
    }
  }

  // Physics collision
  const col = moveAndCollide(player, grid, dt);
  player.onGround = col.onGround;
  player.inWater = Boolean(col.inWater);

  if (player.inWater !== player.wasInWater) {
    player.events.push('splash');
  }

  // Wall-slide detection
  if (!player.onGround && !player.inWater && player.vy > 0) {
    if (col.hitWallRight && input.right) {
      player.wallSlideDir = 1;
      player.vy = Math.min(player.vy, PLAYER_CONFIG.wallSlideSpeed);
    } else if (col.hitWallLeft && input.left) {
      player.wallSlideDir = -1;
      player.vy = Math.min(player.vy, PLAYER_CONFIG.wallSlideSpeed);
    } else {
      player.wallSlideDir = 0;
    }
  } else {
    player.wallSlideDir = 0;
  }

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
  if (player.y > worldHeight + 32) {
    player.hp = 0;
    player.dead = true;
    player.state = 'dead';
    player.events.push('die');
    return;
  }
  if (col.hitHazard) {
    damagePlayer(player, 1, -player.facing);
    if (player.dead) return;
  }

  // State machine & animation clip mapping
  if (player.dashTimer > 0) {
    player.state = 'dash';
    player.clip = 'run_reach_side';
  } else if (player.wallSlideDir !== 0) {
    player.state = 'wall';
    player.clip = 'fall_side';
  } else if (player.inWater) {
    player.state = 'swim';
    player.clip = 'jump_side';
  } else if (!player.onGround) {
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
