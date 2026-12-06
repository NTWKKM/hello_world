import { TILE_SIZE, TILE } from './physics.js';

export const VIEW_WIDTH = 480;
export const VIEW_HEIGHT = 270;

export const THEMES = {
  meadow: {
    skyTop: '#1d3557',
    skyBottom: '#6fb3d2',
    farHill: '#3d5a80',
    nearHill: '#2d6a4f',
    tileFill: '#6b4c3b',
    tileDark: '#4a3228',
    tileTop: '#52b788',
    oneWay: '#b07d4f',
  },
  ridge: {
    skyTop: '#242038',
    skyBottom: '#725ac1',
    farHill: '#463f73',
    nearHill: '#38325c',
    tileFill: '#5c556e',
    tileDark: '#3f3a4d',
    tileTop: '#9d8df1',
    oneWay: '#c08552',
  },
  canopy: {
    skyTop: '#133c38',
    skyBottom: '#4ea898',
    farHill: '#1d5c55',
    nearHill: '#16453e',
    tileFill: '#583b2c',
    tileDark: '#3c261b',
    tileTop: '#74c69d',
    oneWay: '#a47148',
  },
  ruins: {
    skyTop: '#1b1d29',
    skyBottom: '#4a5568',
    farHill: '#2d3748',
    nearHill: '#232b38',
    tileFill: '#64748b',
    tileDark: '#475569',
    tileTop: '#94a3b8',
    oneWay: '#b7791f',
  },
  canyon: {
    skyTop: '#4a1c1a',
    skyBottom: '#e07a5f',
    farHill: '#9c4221',
    nearHill: '#7b341e',
    tileFill: '#8c3b2b',
    tileDark: '#5e2318',
    tileTop: '#f2cc8f',
    oneWay: '#d4a373',
  },
  spire: {
    skyTop: '#141126',
    skyBottom: '#3b2d6b',
    farHill: '#271e4a',
    nearHill: '#1f183b',
    tileFill: '#4a4e69',
    tileDark: '#2f3247',
    tileTop: '#c9ada7',
    oneWay: '#9a8c98',
  },
  obsidian: {
    skyTop: '#120d14',
    skyBottom: '#3d1522',
    farHill: '#29101a',
    nearHill: '#1f0c14',
    tileFill: '#3b3340',
    tileDark: '#241e29',
    tileTop: '#e63946',
    oneWay: '#8d5b4c',
  },
  sky: {
    skyTop: '#0f2042',
    skyBottom: '#8ecae6',
    farHill: '#219ebc',
    nearHill: '#1a759f',
    tileFill: '#e9ecef',
    tileDark: '#adb5bd',
    tileTop: '#ffd166',
    oneWay: '#f4a261',
  },
};

export function createCamera(world) {
  return {
    x: 0,
    y: 0,
    lookAhead: 0,
    shakeTimer: 0,
    shakeMag: 0,
    worldWidth: world.widthPx,
    worldHeight: world.heightPx,
  };
}

export function triggerShake(camera, magnitude = 4, duration = 0.14) {
  camera.shakeMag = Math.max(camera.shakeMag, magnitude);
  camera.shakeTimer = Math.max(camera.shakeTimer, duration);
}

export function updateCamera(camera, player, dt) {
  const targetLook = player.facing * 36;
  camera.lookAhead += (targetLook - camera.lookAhead) * Math.min(1, dt * 5.5);

  const deadzoneX = 22;
  const deadzoneY = 18;

  const desiredCenterX = player.x + player.w * 0.5 + camera.lookAhead;
  const desiredCenterY = player.y + player.h * 0.5 - 12;

  const currentCenterX = camera.x + VIEW_WIDTH * 0.5;
  const currentCenterY = camera.y + VIEW_HEIGHT * 0.5;

  let targetX = camera.x;
  let targetY = camera.y;

  if (desiredCenterX > currentCenterX + deadzoneX) {
    targetX = desiredCenterX - deadzoneX - VIEW_WIDTH * 0.5;
  } else if (desiredCenterX < currentCenterX - deadzoneX) {
    targetX = desiredCenterX + deadzoneX - VIEW_WIDTH * 0.5;
  }

  if (desiredCenterY > currentCenterY + deadzoneY) {
    targetY = desiredCenterY - deadzoneY - VIEW_HEIGHT * 0.5;
  } else if (desiredCenterY < currentCenterY - deadzoneY) {
    targetY = desiredCenterY + deadzoneY - VIEW_HEIGHT * 0.5;
  }

  camera.x += (targetX - camera.x) * Math.min(1, dt * 8);
  camera.y += (targetY - camera.y) * Math.min(1, dt * 7);

  const maxX = Math.max(0, camera.worldWidth - VIEW_WIDTH);
  const maxY = Math.max(0, camera.worldHeight - VIEW_HEIGHT);
  camera.x = Math.max(0, Math.min(maxX, camera.x));
  camera.y = Math.max(0, Math.min(maxY, camera.y));

  if (camera.shakeTimer > 0) {
    camera.shakeTimer = Math.max(0, camera.shakeTimer - dt);
    if (camera.shakeTimer === 0) camera.shakeMag = 0;
  }
}

