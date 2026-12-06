import { TILE_SIZE, TILE, isSolidTile, isWaterTile, getTileAt } from './physics.js';
import { VIEW_WIDTH, VIEW_HEIGHT } from './world.js';

export const RENDER_SCALE = 2;

export const PAINTERLY_THEMES = {
  meadow: {
    skyTop: '#0b2218',
    skyMid: '#1d4d31',
    skyBottom: '#63b86c',
    mistColor: 'rgba(134, 239, 152, 0.22)',
    rayColor: 'rgba(195, 255, 170, 0.11)',
    farTree: '#123322',
    midTree: '#1c4a2e',
    bokeh: ['#86ef8c', '#c8ff8e', '#4ade80'],
    tileFill: '#2f3a36',
    tileDark: '#19211e',
    tileHighlight: '#4e5d56',
    mossTop: '#6ec43b',
    mossBright: '#a3e635',
    mossDark: '#2f6e24',
    oneWay: '#3b4741',
    waterTop: 'rgba(116, 235, 178, 0.72)',
    waterDeep: 'rgba(14, 72, 58, 0.88)',
    waterfall: true,
    shellVillage: true,
  },
  ridge: {
    skyTop: '#140e24',
    skyMid: '#311d54',
    skyBottom: '#784ba0',
    mistColor: 'rgba(192, 132, 252, 0.22)',
    rayColor: 'rgba(233, 213, 255, 0.12)',
    farTree: '#22153b',
    midTree: '#2f1c52',
    bokeh: ['#e879f9', '#c084fc', '#f5d0fe'],
    tileFill: '#3b334f',
    tileDark: '#1f1a2e',
    tileHighlight: '#5e527a',
    mossTop: '#a855f7',
    mossBright: '#e879f9',
    mossDark: '#581c87',
    oneWay: '#4c3e66',
    waterTop: 'rgba(192, 132, 252, 0.65)',
    waterDeep: 'rgba(46, 16, 101, 0.88)',
    waterfall: false,
    shellVillage: false,
  },
  canopy: {
    skyTop: '#2a4d2c',
    skyMid: '#7cb56b',
    skyBottom: '#f2f7b5',
    mistColor: 'rgba(186, 250, 224, 0.34)',
    rayColor: 'rgba(255, 250, 195, 0.22)',
    farTree: '#2d5a3b',
    midTree: '#1e422e',
    bokeh: ['#fef08a', '#bbf7d0', '#bae6fd'],
    tileFill: '#28362c',
    tileDark: '#131d16',
    tileHighlight: '#4b6352',
    mossTop: '#74b828',
    mossBright: '#d9f99d',
    mossDark: '#365314',
    oneWay: '#4d3b2b',
    waterTop: 'rgba(45, 228, 224, 0.82)',
    waterDeep: 'rgba(6, 78, 108, 0.92)',
    waterfall: true,
    shellVillage: false,
  },
  ruins: {
    skyTop: '#0e131c',
    skyMid: '#1f2d3d',
    skyBottom: '#4b6584',
    mistColor: 'rgba(148, 163, 184, 0.2)',
    rayColor: 'rgba(203, 213, 225, 0.1)',
    farTree: '#16202c',
    midTree: '#223142',
    bokeh: ['#93c5fd', '#cbd5e1', '#60a5fa'],
    tileFill: '#3d4856',
    tileDark: '#1e2630',
    tileHighlight: '#64748b',
    mossTop: '#4d7c6f',
    mossBright: '#78b09f',
    mossDark: '#26453c',
    oneWay: '#525f70',
    waterTop: 'rgba(96, 165, 250, 0.65)',
    waterDeep: 'rgba(15, 38, 72, 0.88)',
    waterfall: false,
    shellVillage: false,
  },
  canyon: {
    skyTop: '#291112',
    skyMid: '#6b2722',
    skyBottom: '#d97757',
    mistColor: 'rgba(251, 146, 60, 0.22)',
    rayColor: 'rgba(254, 215, 170, 0.12)',
    farTree: '#451a17',
    midTree: '#5e231d',
    bokeh: ['#fdba74', '#fb923c', '#fde68a'],
    tileFill: '#5c3128',
    tileDark: '#331914',
    tileHighlight: '#854a3d',
    mossTop: '#d97706',
    mossBright: '#fbbf24',
    mossDark: '#78350f',
    oneWay: '#6e3b2e',
    waterTop: 'rgba(251, 146, 60, 0.65)',
    waterDeep: 'rgba(124, 45, 18, 0.88)',
    waterfall: false,
    shellVillage: false,
  },
  spire: {
    skyTop: '#0d0c1d',
    skyMid: '#241e4e',
    skyBottom: '#5a4e8c',
    mistColor: 'rgba(165, 180, 252, 0.2)',
    rayColor: 'rgba(199, 210, 254, 0.11)',
    farTree: '#171433',
    midTree: '#231e4d',
    bokeh: ['#a5b4fc', '#c7d2fe', '#818cf8'],
    tileFill: '#393d5c',
    tileDark: '#1e2136',
    tileHighlight: '#5c628f',
    mossTop: '#818cf8',
    mossBright: '#c7d2fe',
    mossDark: '#3730a3',
    oneWay: '#4c5175',
    waterTop: 'rgba(129, 140, 248, 0.65)',
    waterDeep: 'rgba(30, 27, 75, 0.88)',
    waterfall: false,
    shellVillage: false,
  },
  obsidian: {
    skyTop: '#0c070d',
    skyMid: '#2b101b',
    skyBottom: '#691e30',
    mistColor: 'rgba(244, 63, 94, 0.18)',
    rayColor: 'rgba(253, 164, 175, 0.1)',
    farTree: '#1c0a12',
    midTree: '#2e101c',
    bokeh: ['#fb7185', '#f43f5e', '#fda4af'],
    tileFill: '#2f2736',
    tileDark: '#17121c',
    tileHighlight: '#4d4157',
    mossTop: '#e11d48',
    mossBright: '#fb7185',
    mossDark: '#881337',
    oneWay: '#47333e',
    waterTop: 'rgba(244, 63, 94, 0.65)',
    waterDeep: 'rgba(76, 5, 25, 0.9)',
    waterfall: false,
    shellVillage: false,
  },
  sky: {
    skyTop: '#0b1e3b',
    skyMid: '#1d5682',
    skyBottom: '#9ad4eb',
    mistColor: 'rgba(186, 230, 253, 0.25)',
    rayColor: 'rgba(255, 251, 235, 0.14)',
    farTree: '#143d5e',
    midTree: '#1e527a',
    bokeh: ['#fde68a', '#bae6fd', '#ffffff'],
    tileFill: '#5c6b78',
    tileDark: '#333f4a',
    tileHighlight: '#8da0b0',
    mossTop: '#eab308',
    mossBright: '#fde047',
    mossDark: '#854d0e',
    oneWay: '#7c6f64',
    waterTop: 'rgba(125, 211, 252, 0.72)',
    waterDeep: 'rgba(12, 74, 110, 0.88)',
    waterfall: true,
    shellVillage: false,
  },
};

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function drawShellHut(ctx, x, y, scale, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip * scale, scale);

  const bodyGrad = ctx.createRadialGradient(-8, -22, 4, 0, -18, 38);
  bodyGrad.addColorStop(0, '#5d6b42');
  bodyGrad.addColorStop(0.55, '#313d26');
  bodyGrad.addColorStop(1, '#192116');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.bezierCurveTo(-36, -34, -14, -48, 8, -42);
  ctx.bezierCurveTo(28, -36, 36, -14, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0d140e';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = '#8fa868';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-18, -32, 9, 0.2, Math.PI * 1.75);
  ctx.stroke();

  ctx.fillStyle = '#0e140f';
  ctx.beginPath();
  ctx.arc(4, -9, 10, Math.PI, 0);
  ctx.lineTo(14, 0);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  ctx.fill();

  const doorGlow = ctx.createRadialGradient(4, -6, 1, 4, -6, 11);
  doorGlow.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
  doorGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = doorGlow;
  ctx.fillRect(-8, -18, 24, 18);

  ctx.strokeStyle = 'rgba(134, 184, 92, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = -20; i <= 18; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, -34);
    ctx.quadraticCurveTo(i + 5, -18, i + 2, -2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrystalCluster(ctx, x, y, scale, color = '#d8b4fe', dark = '#4c1d95') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const shards = [
    { dx: -14, h: 28, w: 10, ang: -0.35 },
    { dx: -4, h: 42, w: 13, ang: -0.1 },
    { dx: 8, h: 34, w: 11, ang: 0.22 },
    { dx: 18, h: 22, w: 9, ang: 0.42 },
  ];
  for (const s of shards) {
    ctx.save();
    ctx.translate(s.dx, 0);
    ctx.rotate(s.ang);
    const g = ctx.createLinearGradient(-s.w * 0.5, -s.h, s.w * 0.5, 0);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, color);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-s.w * 0.5, 0);
    ctx.lineTo(-s.w * 0.32, -s.h * 0.72);
    ctx.lineTo(0, -s.h);
    ctx.lineTo(s.w * 0.4, -s.h * 0.68);
    ctx.lineTo(s.w * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawWaterfall(ctx, x, topY, height, width, time) {
  ctx.save();
  // Soft cyan-white outer glow
  const outer = ctx.createLinearGradient(x - 10, topY, x + width + 10, topY);
  outer.addColorStop(0, 'rgba(125, 249, 255, 0)');
  outer.addColorStop(0.2, 'rgba(125, 249, 255, 0.48)');
  outer.addColorStop(0.5, 'rgba(235, 254, 255, 0.82)');
  outer.addColorStop(0.8, 'rgba(86, 212, 245, 0.52)');
  outer.addColorStop(1, 'rgba(125, 249, 255, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(x - 10, topY, width + 20, height);

  // Flowing luminous ribbons
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const sx = x + 3 + (i / 7) * (width - 6);
    const offset = (time * 115 + i * 31) % height;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(165, 243, 252, 0.45)';
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, topY + offset);
    ctx.lineTo(sx, topY + Math.min(height, offset + 44));
    ctx.stroke();
  }

  // Churning splash mist cloud at impact
  for (let i = -1; i <= 1; i++) {
    const mx = x + width * 0.5 + i * (width * 0.32);
    const r = width * (0.65 - Math.abs(i) * 0.15);
    const mist = ctx.createRadialGradient(mx, topY + height - 2, 2, mx, topY + height - 2, r);
    mist.addColorStop(0, 'rgba(240, 253, 255, 0.85)');
    mist.addColorStop(0.5, 'rgba(165, 243, 252, 0.35)');
    mist.addColorStop(1, 'rgba(165, 243, 252, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.ellipse(mx, topY + height - 2, r, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMossySolidTile(ctx, grid, col, row, wx, wy, theme) {
  const hasTop = isSolidTile(getTileAt(grid, col, row - 1));
  const hasBottom = isSolidTile(getTileAt(grid, col, row + 1));
  const hasLeft = isSolidTile(getTileAt(grid, col - 1, row));
  const hasRight = isSolidTile(getTileAt(grid, col + 1, row));
  const h = hash2d(col, row);

  // Smooth organic dark stone body (no boxy stripes!)
  const stoneGrad = ctx.createLinearGradient(wx, wy, wx, wy + TILE_SIZE);
  stoneGrad.addColorStop(0, theme.tileFill);
  stoneGrad.addColorStop(1, theme.tileDark);
  ctx.fillStyle = stoneGrad;
  ctx.fillRect(wx - 0.5, wy - 0.5, TILE_SIZE + 1, TILE_SIZE + 1);

  // Subtle organic rock facet highlight
  ctx.fillStyle = theme.tileHighlight;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.ellipse(wx + 5 + h * 6, wy + 7 + h * 4, 5.5, 3.2, h * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Dark ink outlines on exposed edges
  ctx.strokeStyle = '#070d09';
  ctx.lineWidth = 1.6;
  if (!hasLeft) {
    ctx.beginPath();
    ctx.moveTo(wx + 0.5, wy);
    ctx.lineTo(wx + 0.5, wy + TILE_SIZE);
    ctx.stroke();
  }
  if (!hasRight) {
    ctx.beginPath();
    ctx.moveTo(wx + TILE_SIZE - 0.5, wy);
    ctx.lineTo(wx + TILE_SIZE - 0.5, wy + TILE_SIZE);
    ctx.stroke();
  }
  if (!hasBottom) {
    ctx.beginPath();
    ctx.moveTo(wx, wy + TILE_SIZE - 0.5);
    ctx.lineTo(wx + TILE_SIZE, wy + TILE_SIZE - 0.5);
    ctx.stroke();

    // Sculpted chitin/root support pillars dipping down (R01 Silksong look!)
    if (col % 2 === 0 && row >= grid.length - 3) {
      const pGrad = ctx.createLinearGradient(wx + 2, wy + TILE_SIZE, wx + 14, wy + TILE_SIZE);
      pGrad.addColorStop(0, '#0d1511');
      pGrad.addColorStop(0.5, '#3b4a43');
      pGrad.addColorStop(1, '#09100c');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + TILE_SIZE);
      ctx.quadraticCurveTo(wx + 1, wy + TILE_SIZE + 16, wx + 6, wy + TILE_SIZE + 30);
      ctx.lineTo(wx + 11, wy + TILE_SIZE + 26);
      ctx.quadraticCurveTo(wx + 13, wy + TILE_SIZE + 12, wx + 14, wy + TILE_SIZE);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Lush organic overhanging moss turf on exposed top
  if (!hasTop) {
    // Hanging moss shadow curtain
    ctx.fillStyle = theme.mossDark;
    ctx.beginPath();
    ctx.moveTo(wx - 1, wy + 1);
    ctx.lineTo(wx + TILE_SIZE + 1, wy + 1);
    ctx.lineTo(wx + TILE_SIZE + 1, wy + 6 + h * 4);
    ctx.quadraticCurveTo(wx + 8, wy + 9 + h * 3, wx - 1, wy + 5 + (1 - h) * 3);
    ctx.closePath();
    ctx.fill();

    // Organic rounded moss mound
    ctx.fillStyle = theme.mossTop;
    ctx.beginPath();
    ctx.ellipse(wx + 4, wy + 0.5, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(wx + 12, wy + 0.8, 5.5, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit bright moss highlights
    ctx.fillStyle = theme.mossBright;
    ctx.beginPath();
    ctx.ellipse(wx + 4.5, wy - 0.6, 3.2, 1.4, -0.1, 0, Math.PI * 2);
    ctx.ellipse(wx + 11.5, wy - 0.3, 2.8, 1.3, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Occasional organic sprouting fern/leaf stem (R01)
    if (h > 0.68) {
      ctx.strokeStyle = '#0a170e';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(wx + 8, wy - 1);
      ctx.quadraticCurveTo(wx + 6, wy - 9, wx + 11, wy - 13);
      ctx.stroke();
      ctx.fillStyle = theme.mossTop;
      ctx.beginPath();
      ctx.ellipse(wx + 12, wy - 12, 3.6, 1.7, -0.4, 0, Math.PI * 2);
      ctx.ellipse(wx + 6, wy - 8, 2.8, 1.4, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function renderPainterlyWorld(ctx, world, camera, time) {
  const theme = PAINTERLY_THEMES[world.theme] || PAINTERLY_THEMES.meadow;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(0.55, theme.skyMid);
  skyGrad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // 2. Soft Multi-Layer Atmospheric Bokeh Clouds (no hard vector circles!)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bokehOffset = -(camera.x * 0.08) % 240;
  for (let i = -1; i < 6; i++) {
    const bx = bokehOffset + i * 110;
    const by = 48 + (i % 3) * 42;
    const rad = 75 + (i % 3) * 24;
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, rad);
    g.addColorStop(0, theme.bokeh[Math.abs(i) % theme.bokeh.length] + '55');
    g.addColorStop(0.5, theme.bokeh[Math.abs(i + 1) % theme.bokeh.length] + '20');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Biome-Specific Far & Midground Parallax Architecture
  if (world.theme === 'ridge') {
    // Backlit giant crystal spires in far cavern (R03!)
    const cryOff = -(camera.x * 0.14) % 160;
    for (let x = cryOff - 160; x < VIEW_WIDTH + 160; x += 120) {
      drawCrystalCluster(ctx, x + 55, VIEW_HEIGHT - 10, 2.6, '#c084fc', '#2e1065');
    }
  } else {
    // Organic gnarled far trees & soft canopy silhouettes
    ctx.fillStyle = theme.farTree;
    const farOff = -(camera.x * 0.14) % 180;
    for (let x = farOff - 180; x < VIEW_WIDTH + 180; x += 180) {
      ctx.beginPath();
      ctx.moveTo(x + 14, VIEW_HEIGHT);
      ctx.bezierCurveTo(x + 28, 175, x + 16, 85, x + 22, 0);
      ctx.lineTo(x + 48, 0);
      ctx.bezierCurveTo(x + 42, 95, x + 54, 175, x + 68, VIEW_HEIGHT);
      ctx.closePath();
      ctx.fill();

      // Organic hanging canopy bough
      ctx.beginPath();
      ctx.moveTo(x + 42, 42);
      ctx.quadraticCurveTo(x + 95, 22, x + 145, 58);
      ctx.quadraticCurveTo(x + 100, 74, x + 42, 66);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (theme.waterfall) {
    const wfX = 48 - ((camera.x * 0.18) % 360);
    drawWaterfall(ctx, wfX, 0, VIEW_HEIGHT - 22, 58, time);
    if (world.theme === 'canopy') {
      drawWaterfall(ctx, wfX + 260, 0, VIEW_HEIGHT - 22, 36, time + 1.4);
    }
  }

  // 4. Additive Volumetric Diagonal God-Rays
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rayOff = -(camera.x * 0.22) % 180;
  for (let i = -1; i < 5; i++) {
    const rx = rayOff + i * 112 + Math.sin(time * 0.4 + i) * 5;
    const rw = 28 + (i % 2) * 18;
    const rGrad = ctx.createLinearGradient(rx, 0, rx - 40, VIEW_HEIGHT);
    rGrad.addColorStop(0, theme.rayColor);
    rGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx + rw, 0);
    ctx.lineTo(rx + rw - 52, VIEW_HEIGHT);
    ctx.lineTo(rx - 52, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = theme.midTree;
  const midOff = -(camera.x * 0.32) % 160;
  for (let x = midOff - 160; x < VIEW_WIDTH + 160; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, VIEW_HEIGHT);
    ctx.quadraticCurveTo(x + 40, VIEW_HEIGHT - 92, x + 95, VIEW_HEIGHT - 54);
    ctx.quadraticCurveTo(x + 135, VIEW_HEIGHT - 32, x + 160, VIEW_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  if (theme.shellVillage) {
    const hutOff = -(camera.x * 0.42);
    drawShellHut(ctx, hutOff + 115, VIEW_HEIGHT - 30, 0.92, 1);
    drawShellHut(ctx, hutOff + 295, VIEW_HEIGHT - 28, 0.78, -1);
    drawShellHut(ctx, hutOff + 520, VIEW_HEIGHT - 30, 0.88, 1);
  }

  const mistGrad = ctx.createLinearGradient(0, VIEW_HEIGHT - 95, 0, VIEW_HEIGHT);
  mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
  mistGrad.addColorStop(1, theme.mistColor);
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, VIEW_HEIGHT - 95, VIEW_WIDTH, 95);

  const shakeX = camera.shakeTimer > 0 ? (Math.random() - 0.5) * camera.shakeMag * 2 : 0;
  const shakeY = camera.shakeTimer > 0 ? (Math.random() - 0.5) * camera.shakeMag * 2 : 0;
  const camX = Math.round(camera.x + shakeX);
  const camY = Math.round(camera.y + shakeY);

  ctx.save();
  ctx.translate(-camX, -camY);

  const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
  const endCol = Math.min((world.grid[0]?.length || 1) - 1, Math.ceil((camX + VIEW_WIDTH) / TILE_SIZE) + 1);
  const startRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
  const endRow = Math.min(world.grid.length - 1, Math.ceil((camY + VIEW_HEIGHT) / TILE_SIZE) + 1);

  for (let r = startRow; r <= endRow; r++) {
    const line = world.grid[r];
    for (let c = startCol; c <= endCol; c++) {
      const ch = line[c];
      if (ch === TILE.EMPTY || ch === TILE.WATER) continue;
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;

      if (ch === TILE.SOLID) {
        drawMossySolidTile(ctx, world.grid, c, r, wx, wy, theme);
      } else if (ch === TILE.ONE_WAY || ch === TILE.BRIDGE) {
        ctx.fillStyle = theme.oneWay;
        ctx.beginPath();
        ctx.roundRect(wx, wy + 1, TILE_SIZE, 7, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#09100c';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = theme.mossTop;
        ctx.beginPath();
        ctx.roundRect(wx, wy - 0.5, TILE_SIZE, 3.2, 1.5);
        ctx.fill();

        if (hash2d(c, r) > 0.55) {
          ctx.strokeStyle = theme.mossDark;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(wx + 8, wy + 8);
          ctx.quadraticCurveTo(wx + 8 + Math.sin(time * 2 + c) * 2, wy + 13, wx + 7, wy + 17);
          ctx.stroke();
        }
      } else if (ch === TILE.SPIKE) {
        ctx.fillStyle = '#1f1624';
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 0.8;
        for (let i = 0; i < 2; i++) {
          const sx = wx + i * 8;
          ctx.beginPath();
          ctx.moveTo(sx + 1, wy + TILE_SIZE);
          ctx.lineTo(sx + 4, wy + 3);
          ctx.lineTo(sx + 7, wy + TILE_SIZE);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }

  for (const cp of world.checkpoints) {
    ctx.fillStyle = '#2d3733';
    ctx.strokeStyle = '#0a100d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cp.x + 2, cp.y + 4, 6, 20, 2);
    ctx.fill();
    ctx.stroke();

    const active = cp.active;
    const glowRad = active ? 22 : 10;
    const g = ctx.createRadialGradient(cp.x + 5, cp.y + 6, 1, cp.x + 5, cp.y + 6, glowRad);
    g.addColorStop(0, active ? 'rgba(134, 239, 172, 0.85)' : 'rgba(203, 213, 225, 0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cp.x + 5, cp.y + 6, glowRad, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = active ? '#bbf7d0' : '#64748b';
    ctx.beginPath();
    ctx.arc(cp.x + 5, cp.y + 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (world.flag) {
    const f = world.flag;
    const cx = f.x + f.w * 0.5;
    const cy = f.y + f.h * 0.5;
    const aura = ctx.createRadialGradient(cx, cy, 2, cx, cy, 28);
    aura.addColorStop(0, 'rgba(190, 242, 100, 0.72)');
    aura.addColorStop(0.5, 'rgba(74, 222, 128, 0.25)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#142118';
    ctx.fillStyle = '#364a3e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, f.y + 10, 10, Math.PI, 0);
    ctx.lineTo(cx + 10, f.y + f.h);
    ctx.lineTo(cx - 10, f.y + f.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dcfce7';
    ctx.beginPath();
    ctx.arc(cx, f.y + 12, 5.5, Math.PI, 0);
    ctx.lineTo(cx + 5.5, f.y + f.h);
    ctx.lineTo(cx - 5.5, f.y + f.h);
    ctx.closePath();
    ctx.fill();
  }

  for (const coin of world.coins) {
    if (coin.collected) continue;
    const bob = Math.sin(coin.phase) * 2.4;
    const cx = coin.x + 4;
    const cy = coin.y + 4 + bob;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 9);
    g.addColorStop(0, 'rgba(254, 249, 195, 0.85)');
    g.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 0.8, cy - 0.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of world.enemies) {
    if (!e.alive && e.squishTimer <= 0) continue;
    ctx.save();
    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h;
    ctx.translate(cx, cy);
    if (!e.alive) {
      ctx.scale(1.3, 0.35);
    } else {
      ctx.translate(0, Math.sin(e.animTime * 9) * 0.6);
    }

    ctx.fillStyle = e.hitTimer > 0 ? '#ffffff' : '#2c4c34';
    ctx.strokeStyle = '#09120c';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -4, 7.5, Math.PI, 0);
    ctx.lineTo(7.5, -1);
    ctx.lineTo(-7.5, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (e.hitTimer <= 0) {
      ctx.fillStyle = theme.mossBright;
      ctx.beginPath();
      ctx.arc(-2, -9, 2.5, 0, Math.PI * 2);
      ctx.arc(2, -8.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const dir = e.vx >= 0 ? 1 : -1;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(dir * 3.5, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let r = startRow; r <= endRow; r++) {
    const line = world.grid[r];
    for (let c = startCol; c <= endCol; c++) {
      if (line[c] !== TILE.WATER) continue;
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;
      const isSurface = !isWaterTile(getTileAt(world.grid, c, r - 1));

      const wGrad = ctx.createLinearGradient(0, wy, 0, wy + TILE_SIZE);
      wGrad.addColorStop(0, isSurface ? theme.waterTop : theme.waterDeep);
      wGrad.addColorStop(1, theme.waterDeep);
      ctx.fillStyle = wGrad;
      ctx.fillRect(wx, wy + (isSurface ? 2 : 0), TILE_SIZE + 0.5, TILE_SIZE - (isSurface ? 2 : 0) + 0.5);

      if (isSurface) {
        const wave = Math.sin(time * 3.2 + c * 0.9) * 1.1;
        ctx.strokeStyle = 'rgba(236, 253, 245, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(wx, wy + 2.5 + wave);
        ctx.lineTo(wx + TILE_SIZE, wy + 2.5 - wave);
        ctx.stroke();

        if (hash2d(c, r) > 0.45) {
          ctx.fillStyle = '#3f8f45';
          ctx.strokeStyle = '#0d1f11';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(wx + 8, wy + 2.5 + wave * 0.5, 6.5, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }

  for (const p of world.particles) {
    const alpha = Math.max(0, p.life / (p.maxLife || 0.5));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Ambient fireflies & spores
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const fx =
      (((i * 67.3 + time * (8 + (i % 4) * 3) - camera.x * 0.4) % (VIEW_WIDTH + 40)) +
        VIEW_WIDTH +
        40) %
        (VIEW_WIDTH + 40) -
      20;
    const fy =
      (((i * 41.7 + Math.sin(time * 1.4 + i) * 14) % (VIEW_HEIGHT - 20)) + VIEW_HEIGHT - 20) %
        (VIEW_HEIGHT - 20) +
      10;
    const pulse = 0.45 + 0.55 * Math.sin(time * 3 + i * 1.7);
    const g = ctx.createRadialGradient(fx, fy, 0.2, fx, fy, 4.5);
    g.addColorStop(0, `rgba(240, 255, 190, ${0.85 * pulse})`);
    g.addColorStop(1, 'rgba(134, 239, 172, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Foreground framing: faceted crystal shards in ridge (R03) or dark fern silhouettes (R01/R02/R10)
  ctx.save();
  if (world.theme === 'ridge') {
    const fgCry = -(camera.x * 1.2) % 140;
    for (let x = fgCry - 140; x < VIEW_WIDTH + 140; x += 85) {
      drawCrystalCluster(ctx, x + 30, VIEW_HEIGHT + 6, 1.15, '#f5d0fe', '#581c87');
    }
  } else {
    ctx.fillStyle = '#040a06';
    const fgOff = -(camera.x * 1.22) % 120;
    for (let x = fgOff - 120; x < VIEW_WIDTH + 120; x += 52) {
      const h = 14 + (Math.abs(Math.floor(x)) % 3) * 7;
      ctx.beginPath();
      ctx.moveTo(x, VIEW_HEIGHT);
      ctx.quadraticCurveTo(x + 10, VIEW_HEIGHT - h, x + 19, VIEW_HEIGHT);
      ctx.quadraticCurveTo(x + 32, VIEW_HEIGHT - h * 1.35, x + 44, VIEW_HEIGHT);
      ctx.lineTo(x + 52, VIEW_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = '#040a06';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(95, 0);
  ctx.quadraticCurveTo(45, 26, 0, 48);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_WIDTH, 0);
  ctx.lineTo(VIEW_WIDTH - 105, 0);
  ctx.quadraticCurveTo(VIEW_WIDTH - 50, 24, VIEW_WIDTH, 42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderPainterlyPlayer(ctx, player, camera, time) {
  if (player.dead) return;
  const camX = Math.round(camera.x);
  const camY = Math.round(camera.y);

  ctx.save();
  ctx.translate(-camX, -camY);

  for (const t of player.dashTrail) {
    const alpha = Math.max(0, (t.life / t.maxLife) * 0.45);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(t.x + player.w * 0.5, t.y + player.h);
    ctx.scale(t.facing, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(0, -12, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (player.dashTimer > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(player.x + player.w * 0.5, player.y + player.h * 0.5);
    ctx.scale(player.facing, 1);

    // Explosive feathered white-hot dash plume (R03!)
    const outerGlow = ctx.createRadialGradient(-12, 0, 4, -18, 0, 52);
    outerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    outerGlow.addColorStop(0.38, 'rgba(232, 210, 255, 0.72)');
    outerGlow.addColorStop(0.7, 'rgba(186, 230, 253, 0.25)');
    outerGlow.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.ellipse(-18, 0, 52, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feathered shock-wing silhouette behind character
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(-8, -24, -36, -16);
    ctx.lineTo(-22, -6);
    ctx.lineTo(-48, 0);
    ctx.lineTo(-22, 6);
    ctx.lineTo(-36, 16);
    ctx.quadraticCurveTo(-8, 24, 6, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp horizontal speed streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-10, i * 6);
      ctx.lineTo(-46 - Math.abs(i) * 8, i * 6.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  const cx = player.x + player.w * 0.5;
  const footY = player.y + player.h;

  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(player.facing * player.scaleX, player.scaleY);

  const runCycle = Math.abs(player.vx) > 8 && player.onGround ? Math.sin(time * 16) : 0;
  const cloakSway = Math.max(-5, Math.min(5, -player.vx * 0.03 * player.facing));

  // Silver Needle
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.lineTo(13, -12);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-13, -8, 2.2, 0, Math.PI * 2);
  ctx.stroke();

  // Slender dark legs
  ctx.strokeStyle = '#090d0b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(-2 - runCycle * 3.5, 0);
  ctx.moveTo(2, -6);
  ctx.lineTo(2 + runCycle * 3.5, 0);
  ctx.stroke();

  // Flowing Crimson-Scarlet Cloak
  const cloakGrad = ctx.createLinearGradient(0, -16, 0, -4);
  cloakGrad.addColorStop(0, '#e11d48');
  cloakGrad.addColorStop(1, '#881337');
  ctx.fillStyle = cloakGrad;
  ctx.strokeStyle = '#090d0b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-3, -15);
  ctx.lineTo(3, -15);
  ctx.quadraticCurveTo(7 + cloakSway * 0.4, -10, 6.5 + cloakSway * 0.5, -5);
  ctx.lineTo(-7.5 + cloakSway, -5);
  ctx.quadraticCurveTo(-6 + cloakSway * 0.5, -10, -3, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp Ivory Horned Mask
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#090d0b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, -15);
  ctx.quadraticCurveTo(-5, -22, -2, -27);
  ctx.quadraticCurveTo(0, -23, 1, -21);
  ctx.quadraticCurveTo(3, -24, 5.5, -27.5);
  ctx.quadraticCurveTo(6.5, -20, 4.5, -15);
  ctx.quadraticCurveTo(0, -13.5, -4, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive dark eye
  ctx.fillStyle = '#090d0b';
  ctx.beginPath();
  ctx.ellipse(2.4, -17.5, 1.3, 2.2, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (player.slashTimer > 0) {
    const progress = 1 - player.slashTimer / 0.16;
    ctx.save();
    ctx.translate(cx, player.y + player.h * 0.5);
    if (player.slashDir === 'down') {
      ctx.rotate(Math.PI * 0.5);
    } else if (player.facing < 0) {
      ctx.scale(-1, 1);
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 - progress * 0.6})`;
    ctx.lineWidth = 4.5 - progress * 2.5;
    ctx.beginPath();
    ctx.arc(6, 0, 18, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();

    ctx.strokeStyle = `rgba(186, 230, 253, ${0.7 - progress * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(3, 0, 14, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function renderHud(ctx, player, world, coinsCollected) {
  ctx.save();

  const vx = 22;
  const vy = 20;
  ctx.fillStyle = 'rgba(12, 18, 15, 0.78)';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(vx, vy, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const soulPct = Math.max(0, Math.min(1, (player.soul || 0) / 100));
  if (soulPct > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(vx, vy, 9, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.fillRect(vx - 10, vy + 9 - soulPct * 18, 20, soulPct * 18);
    ctx.restore();
  }

  for (let i = 0; i < (player.maxHp || 5); i++) {
    const mx = 42 + i * 14;
    const my = 18;
    const filled = i < (player.hp ?? 5);
    ctx.fillStyle = filled ? '#f8fafc' : 'rgba(15, 23, 20, 0.65)';
    ctx.strokeStyle = '#09100c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mx, my - 5.5);
    ctx.quadraticCurveTo(mx + 4.5, my - 2, mx + 3.5, my + 3);
    ctx.quadraticCurveTo(mx, my + 6, mx - 3.5, my + 3);
    ctx.quadraticCurveTo(mx - 4.5, my - 2, mx, my - 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (filled) {
      ctx.fillStyle = '#09100c';
      ctx.beginPath();
      ctx.arc(mx - 1.3, my, 0.9, 0, Math.PI * 2);
      ctx.arc(mx + 1.3, my, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(43, 32, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 8.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${coinsCollected}`, 49, 35);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.font = '500 8px system-ui, -apple-system, sans-serif';
  ctx.fillText(world.name.replace(/^\d+\.\s*/, ''), VIEW_WIDTH - 12, 16);
  ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
  ctx.font = '500 6.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('[M] Map  ·  [J/C] Slash  ·  [Shift/X] Dash', VIEW_WIDTH - 12, 26);

  ctx.restore();
}

export function renderWorldMap(ctx, levels, currentLevelIdx, save, time) {
  ctx.save();
  // Deep vignetted backdrop
  const bgGrad = ctx.createRadialGradient(VIEW_WIDTH * 0.5, VIEW_HEIGHT * 0.5, 40, VIEW_WIDTH * 0.5, VIEW_HEIGHT * 0.5, 280);
  bgGrad.addColorStop(0, 'rgba(8, 22, 18, 0.72)');
  bgGrad.addColorStop(1, 'rgba(3, 8, 7, 0.92)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 11px Georgia, serif';
  ctx.fillText('MOSSVEIL — WORLD MAP', VIEW_WIDTH * 0.5, 26);

  // Hand-drawn multi-room Metroidvania corridor silhouettes (inspired by R04!)
  const rooms = [
    {
      label: 'Mossveil Grotto',
      cx: 132,
      cy: 162,
      color: 'rgba(134, 239, 172, 0.38)',
      pts: [[82, 154], [122, 154], [122, 146], [148, 146], [148, 154], [176, 154], [176, 174], [116, 174], [116, 182], [82, 182]],
      bench: [104, 166],
    },
    {
      label: 'Whispering Ridge',
      cx: 210,
      cy: 140,
      color: 'rgba(192, 132, 252, 0.34)',
      pts: [[176, 136], [202, 136], [202, 124], [234, 124], [234, 156], [176, 156]],
    },
    {
      label: 'Sunlit Canopy',
      cx: 274,
      cy: 112,
      color: 'rgba(110, 231, 183, 0.36)',
      pts: [[234, 102], [284, 102], [284, 94], [312, 94], [312, 128], [234, 128]],
      bench: [296, 112],
    },
    {
      label: 'Sunken Ruins',
      cx: 214,
      cy: 184,
      color: 'rgba(147, 197, 253, 0.32)',
      pts: [[176, 174], [248, 174], [248, 198], [218, 198], [218, 210], [198, 210], [198, 194], [176, 194]],
    },
    {
      label: 'Amber Canyon',
      cx: 344,
      cy: 128,
      color: 'rgba(251, 146, 60, 0.32)',
      pts: [[312, 118], [382, 118], [382, 142], [312, 142]],
    },
    {
      label: 'Twilight Spire',
      cx: 256,
      cy: 68,
      color: 'rgba(165, 180, 252, 0.32)',
      pts: [[242, 42], [270, 42], [270, 102], [242, 102]],
    },
    {
      label: 'Obsidian Deep',
      cx: 336,
      cy: 168,
      color: 'rgba(251, 113, 133, 0.30)',
      pts: [[292, 152], [374, 152], [374, 180], [344, 180], [344, 194], [292, 194]],
    },
    {
      label: 'Skyward Crown',
      cx: 318,
      cy: 56,
      color: 'rgba(253, 224, 71, 0.32)',
      pts: [[270, 46], [358, 46], [358, 68], [270, 68]],
    },
  ];

  rooms.forEach((rm, idx) => {
    const unlocked = idx <= (save?.unlockedLevel ?? 0) || idx <= 2;
    const isCurrent = idx === currentLevelIdx;
    ctx.fillStyle = isCurrent ? rm.color : unlocked ? 'rgba(110, 135, 118, 0.34)' : 'rgba(30, 41, 38, 0.25)';
    ctx.strokeStyle = isCurrent ? '#ffffff' : unlocked ? 'rgba(241, 245, 249, 0.78)' : 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = isCurrent ? 1.8 : 1.1;

    ctx.beginPath();
    rm.pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing blue bench/wayshrine icon (R04!)
    if (rm.bench && unlocked) {
      ctx.fillStyle = '#0c4a6e';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(rm.bench[0], rm.bench[1], 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(rm.bench[0] - 3, rm.bench[1] - 1, 6, 2);
    }

    // Room label
    ctx.fillStyle = unlocked ? '#f8fafc' : '#64748b';
    ctx.font = '500 6.8px Georgia, serif';
    ctx.fillText(rm.label, rm.cx, rm.pts[0][1] - 5);

    // Horned-mask player marker on current room
    if (isCurrent) {
      const pulse = 1 + Math.sin(time * 5) * 0.1;
      ctx.save();
      ctx.translate(rm.cx, rm.cy);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#09100c';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.quadraticCurveTo(-5, -3, -2, -8);
      ctx.quadraticCurveTo(0, -4, 1, -2);
      ctx.quadraticCurveTo(3, -5, 5, -8);
      ctx.quadraticCurveTo(6, -1, 4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  });

  ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
  ctx.font = '500 7.5px system-ui, sans-serif';
  ctx.fillText('Press [M] or [Tab] to close map', VIEW_WIDTH * 0.5, VIEW_HEIGHT - 16);
  ctx.restore();
}
