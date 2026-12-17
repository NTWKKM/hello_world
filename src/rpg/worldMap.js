// Epic Interactive World Map Renderer (FF6 World of Balance <-> World of Ruin Atlas)
// Renders full-bleed painterly continent map with time-of-day lighting, drifting clouds,
// animated sea shimmer, temporal rifts, curved route lines, party airship beacon,
// and direct pointer hit-testing for all 9 zones.

const LABEL_OFFSETS = {
  harbor: { dx: 0, dy: 24, align: 'center' },
  viaduct: { dx: 0, dy: -22, align: 'center' },
  lantern: { dx: 0, dy: 24, align: 'center' },
  blossom: { dx: 0, dy: 24, align: 'center' },
  skybridge: { dx: -16, dy: -16, align: 'right' },
  sanctum: { dx: 18, dy: -14, align: 'left' },
  glacier: { dx: 0, dy: 24, align: 'center' },
  abyss: { dx: 0, dy: 24, align: 'center' },
  summit: { dx: 0, dy: -22, align: 'center' },
};

const BIOME_COLORS = {
  coastal_town: '#5ce1ff',
  clockwork_ruins: '#f0cf7b',
  rainy_canal: '#ffb36b',
  golden_blossom: '#ff9ebb',
  cloudsea: '#ffe69e',
  astral_spire: '#c7a4ff',
  aurora_glacier: '#64f5d2',
  biolum_abyss: '#4ff2a8',
  crimson_summit: '#ff6961',
};