export function renderWorld(ctx, world, camera, time) {
  const theme = THEMES[world.theme] || THEMES.meadow;

  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // Parallax Layer 1 (far silhouettes)
  ctx.fillStyle = theme.farHill;
  const farOffset = -(camera.x * 0.18) % 160;
  for (let x = farOffset - 160; x < VIEW_WIDTH + 160; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, VIEW_HEIGHT);
    ctx.lineTo(x + 48, 130);
    ctx.lineTo(x + 95, 165);
    ctx.lineTo(x + 135, 120);
    ctx.lineTo(x + 160, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  // Parallax Layer 2 (near rolling hills)
  ctx.fillStyle = theme.nearHill;
  const nearOffset = -(camera.x * 0.38) % 120;
  for (let x = nearOffset - 120; x < VIEW_WIDTH + 120; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, VIEW_HEIGHT);
    ctx.lineTo(x + 30, 185);
    ctx.lineTo(x + 78, 175);
    ctx.lineTo(x + 120, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  // Camera transform with screen shake
  const shakeX = camera.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * camera.shakeMag : 0;
  const shakeY = camera.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * camera.shakeMag : 0;
  const camX = Math.round(camera.x + shakeX);
  const camY = Math.round(camera.y + shakeY);

  ctx.save();
  ctx.translate(-camX, -camY);

  // Visible tile bounds
  const startCol = Math.max(0, Math.floor(camX / TILE_SIZE));
  const endCol = Math.min((world.grid[0]?.length || 0) - 1, Math.ceil((camX + VIEW_WIDTH) / TILE_SIZE));
  const startRow = Math.max(0, Math.floor(camY / TILE_SIZE));
  const endRow = Math.min(world.grid.length - 1, Math.ceil((camY + VIEW_HEIGHT) / TILE_SIZE));

  for (let r = startRow; r <= endRow; r++) {
    const line = world.grid[r];
    for (let c = startCol; c <= endCol; c++) {
      const ch = line[c];
      if (ch === TILE.EMPTY) continue;
      const x = c * TILE_SIZE;
      const y = r * TILE_SIZE;

      if (ch === TILE.SOLID) {
        ctx.fillStyle = theme.tileFill;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = theme.tileDark;
        ctx.fillRect(x, y + TILE_SIZE - 2, TILE_SIZE, 2);
        ctx.fillRect(x + ((c + r) % 2 ? 2 : 9), y + 6, 4, 3);
        const above = r > 0 ? world.grid[r - 1][c] : TILE.EMPTY;
        if (above !== TILE.SOLID) {
          ctx.fillStyle = theme.tileTop;
          ctx.fillRect(x, y, TILE_SIZE, 4);
        }
      } else if (ch === TILE.ONE_WAY || ch === TILE.BRIDGE) {
        ctx.fillStyle = theme.oneWay;
        ctx.fillRect(x, y, TILE_SIZE, 5);
        ctx.fillStyle = theme.tileDark;
        ctx.fillRect(x, y + 4, TILE_SIZE, 2);
      } else if (ch === TILE.SPIKE) {
        ctx.fillStyle = '#e5e7eb';
        for (let i = 0; i < 2; i++) {
          const sx = x + i * 8;
          ctx.beginPath();
          ctx.moveTo(sx + 1, y + TILE_SIZE);
          ctx.lineTo(sx + 4, y + 4);
          ctx.lineTo(sx + 7, y + TILE_SIZE);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + 3, y + 6, 2, 2);
        ctx.fillRect(x + 11, y + 6, 2, 2);
      }
    }
  }

  // Checkpoints
  for (const cp of world.checkpoints) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cp.x + 4, cp.y, 2, cp.h);
    ctx.fillStyle = cp.active ? '#34d399' : '#64748b';
    ctx.fillRect(cp.x + 6, cp.y + 2, 7, 6);
  }

  // Goal Flag
  if (world.flag) {
    const f = world.flag;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(f.x + 4, f.y, 2, f.h);
    const wave = Math.sin(time * 6) * 1.5;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(f.x + 6, f.y + 2);
    ctx.lineTo(f.x + 18, f.y + 6 + wave);
    ctx.lineTo(f.x + 6, f.y + 11);
    ctx.closePath();
    ctx.fill();
  }

  // Coins
  for (const coin of world.coins) {
    if (coin.collected) continue;
    const bob = Math.sin(coin.phase) * 2;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(Math.round(coin.x), Math.round(coin.y + bob), 8, 8);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(Math.round(coin.x + 2), Math.round(coin.y + 1 + bob), 4, 6);
  }

  // Enemies
  for (const e of world.enemies) {
    if (!e.alive && e.squishTimer <= 0) continue;
    const h = e.alive ? e.h : 4;
    const y = e.alive ? e.y : e.y + e.h - 4;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(Math.round(e.x), Math.round(y), e.w, h);
    if (e.alive) {
      ctx.fillStyle = '#fef2f2';
      const eyeOffset = e.vx < 0 ? 2 : 6;
      ctx.fillRect(Math.round(e.x + eyeOffset), Math.round(y + 3), 2, 3);
      ctx.fillRect(Math.round(e.x + eyeOffset + 3), Math.round(y + 3), 2, 3);
    }
  }

  // Particles
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  return { camX, camY };
}
