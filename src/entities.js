import { TILE_SIZE, aabbOverlap, getTileAt, isSolidTile, isOneWayTile } from './physics.js';
import { PLAYER_CONFIG, getSlashHitbox, damagePlayer } from './player.js';

export function parseLevel(levelDef) {
  const rows = levelDef.map;
  const grid = [];
  let spawn = null;
  let flag = null;
  const checkpoints = [];
  const coins = [];
  const enemies = [];

  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    let cleanRow = '';
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;

      if (ch === 'P') {
        spawn = { x: wx + 2, y: wy + TILE_SIZE - PLAYER_CONFIG.height };
        cleanRow += '.';
      } else if (ch === 'F') {
        flag = { x: wx + 2, y: wy - 16, w: 12, h: 32 };
        cleanRow += '.';
      } else if (ch === 'C') {
        checkpoints.push({
          x: wx + 3,
          y: wy - 8,
          w: 10,
          h: 24,
          spawnX: wx + 2,
          spawnY: wy + TILE_SIZE - PLAYER_CONFIG.height,
          active: false,
        });
        cleanRow += '.';
      } else if (ch === 'o') {
        coins.push({
          x: wx + 4,
          y: wy + 4,
          w: 8,
          h: 8,
          collected: false,
          phase: (c * 0.7 + r * 0.4) % (Math.PI * 2),
        });
        cleanRow += '.';
      } else if (ch === 'E') {
        enemies.push({
          id: `e_${r}_${c}`,
          x: wx + 2,
          y: wy + 4,
          w: 12,
          h: 12,
          vx: -36,
          hp: 2,
          hitTimer: 0,
          alive: true,
          squishTimer: 0,
          animTime: 0,
        });
        cleanRow += '.';
      } else {
        cleanRow += ch;
      }
    }
    grid.push(cleanRow);
  }

  return {
    id: levelDef.id,
    name: levelDef.name,
    theme: levelDef.theme,
    grid,
    widthPx: (rows[0]?.length || 0) * TILE_SIZE,
    heightPx: rows.length * TILE_SIZE,
    spawn: spawn || { x: 16, y: 16 },
    flag,
    checkpoints,
    coins,
    enemies,
    particles: [],
  };
}

export function spawnParticles(particles, x, y, count, color, speed = 55, spreadY = -40) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.random() - 0.5) * Math.PI * 1.4;
    const spd = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: spreadY + (Math.random() - 0.5) * spd,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      size: Math.random() < 0.5 ? 2 : 3,
      color,
    });
  }
}

export function updateEntities(world, player, dt) {
  const events = [];

  // Update particles
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 220 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
    }
  }

  if (player.dead) return events;

  // Coins
  for (const coin of world.coins) {
    if (coin.collected) continue;
    coin.phase += dt * 4.5;
    if (aabbOverlap(player, coin)) {
      coin.collected = true;
      events.push('coin');
      spawnParticles(world.particles, coin.x + 4, coin.y + 4, 6, '#ffd866', 65, -35);
    }
  }

  // Checkpoints
  for (const cp of world.checkpoints) {
    if (!cp.active && aabbOverlap(player, cp)) {
      cp.active = true;
      world.spawn = { x: cp.spawnX, y: cp.spawnY };
      events.push('checkpoint');
      spawnParticles(world.particles, cp.x + 5, cp.y + 6, 12, '#77e6b8', 75, -55);
    }
  }

  // Patrol enemies
  const slashBox = getSlashHitbox(player);
  for (const e of world.enemies) {
    if (!e.alive) {
      if (e.squishTimer > 0) e.squishTimer -= dt;
      continue;
    }
    e.animTime += dt;
    if (e.hitTimer > 0) e.hitTimer = Math.max(0, e.hitTimer - dt);

    // Needle slash vs enemy
    if (slashBox && !player.slashHitIds.has(e.id) && aabbOverlap(slashBox, e)) {
      player.slashHitIds.add(e.id);
      e.hp = (e.hp ?? 2) - 1;
      e.hitTimer = 0.14;
      player.soul = Math.min(100, (player.soul || 0) + 18);
      if (player.slashDir === 'down') {
        player.vy = PLAYER_CONFIG.stompBounceVelocity;
        player.canAirDash = true;
      }
      spawnParticles(world.particles, e.x + 6, e.y + 6, 10, '#f8fafc', 95, -45);
      if (e.hp <= 0) {
        e.alive = false;
        e.squishTimer = 0.25;
        events.push('stomp');
        spawnParticles(world.particles, e.x + 6, e.y + 6, 12, '#86efac', 85, -55);
      } else {
        e.vx = player.facing * Math.abs(e.vx || 36);
        events.push('slashHit');
      }
      continue;
    }

    // Move horizontally and reverse on wall or ledge
    const nextX = e.x + e.vx * dt;
    const probeCol = e.vx > 0
      ? Math.floor((nextX + e.w) / TILE_SIZE)
      : Math.floor(nextX / TILE_SIZE);
    const bodyRow = Math.floor((e.y + e.h * 0.5) / TILE_SIZE);
    const footRow = Math.floor((e.y + e.h + 2) / TILE_SIZE);

    const wallAhead = isSolidTile(getTileAt(world.grid, probeCol, bodyRow));
    const groundAhead =
      isSolidTile(getTileAt(world.grid, probeCol, footRow)) ||
      isOneWayTile(getTileAt(world.grid, probeCol, footRow));

    if (wallAhead || !groundAhead) {
      e.vx = -e.vx;
    } else {
      e.x = nextX;
    }

    // Player vs enemy collision
    if (aabbOverlap(player, e)) {
      const playerBottom = player.y + player.h;
      const enemyMidY = e.y + e.h * 0.55;
      if (player.vy > 0 && playerBottom <= enemyMidY + 6) {
        // Stomp!
        e.alive = false;
        e.squishTimer = 0.25;
        player.vy = PLAYER_CONFIG.stompBounceVelocity;
        player.soul = Math.min(100, (player.soul || 0) + 15);
        player.scaleX = 1.2;
        player.scaleY = 0.8;
        events.push('stomp');
        spawnParticles(world.particles, e.x + 6, e.y + 6, 10, '#86efac', 80, -50);
      } else if (player.invulnTimer <= 0) {
        const knockDir = player.x < e.x ? -1 : 1;
        damagePlayer(player, 1, knockDir);
        if (player.dead) events.push('die');
        else events.push('hurt');
      }
    }
  }

  // Flag (goal)
  if (world.flag && aabbOverlap(player, world.flag)) {
    events.push('goal');
  }

  return events;
}