export function createWorldMap(sprites) {
  let time = 0;
  let pointerNx = 0.5;
  let pointerNy = 0.5;
  let smoothPx = 0.5;
  let smoothPy = 0.5;

  const clouds = Array.from({ length: 14 }, (_, i) => ({
    x: (i * 0.13 + 0.04) % 1.2 - 0.1,
    y: 0.08 + ((i * 0.17) % 0.72),
    rx: 70 + (i % 4) * 38,
    ry: 24 + (i % 3) * 14,
    speed: 0.0045 + (i % 4) * 0.0022,
    alpha: 0.12 + (i % 3) * 0.05,
  }));

  const motes = Array.from({ length: 48 }, (_, i) => ({
    x: (i * 0.173) % 1,
    y: (i * 0.291) % 1,
    r: 1.2 + (i % 3) * 0.85,
    speedY: 0.012 + (i % 5) * 0.006,
    phase: i * 1.1,
  }));

  const shimmers = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 0.097 + 0.03) % 1,
    y: (i * 0.193 + 0.05) % 1,
    phase: i * 0.9,
    len: 8 + (i % 4) * 5,
  }));

  function buildCloudSprite(rgb, alphaScale = 1) {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 110;
    const g = c.getContext('2d');
    const puffs = [
      { x: 120, y: 56, r: 52, a: 0.28 },
      { x: 78, y: 60, r: 38, a: 0.22 },
      { x: 162, y: 58, r: 40, a: 0.22 },
      { x: 112, y: 44, r: 34, a: 0.2 },
    ];
    for (const pf of puffs) {
      const gr = g.createRadialGradient(pf.x, pf.y, 4, pf.x, pf.y, pf.r);
      gr.addColorStop(0, `rgba(${rgb}, ${pf.a * alphaScale})`);
      gr.addColorStop(0.55, `rgba(${rgb}, ${pf.a * 0.42 * alphaScale})`);
      gr.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  const cloudSprites = {
    day: buildCloudSprite('255, 255, 255', 0.95),
    warm: buildCloudSprite('255, 200, 158', 0.9),
    night: buildCloudSprite('140, 178, 238', 0.72),
    ruin: buildCloudSprite('56, 16, 32', 1.15),
  };

  function setPointer(clientX, clientY, rect) {
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    pointerNx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    pointerNy = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  }

  function update(dt) {
    time += dt;
    smoothPx += (pointerNx - smoothPx) * Math.min(1, dt * 5);
    smoothPy += (pointerNy - smoothPy) * Math.min(1, dt * 5);
    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.22) c.x = -0.22;
    }
  }

  // Computes exact painted map rectangle used by BOTH render() and hitTestNode()
  function computeMapRect(width, height, img) {
    const imgAspect = img && img.width && img.height ? img.width / img.height : 16 / 9;
    const viewAspect = width / Math.max(1, height);
    const parallaxX = (0.5 - smoothPx) * (viewAspect >= 1.1 ? 18 : 6);
    const parallaxY = (0.5 - smoothPy) * (viewAspect >= 1.1 ? 12 : 4);
    const breathe = 1 + Math.sin(time * 0.35) * 0.005;

    if (viewAspect >= 1.12) {
      // Desktop / wide landscape: full-bleed cover with slight overscan
      let drawW = width * 1.035 * breathe;
      let drawH = drawW / imgAspect;
      if (drawH < height * 1.035 * breathe) {
        drawH = height * 1.035 * breathe;
        drawW = drawH * imgAspect;
      }
      const x = (width - drawW) * 0.5 + parallaxX;
      // Lift map slightly so bottom ribbon card rests cleanly over southern ocean
      const y = (height - drawH) * 0.42 + parallaxY;
      return { x, y, w: drawW, h: drawH, isPortrait: false };
    }

    // Mobile portrait: fit continent cleanly in vertical middle between top controls and bottom inspector
    const drawW = width * 1.0;
    const drawH = drawW / imgAspect;
    const x = (width - drawW) * 0.5 + parallaxX * 0.4;
    const y = Math.max(154, (height - 190 - drawH) * 0.54) + parallaxY * 0.4;
    return { x, y, w: drawW, h: drawH, isPortrait: true };
  }

  function projectNode(node, mapRect) {
    return {
      x: mapRect.x + node.x * mapRect.w,
      y: mapRect.y + node.y * mapRect.h,
    };
  }

  function hitTestNode(clientX, clientY, canvasRect, mapState) {
    if (!canvasRect || !mapState) return null;
    const mx = clientX - canvasRect.left;
    const my = clientY - canvasRect.top;
    const img = sprites.bank.worldMaps?.[mapState.mapAssetKey];
    const mapRect = computeMapRect(canvasRect.width, canvasRect.height, img);

    let best = null;
    let bestDist = mapRect.isPortrait ? 30 : 34;
    for (const node of mapState.nodes) {
      const p = projectNode(node, mapRect);
      const d = Math.hypot(mx - p.x, my - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function drawCompassRose(ctx, cx, cy, r, isRuined) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = isRuined ? '#ff9b8c' : '#f0cf7b';
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle slow astrolabe tick rotation
    ctx.save();
    ctx.rotate(time * 0.06);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const inner = i % 4 === 0 ? r * 0.55 : r * 0.78;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();

    // Cardinal 4-point star
    ctx.fillStyle = isRuined ? '#ff6961' : '#ffe69e';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
      ctx.lineTo(Math.cos(a + 0.35) * r * 0.24, Math.sin(a + 0.35) * r * 0.24);
      ctx.lineTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.35) * r * 0.24, Math.sin(a - 0.35) * r * 0.24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRoute(ctx, route, mapRect, isRuined) {
    if (!route.fromNode || !route.toNode) return;
    const p1 = projectNode(route.fromNode, mapRect);
    const p2 = projectNode(route.toNode, mapRect);

    // Gentle cartographic curve offset perpendicular to segment
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const curveFactor = route.kind === 'rift' ? -0.18 : route.kind === 'sky' ? -0.14 : 0.1;
    const cx = mx - dy * curveFactor;
    const cy = my + dx * curveFactor;

    ctx.save();
    const isUnlocked = route.unlocked;
    let strokeColor = 'rgba(240, 207, 123, 0.78)';
    let glowColor = 'rgba(255, 230, 158, 0.45)';
    let dash = [7, 6];

    if (route.kind === 'sea') {
      strokeColor = isRuined ? 'rgba(110, 240, 188, 0.72)' : 'rgba(92, 225, 255, 0.78)';
      glowColor = 'rgba(92, 225, 255, 0.35)';
      dash = [5, 7];
    } else if (route.kind === 'sky') {
      strokeColor = 'rgba(255, 234, 168, 0.88)';
      glowColor = 'rgba(255, 224, 120, 0.5)';
      dash = [10, 5];
    } else if (route.kind === 'rift') {
      strokeColor = isRuined ? 'rgba(255, 110, 148, 0.85)' : 'rgba(216, 148, 255, 0.82)';
      glowColor = 'rgba(214, 108, 255, 0.45)';
      dash = [4, 5];
    }

    if (!isUnlocked) {
      ctx.globalAlpha = 0.22;
      strokeColor = 'rgba(170, 190, 220, 0.5)';
      glowColor = 'transparent';
    } else {
      ctx.globalAlpha = route.active ? 0.92 : 0.62;
    }

    // Soft outer glow
    if (isUnlocked) {
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
      ctx.stroke();
    }

    // Crisp animated dashed route
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = route.active ? 2.4 : 1.7;
    ctx.setLineDash(dash);
    ctx.lineDashOffset = -time * (route.kind === 'rift' ? 24 : 14);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Travelling starlight spark on active routes
    if (isUnlocked) {
      const u = (time * (route.kind === 'rift' ? 0.34 : 0.22) + (p1.x * 0.002)) % 1;
      const inv = 1 - u;
      const sx = inv * inv * p1.x + 2 * inv * u * cx + u * u * p2.x;
      const sy = inv * inv * p1.y + 2 * inv * u * cy + u * u * p2.y;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawNode(ctx, node, mapRect, selectedId, hoveredId, isRuined) {
    const p = projectNode(node, mapRect);
    const isSelected = node.id === selectedId;
    const isHovered = node.id === hoveredId;
    const isCurrent = node.isCurrent;
    const accent = BIOME_COLORS[node.biome] || '#f0cf7b';
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2 + node.x * 8);

    ctx.save();
    ctx.translate(p.x, p.y);

    // Selected or hovered radiant ring
    if (isSelected || isHovered) {
      const haloR = isSelected ? 22 + pulse * 4 : 18;
      const g = ctx.createRadialGradient(0, 0, 5, 0, 0, haloR + 8);
      g.addColorStop(0, isSelected ? 'rgba(255, 230, 158, 0.52)' : 'rgba(92, 225, 255, 0.34)');
      g.addColorStop(1, 'rgba(255, 230, 158, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#ffe69e' : '#5ce1ff';
      ctx.lineWidth = isSelected ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Current Party Location orbiting Persona star-ring
    if (isCurrent) {
      ctx.save();
      ctx.rotate(time * 1.1);
      ctx.strokeStyle = isRuined ? '#e2182c' : '#f5c81a';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Main Persona graphic diamond pin
    const r = isSelected ? 10.5 : isCurrent ? 10 : node.isDiscovered ? 8.5 : 6.5;
    ctx.fillStyle = '#0b0b0f';
    ctx.beginPath();
    ctx.moveTo(2, -r);
    ctx.lineTo(r + 4, 2);
    ctx.lineTo(2, r + 4);
    ctx.lineTo(-r, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = node.isDiscovered ? '#0b0b0f' : 'rgba(11, 11, 15, 0.78)';
    ctx.strokeStyle = isCurrent
      ? '#f5c81a'
      : isSelected
        ? '#e2182c'
        : node.isDiscovered
          ? '#f8f5ec'
          : 'rgba(200, 196, 186, 0.55)';
    ctx.lineWidth = isSelected || isCurrent ? 2.6 : 1.8;

    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.lineTo(r + 2, 0);
    ctx.lineTo(0, r + 2);
    ctx.lineTo(-r - 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner graphic star core
    ctx.fillStyle = isSelected ? '#e2182c' : node.isDiscovered ? (isRuined ? '#ff3b52' : '#f5c81a') : 'rgba(150, 148, 144, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.58, 0);
    ctx.lineTo(0, r * 0.58);
    ctx.lineTo(-r * 0.58, 0);
    ctx.closePath();
    ctx.fill();

    // Bold Persona Party Pointer above current location
    if (isCurrent) {
      const bobY = -26 + Math.sin(time * 4.5) * 3.5;
      ctx.fillStyle = '#e2182c';
      ctx.strokeStyle = '#f8f5ec';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, bobY + 10);
      ctx.lineTo(-7, bobY - 4);
      ctx.lineTo(0, bobY - 1);
      ctx.lineTo(7, bobY - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Comic Boss / Superboss / Quest stamp beside node
    if (node.isDiscovered && (node.hasSuperboss || node.hasBoss || node.hasQuest)) {
      const bx = r + 9;
      const by = -r - 3;
      ctx.fillStyle = node.hasSuperboss ? '#c084fc' : node.hasBoss ? '#e2182c' : '#f5c81a';
      ctx.strokeStyle = '#0b0b0f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = node.hasBoss ? '#f8f5ec' : '#0b0b0f';
      ctx.font = '700 9px "Space Grotesk", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.hasSuperboss ? '★' : node.hasBoss ? '!' : '?', bx, by + 0.5);
    }

    // Persona 5 Tokyo Map Style Labels: bold tilted cut-strip on Selected/Current, crisp graphic ink text on others
    const showLabel = !mapRect.isPortrait || isSelected || isHovered || isCurrent;
    if (showLabel) {
      const lblCfg = LABEL_OFFSETS[node.id] || { dx: 0, dy: 24, align: 'center' };
      const fontSize = mapRect.isPortrait ? 12 : isSelected ? 13 : 11.5;
      ctx.font = `700 ${fontSize}px "Space Grotesk", system-ui, sans-serif`;
      const labelText = node.name;
      const tw = ctx.measureText(labelText).width;

      let cx = lblCfg.dx;
      if (lblCfg.align === 'left') cx = lblCfg.dx + tw * 0.5;
      else if (lblCfg.align === 'right') cx = lblCfg.dx - tw * 0.5;

      if (mapRect.isPortrait) {
        const minCx = 14 + tw * 0.5 - p.x;
        const maxCx = mapRect.w - 14 - tw * 0.5 - p.x;
        cx = Math.max(minCx, Math.min(maxCx, cx));
      }
      const cy = lblCfg.dy;

      if (isSelected || isCurrent) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.035);
        const bw = tw + 18;
        const bh = fontSize + 8;
        ctx.fillStyle = isSelected ? '#e2182c' : '#f5c81a';
        ctx.fillRect(-bw * 0.5 + 3, -bh * 0.5 + 3, bw, bh);
        ctx.fillStyle = '#0b0b0f';
        ctx.strokeStyle = '#f8f5ec';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
        ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
        ctx.fillStyle = isSelected ? '#f5c81a' : '#f8f5ec';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, 0, 0.5);
        ctx.restore();
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0b0b0f';
        ctx.lineWidth = 4;
        ctx.strokeText(labelText, cx, cy);
        ctx.fillStyle = node.isDiscovered ? '#f8f5ec' : 'rgba(210, 208, 202, 0.78)';
        ctx.fillText(labelText, cx, cy);
      }
    }

    ctx.restore();
  }

  let cachedBaseCanvas = null;
  let cachedBaseKey = null;

  function ensureBaseMapCache(width, height, img, mapRect, isRuined) {
    const key = `${width}x${height}:${isRuined ? 'r' : 'b'}:${img ? img.src : 'none'}`;
    if (cachedBaseKey === key && cachedBaseCanvas) return cachedBaseCanvas;

    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d');

    const bgGrad = g.createLinearGradient(0, 0, 0, height);
    if (isRuined) {
      bgGrad.addColorStop(0, '#120718');
      bgGrad.addColorStop(0.5, '#260d1c');
      bgGrad.addColorStop(1, '#0d0714');
    } else {
      bgGrad.addColorStop(0, '#091936');
      bgGrad.addColorStop(0.5, '#0e2d54');
      bgGrad.addColorStop(1, '#07142a');
    }
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, width, height);

    if (img && img.width > 0) {
      g.drawImage(img, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
      if (mapRect.isPortrait) {
        const topFade = g.createLinearGradient(0, mapRect.y, 0, mapRect.y + 34);
        topFade.addColorStop(0, isRuined ? '#120718' : '#091936');
        topFade.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = topFade;
        g.fillRect(mapRect.x, mapRect.y, mapRect.w, 34);

        const botFade = g.createLinearGradient(0, mapRect.y + mapRect.h - 36, 0, mapRect.y + mapRect.h);
        botFade.addColorStop(0, 'rgba(0,0,0,0)');
        botFade.addColorStop(1, isRuined ? '#0d0714' : '#07142a');
        g.fillStyle = botFade;
        g.fillRect(mapRect.x, mapRect.y + mapRect.h - 36, mapRect.w, 36);
      }
    }

    // Subtle Cartographic Rhumb Lines baked onto base layer
    g.strokeStyle = isRuined ? 'rgba(255, 140, 128, 0.08)' : 'rgba(240, 207, 123, 0.09)';
    g.lineWidth = 1;
    const gridStep = 140;
    for (let x = gridStep; x < width; x += gridStep) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, height);
      g.stroke();
    }
    for (let y = gridStep; y < height; y += gridStep) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(width, y);
      g.stroke();
    }

    cachedBaseCanvas = c;
    cachedBaseKey = key;
    return c;
  }

  function render(ctx, width, height, mapState, selectedNodeId, hoveredNodeId) {
    if (!mapState) return;
    const atmo = mapState.atmosphere;
    const isRuined = mapState.isRuined;
    const img = sprites.bank.worldMaps?.[mapState.mapAssetKey];
    const mapRect = computeMapRect(width, height, img);

    // 1. Instant blit of cached painted continent map + rhumb lines
    const base = ensureBaseMapCache(width, height, img, mapRect, isRuined);
    ctx.drawImage(base, 0, 0);

    // 2. Animated Ocean Shimmer Glints
    ctx.save();
    for (const s of shimmers) {
      const tw = 0.5 + 0.5 * Math.sin(time * 2.4 + s.phase);
      if (tw < 0.62) continue;
      const sx = mapRect.x + s.x * mapRect.w;
      const sy = mapRect.y + s.y * mapRect.h;
      ctx.strokeStyle = isRuined
        ? `rgba(255, 118, 132, ${(tw - 0.55) * 0.45})`
        : `rgba(220, 248, 255, ${(tw - 0.55) * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx - s.len * 0.5, sy);
      ctx.lineTo(sx + s.len * 0.5, sy);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Time-of-Day Atmospheric Wash + Sunbeams
    if (atmo.mapTint && atmo.mapTint !== 'rgba(255, 255, 255, 0)') {
      ctx.fillStyle = atmo.mapTint;
      ctx.fillRect(0, 0, width, height);
    }

    if (atmo.sunBeamAlpha > 0.05 && !isRuined) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 232, 178, ${atmo.sunBeamAlpha * 0.32})`;
      ctx.beginPath();
      ctx.moveTo(width * 0.05, 0);
      ctx.lineTo(width * 0.38, 0);
      ctx.lineTo(width * 0.66, height);
      ctx.lineTo(width * 0.24, height);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Progression Visual FX: Floating Continent Aura (Act III+) or Ruin Eclipse (Act IV+)
    if (mapState.epoch.floatingSpireActive && !isRuined) {
      const sanctumNode = mapState.nodes.find((n) => n.id === 'sanctum');
      if (sanctumNode) {
        const sp = projectNode(sanctumNode, mapRect);
        const auraR = 44 + Math.sin(time * 2.5) * 7;
        ctx.fillStyle = 'rgba(255, 234, 158, 0.22)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, auraR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isRuined) {
      const summitNode = mapState.nodes.find((n) => n.id === 'summit');
      if (summitNode) {
        const ep = projectNode(summitNode, mapRect);
        ctx.save();
        ctx.translate(ep.x, ep.y);
        ctx.rotate(time * 0.4);
        ctx.strokeStyle = 'rgba(255, 198, 120, 0.52)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 5. Soft Pre-Baked Painterly Cloud Layers / Ash Storm Fronts
    const cloudSpr = isRuined
      ? cloudSprites.ruin
      : atmo.timePhaseId === 'night'
        ? cloudSprites.night
        : atmo.timePhaseId === 'dusk' || atmo.timePhaseId === 'dawn'
          ? cloudSprites.warm
          : cloudSprites.day;
    ctx.save();
    for (const c of clouds) {
      const cx = c.x * width;
      const cy = c.y * height;
      const w = c.rx * 2.4;
      const h = c.ry * 2.8;
      ctx.globalAlpha = Math.min(0.85, c.alpha * 3.2);
      ctx.drawImage(cloudSpr, cx - w * 0.5, cy - h * 0.5, w, h);
    }
    ctx.restore();

    // 6. Rising Embers (Ruin) or Twinkling Starlight (Night)
    if (isRuined || atmo.starAlpha > 0.25) {
      ctx.save();
      for (const m of motes) {
        const mx = ((m.x + Math.sin(time * 0.7 + m.phase) * 0.015) % 1) * width;
        const my = isRuined
          ? ((m.y - time * m.speedY + 10) % 1) * height
          : m.y * height;
        const a = isRuined
          ? 0.34 + 0.42 * Math.abs(Math.sin(time * 3 + m.phase))
          : atmo.starAlpha * (0.25 + 0.5 * Math.abs(Math.sin(time * 2.2 + m.phase)));
        ctx.fillStyle = isRuined
          ? `rgba(255, 128, 92, ${a})`
          : `rgba(246, 240, 210, ${a})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7. Curved Animated Routes
    for (const r of mapState.routes) {
      drawRoute(ctx, r, mapRect, isRuined);
    }

    // 8. Interactive Zone Nodes (selected node on top)
    for (const node of mapState.nodes) {
      if (node.id === selectedNodeId) continue;
      drawNode(ctx, node, mapRect, selectedNodeId, hoveredNodeId, isRuined);
    }
    const selNode = mapState.nodes.find((n) => n.id === selectedNodeId);
    if (selNode) {
      drawNode(ctx, selNode, mapRect, selectedNodeId, hoveredNodeId, isRuined);
    }

    // 9. Persona 4/5 Graphic Diagonal Framing Strips & Readability Scrim
    const topFade = ctx.createLinearGradient(0, 0, 0, 110);
    topFade.addColorStop(0, `rgba(11, 11, 15, ${isRuined ? 0.58 : 0.44})`);
    topFade.addColorStop(1, 'rgba(11, 11, 15, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, width, 110);

    const botFade = ctx.createLinearGradient(0, height - 140, 0, height);
    botFade.addColorStop(0, 'rgba(11, 11, 15, 0)');
    botFade.addColorStop(1, `rgba(11, 11, 15, ${isRuined ? 0.68 : 0.54})`);
    ctx.fillStyle = botFade;
    ctx.fillRect(0, height - 140, width, 140);

    // Subtle Persona diagonal corner graphic stripes
    ctx.save();
    ctx.strokeStyle = isRuined ? '#e2182c' : '#f5c81a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, height - 48);
    ctx.lineTo(96, height);
    ctx.moveTo(width - 96, height);
    ctx.lineTo(width, height - 48);
    ctx.stroke();
    ctx.restore();
  }

  return {
    update,
    render,
    setPointer,
    hitTestNode,
  };
}
