// Crisp 2D Canvas Sprite Loader & Hand-Crafted JRPG Character / Monster Renderer
// Loads Ren's real original HD hand-drawn sprite sheets (assets/sprites/hd/hero_dirs.png & side.png)
// and draws cohesive illustrated HD-2D companions (Lyra, Vance), Town NPCs, and distinct Enemy/Boss rigs.

import { ASSETS } from './data.js';

export function createSpriteBank() {
  const bank = {
    sideImg: null,
    sideMeta: null,
    dirsImg: null,
    dirsMeta: null,
    charSprites: {},
    monsterRawImgs: {},
    monsterSprites: {},
    battleBgs: {},
    worldMaps: {},
    skyHorizons: {},
    propSprites: {},
    ready: false,
  };

  // Convert a studio-white-background HD illustration into a crisp transparent tight-cropped sprite
  function buildCleanSprite(img, targetH = 260, enclosedMin = 28) {
    if (!img || !img.width || !img.height) return null;
    const targetW = Math.max(1, Math.round((img.width / img.height) * targetH));
    const c = document.createElement('canvas');
    c.width = targetW;
    c.height = targetH;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, targetW, targetH);

    const imgData = g.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;
    const total = targetW * targetH;
    const bgMask = new Uint8Array(total);
    const visited = new Uint8Array(total);

    const isNearWhite = (idx, strict) => {
      const p = idx * 4;
      const r = d[p];
      const gr = d[p + 1];
      const b = d[p + 2];
      const max = Math.max(r, gr, b);
      const min = Math.min(r, gr, b);
      if (strict) return min >= 238 && max - min <= 14;
      return min >= 224 && max - min <= 24;
    };

    // 1. Border flood-fill removes all exterior background cleanly up to dark ink outlines
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;
    const pushBorder = (x, y) => {
      const idx = y * targetW + x;
      if (visited[idx] || !isNearWhite(idx, false)) return;
      visited[idx] = 1;
      bgMask[idx] = 1;
      queue[qTail++] = idx;
    };
    for (let x = 0; x < targetW; x++) {
      pushBorder(x, 0);
      pushBorder(x, targetH - 1);
    }
    for (let y = 0; y < targetH; y++) {
      pushBorder(0, y);
      pushBorder(targetW - 1, y);
    }
    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % targetW;
      const cy = (cur - cx) / targetW;
      const neighbors = [
        cx > 0 ? cur - 1 : -1,
        cx + 1 < targetW ? cur + 1 : -1,
        cy > 0 ? cur - targetW : -1,
        cy + 1 < targetH ? cur + targetW : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && !visited[n] && isNearWhite(n, false)) {
          visited[n] = 1;
          bgMask[n] = 1;
          queue[qTail++] = n;
        }
      }
    }

    // 2. Also remove large enclosed pure-white gaps (between arms/legs/capes) while preserving tiny eye sclera
    const comp = [];
    for (let idx = 0; idx < total; idx++) {
      if (visited[idx] || !isNearWhite(idx, true)) continue;
      comp.length = 0;
      qHead = 0;
      qTail = 0;
      visited[idx] = 1;
      queue[qTail++] = idx;
      while (qHead < qTail) {
        const cur = queue[qHead++];
        comp.push(cur);
        const cx = cur % targetW;
        const cy = (cur - cx) / targetW;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx + 1 < targetW ? cur + 1 : -1,
          cy > 0 ? cur - targetW : -1,
          cy + 1 < targetH ? cur + targetW : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && !visited[n] && isNearWhite(n, true)) {
            visited[n] = 1;
            queue[qTail++] = n;
          }
        }
      }
      if (comp.length >= enclosedMin) {
        for (const pIdx of comp) bgMask[pIdx] = 1;
      }
    }

    // 3. Apply transparency + 1px soft edge defringe to eliminate white halo
    let minX = targetW;
    let maxX = 0;
    let minY = targetH;
    let maxY = 0;

    for (let idx = 0; idx < total; idx++) {
      if (bgMask[idx]) {
        d[idx * 4 + 3] = 0;
      }
    }
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const idx = y * targetW + x;
        if (bgMask[idx]) continue;
        const p = idx * 4;
        const touchesBg =
          (x > 0 && bgMask[idx - 1]) ||
          (x + 1 < targetW && bgMask[idx + 1]) ||
          (y > 0 && bgMask[idx - targetW]) ||
          (y + 1 < targetH && bgMask[idx + targetW]);
        if (touchesBg) {
          const avg = (d[p] + d[p + 1] + d[p + 2]) / 3;
          const spread = Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]);
          if (avg > 196 && spread < 28) {
            d[p + 3] = Math.round(d[p + 3] * 0.25);
          }
        }
        if (d[p + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    g.putImageData(imgData, 0, 0);

    if (maxX <= minX || maxY <= minY) return { canvas: c, aspect: targetW / targetH };
    const pad = 2;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(targetW - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(targetH - sy, maxY - minY + 1 + pad * 2);

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
    return { canvas: out, aspect: sw / sh };
  }

  function loadImg(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async function loadAll() {
    const charKeys = Object.keys(ASSETS.charSprites || {});
    const monsterKeys = Object.keys(ASSETS.monsterSprites || {});
    const bgKeys = Object.keys(ASSETS.battleBgs || {});
    const worldMapKeys = Object.keys(ASSETS.worldMaps || {});
    const skyKeys = Object.keys(ASSETS.skyHorizons || {});
    const propKeys = Object.keys(ASSETS.propSprites || {});
    const [sideMeta, dirsMeta, sideImg, dirsImg, ...restImgs] = await Promise.all([
      fetch(ASSETS.heroSheets.sideJson).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(ASSETS.heroSheets.dirsJson).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      loadImg(ASSETS.heroSheets.sideImg),
      loadImg(ASSETS.heroSheets.dirsImg),
      ...bgKeys.map((k) => loadImg(ASSETS.battleBgs[k])),
      ...worldMapKeys.map((k) => loadImg(ASSETS.worldMaps[k])),
      ...skyKeys.map((k) => loadImg(ASSETS.skyHorizons[k])),
      ...propKeys.map((k) => loadImg(ASSETS.propSprites[k])),
      ...charKeys.map((k) => loadImg(ASSETS.charSprites[k])),
      ...monsterKeys.map((k) => loadImg(ASSETS.monsterSprites[k])),
    ]);
    bank.sideMeta = sideMeta;
    bank.dirsMeta = dirsMeta;
    bank.sideImg = sideImg;
    bank.dirsImg = dirsImg;

    let cursor = 0;
    const bgImgs = restImgs.slice(cursor, cursor + bgKeys.length);
    cursor += bgKeys.length;
    const worldMapImgs = restImgs.slice(cursor, cursor + worldMapKeys.length);
    cursor += worldMapKeys.length;
    const skyImgs = restImgs.slice(cursor, cursor + skyKeys.length);
    cursor += skyKeys.length;
    const propImgs = restImgs.slice(cursor, cursor + propKeys.length);
    cursor += propKeys.length;
    const charImgs = restImgs.slice(cursor, cursor + charKeys.length);
    cursor += charKeys.length;
    const monsterImgs = restImgs.slice(cursor);

    bank.battleBgs = {};
    bgKeys.forEach((k, i) => {
      bank.battleBgs[k] = bgImgs[i];
    });

    bank.worldMaps = {};
    worldMapKeys.forEach((k, i) => {
      bank.worldMaps[k] = worldMapImgs[i];
    });

    bank.skyHorizons = {};
    skyKeys.forEach((k, i) => {
      bank.skyHorizons[k] = skyImgs[i];
    });

    bank.propSprites = {};
    propKeys.forEach((k, i) => {
      const cut = buildCleanSprite(propImgs[i], 220, 10);
      if (cut) bank.propSprites[k] = cut;
    });

    bank.charSprites = {};
    charKeys.forEach((k, i) => {
      const cut = buildCleanSprite(charImgs[i], 260, 30);
      if (cut) bank.charSprites[k] = cut;
    });

    bank.monsterRawImgs = {};
    bank.monsterSprites = {};
    monsterKeys.forEach((k, i) => {
      if (monsterImgs[i]) bank.monsterRawImgs[k] = monsterImgs[i];
    });

    bank.ready = true;
    return bank;
  }

  function getMonsterSprite(kind) {
    if (bank.monsterSprites[kind]) return bank.monsterSprites[kind];
    const raw = bank.monsterRawImgs[kind];
    if (!raw) return null;
    const isBoss = kind.startsWith('boss_');
    const cut = buildCleanSprite(raw, isBoss ? 320 : 240, 18);
    if (cut) bank.monsterSprites[kind] = cut;
    return cut;
  }

  // Draw Ren (MC) from his original HD hand-drawn sprite sheets
  function drawRen(ctx, x, y, opts = {}) {
    const {
      facing = 'down',
      moving = false,
      action = 'idle',
      time = 0,
      scale = 1,
      flipX = false,
      flash = false,
    } = opts;

    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(7, 12, 28, 0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 22 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    let img = null;
    let meta = null;
    let clipName = 'idle_side';
    let mirror = flipX;

    if (action === 'attack' || action === 'cast' || action === 'victory') {
      img = bank.sideImg;
      meta = bank.sideMeta;
      clipName =
        action === 'attack'
          ? 'dash_side'
          : action === 'victory'
            ? 'glide_side'
            : 'jump_side';
    } else if (facing === 'down' || facing === 'up') {
      img = bank.dirsImg;
      meta = bank.dirsMeta;
      clipName =
        facing === 'down'
          ? moving
            ? 'run_front'
            : 'idle_front'
          : moving
            ? 'run_back'
            : 'idle_back';
    } else {
      img = bank.sideImg;
      meta = bank.sideMeta;
      clipName = moving ? 'run_side' : 'idle_side';
      if (facing === 'left') mirror = true;
    }

    if (img && meta && meta.clips && meta.clips[clipName]) {
      const clip = meta.clips[clipName];
      const fps = clip.fps || 6;
      const idx = clip.frames[Math.floor(time * fps) % clip.frames.length];
      const rect = meta.frames[idx] || meta.frames[0];
      const drawW = 104 * scale;
      const drawH = 104 * scale;

      ctx.save();
      ctx.translate(x, y);
      if (mirror) ctx.scale(-1, 1);
      if (flash) ctx.globalAlpha = 0.55;
      ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, -drawW * 0.5, -drawH + 6 * scale, drawW, drawH);
      ctx.restore();
      return;
    }

    drawHeroFallback(ctx, x, y, scale, mirror, time);
  }

  function drawHeroFallback(ctx, x, y, scale, mirror, time) {
    const bob = Math.sin(time * 4) * 1.5;
    ctx.save();
    ctx.translate(x, y + bob);
    if (mirror) ctx.scale(-1, 1);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#2a3342';
    ctx.fillRect(-10, -24, 8, 22);
    ctx.fillRect(2, -24, 8, 22);
    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(-13, -52, 26, 29);
    ctx.fillStyle = '#c83e38';
    ctx.fillRect(-13, -55, 26, 7);
    ctx.fillStyle = '#f5cfb2';
    ctx.beginPath();
    ctx.arc(0, -64, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw any unique illustrated HD character sprite (Lyra, Vance, Archivist Maren, Captain Orin)
  function drawBespokeCharacter(ctx, id, x, y, opts = {}) {
    const {
      facing = 'right',
      moving = false,
      action = 'idle',
      time = 0,
      scale = 1,
      flash = false,
      phaseOffset = 0,
    } = opts;

    const spr = bank.charSprites[id];
    if (!spr) return;

    const t = time + phaseOffset;
    const mirror = facing === 'left';
    const walkBounce = moving ? Math.abs(Math.sin(t * 9.5)) * -5 * scale : 0;
    const walkTilt = moving ? Math.sin(t * 9.5) * 0.045 : 0;
    const breatheY = moving ? 1 : 1 + Math.sin(t * 2.8) * 0.012;
    const castLift = action === 'cast' ? -6 * scale : action === 'victory' ? Math.abs(Math.sin(t * 6)) * -8 * scale : 0;
    const actTilt = action === 'attack' ? 0.1 : 0;

    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(7, 12, 28, 0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 22 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Match Ren's effective figure height (~92px at scale=1) so every hero & NPC stands naturally together
    const drawH = 94 * scale;
    const drawW = drawH * spr.aspect;

    ctx.save();
    ctx.translate(x, y + walkBounce + castLift);
    if (mirror) ctx.scale(-1, 1);
    ctx.rotate(walkTilt + actTilt);
    ctx.scale(1, breatheY);
    if (flash) ctx.globalAlpha = 0.55;
    ctx.drawImage(spr.canvas, -drawW * 0.5, -drawH + 2 * scale, drawW, drawH);
    ctx.restore();
  }

  function drawCompanion(ctx, id, x, y, opts = {}) {
    drawBespokeCharacter(ctx, id, x, y, {
      ...opts,
      phaseOffset: id === 'lyra' ? 0.4 : 1.1,
    });
  }

  function drawNpc(ctx, npc, x, y, time) {
    const spriteId = bank.charSprites[npc.id]
      ? npc.id
      : npc.spriteFallback && bank.charSprites[npc.spriteFallback]
        ? npc.spriteFallback
        : 'maren';
    drawBespokeCharacter(ctx, spriteId, x, y, {
      facing: 'right',
      moving: false,
      action: 'idle',
      time,
      scale: 0.8,
      phaseOffset: (npc.x || 0) * 0.35,
    });
  }

  // Distinct Enemy & Boss Rigs (used in BOTH overworld patrols and side-view battle!)
  function drawEnemy(ctx, kind, x, y, opts = {}) {
    const {
      time = 0,
      scale = 1,
      down = false,
      charging = false,
      flash = false,
      palette = null,
      phase = 1,
    } = opts;

    const bob = down ? 8 * scale : Math.sin(time * 3.8 + x * 0.05) * 4 * scale;

    const isLargeBoss = kind.startsWith('boss_');
    ctx.save();
    // Ground contact shadow
    ctx.fillStyle = 'rgba(5, 9, 24, 0.44)';
    ctx.beginPath();
    ctx.ellipse(x, y, (isLargeBoss ? 68 : 28) * scale, (isLargeBoss ? 16 : 9) * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boss Charging Telegraph Aura
    if (charging) {
      const pulse = 0.55 + Math.sin(time * 14) * 0.35;
      ctx.strokeStyle = `rgba(255, 92, 114, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 82 * scale, 22 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(x, y + bob);
    if (down) {
      ctx.rotate(-0.22);
    }
    ctx.scale(scale, scale);
    if (flash) ctx.globalAlpha = 0.55;

    // Render Bespoke Illustrated HD-2D Monster / Boss Sprite when loaded!
    const mspr = getMonsterSprite(kind);
    if (mspr) {
      const floatingKinds = new Set([
        'wisp',
        'drake',
        'boss_seraph',
        'boss_lich',
        'boss_malakor',
        'boss_phantom',
        'boss_omega',
      ]);
      const heightMap = {
        slime: 90,
        wisp: 112,
        automaton: 120,
        knight: 122,
        drake: 132,
        boss_warden: 196,
        boss_inquisitor: 198,
        boss_lich: 198,
        boss_phantom: 196,
        boss_seraph: 214,
        boss_leviathan: 210,
        boss_malakor: 218,
        boss_omega: 218,
      };
      const drawH = heightMap[kind] || (isLargeBoss ? 204 : 114);
      const drawW = drawH * mspr.aspect;
      const isFloating = floatingKinds.has(kind);
      const hoverY = isFloating ? -10 + Math.sin(time * 2.7 + x * 0.03) * 7 : 0;
      const breathX = isFloating ? 1 : 1 + Math.sin(time * 3.4 + x * 0.04) * 0.018;
      const breathY = isFloating ? 1 : 1 - Math.sin(time * 3.4 + x * 0.04) * 0.018;

      // Phase 2 enraged crimson/gold aura behind bosses
      if (isLargeBoss && phase === 2) {
        const pulse = 0.22 + Math.sin(time * 7.5) * 0.08;
        ctx.fillStyle = `rgba(255, 76, 98, ${pulse})`;
        ctx.beginPath();
        ctx.arc(0, -drawH * 0.52 + hoverY, drawH * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(0, hoverY);
      ctx.scale(breathX, breathY);
      ctx.drawImage(mspr.canvas, -drawW * 0.5, -drawH + 6, drawW, drawH);
      ctx.restore();

      // Persona DOWN dizzy stars above knocked-down enemy!
      if (down) {
        ctx.globalAlpha = 1;
        const starY = -drawH - 6 + hoverY;
        for (let i = 0; i < 3; i++) {
          const a = time * 5.2 + (i * Math.PI * 2) / 3;
          const sx = Math.cos(a) * 22;
          const sy = starY + Math.sin(a) * 6;
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.arc(sx, sy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      return;
    }

    if (kind === 'slime') {
      const main = palette?.main || '#3ec5e8';
      const acc = palette?.accent || '#aef6ff';
      const sq = 1 + Math.sin(time * 5.2) * 0.06;
      ctx.scale(sq, 2 - sq);
      ctx.fillStyle = main;
      ctx.strokeStyle = '#0e2838';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-26, -4);
      ctx.quadraticCurveTo(-28, -42, 0, -46);
      ctx.quadraticCurveTo(28, -42, 26, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = acc;
      ctx.beginPath();
      ctx.ellipse(-9, -31, 7, 4, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b182e';
      ctx.beginPath();
      ctx.arc(4, -22, 3.6, 0, Math.PI * 2);
      ctx.arc(15, -22, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'automaton') {
      // Brass Clockwork Sentinel with spinning gear halo
      ctx.save();
      ctx.translate(0, -68);
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = '#f0cf7b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = '#f0cf7b';
        ctx.fillRect(Math.cos(a) * 20 - 3, Math.sin(a) * 20 - 3, 6, 6);
      }
      ctx.restore();

      ctx.fillStyle = '#40342a';
      ctx.fillRect(-16, -26, 10, 24);
      ctx.fillRect(6, -26, 10, 24);
      ctx.fillStyle = '#c99748';
      ctx.strokeStyle = '#241a0d';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-24, -74, 48, 50);
      ctx.strokeRect(-24, -74, 48, 50);
      // Glowing cyan core & crimson visor
      ctx.fillStyle = '#64f0ff';
      ctx.beginPath();
      ctx.arc(0, -48, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(-14, -92, 28, 18);
      ctx.fillStyle = '#ff5252';
      ctx.fillRect(-8, -85, 18, 5);
    } else if (kind === 'wisp') {
      // Floating Astral Wisp Lantern Spirit
      const floatY = -36 + Math.sin(time * 4.2) * 8;
      ctx.translate(0, floatY);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
      grad.addColorStop(0, '#fff4c2');
      grad.addColorStop(0.5, '#9b6bff');
      grad.addColorStop(1, 'rgba(155, 107, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffe082';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#1c1238';
      ctx.beginPath();
      ctx.arc(4, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(12, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'drake') {
      // Coastal Crimson Viaduct Drake
      const flap = Math.sin(time * 7) * 14;
      ctx.fillStyle = '#9e382e';
      ctx.strokeStyle = '#240b09';
      ctx.lineWidth = 2.4;
      // Wings
      ctx.beginPath();
      ctx.moveTo(-6, -54);
      ctx.lineTo(-46, -84 + flap);
      ctx.lineTo(-28, -42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body & head
      ctx.fillStyle = '#d65a47';
      ctx.beginPath();
      ctx.ellipse(0, -40, 26, 20, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f7cf72';
      ctx.beginPath();
      ctx.ellipse(6, -34, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Snout
      ctx.fillStyle = '#d65a47';
      ctx.beginPath();
      ctx.ellipse(26, -60, 16, 11, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(31, -63, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'knight') {
      // Pendulum Knight
      ctx.fillStyle = '#243154';
      ctx.strokeStyle = '#0e1426';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-16, -26, 11, 24);
      ctx.fillRect(5, -26, 11, 24);
      ctx.fillStyle = '#3c5186';
      ctx.fillRect(-22, -74, 44, 48);
      ctx.strokeRect(-22, -74, 44, 48);
      ctx.fillStyle = '#f0cf7b';
      ctx.fillRect(-26, -76, 52, 10);
      // Helmet + glowing visor
      ctx.fillStyle = '#2d3f6e';
      ctx.beginPath();
      ctx.arc(0, -88, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64f0ff';
      ctx.fillRect(1, -90, 13, 4.5);
      // Halberd
      ctx.strokeStyle = '#f0cf7b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(24, -4);
      ctx.lineTo(28, -108);
      ctx.stroke();
      ctx.fillStyle = '#a8f4ff';
      ctx.beginPath();
      ctx.moveTo(28, -108);
      ctx.lineTo(44, -92);
      ctx.lineTo(28, -76);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'boss_seraph') {
      // CHRONOS-SERAPH, WEAVER OF TIDES — Epic FF6/Chrono Trigger Multi-Part Celestial Boss!
      const hover = Math.sin(time * 2.2) * 7;
      ctx.translate(0, hover);

      // Giant spinning brass astrolabe rings behind the boss
      ctx.save();
      ctx.translate(0, -105);
      ctx.rotate(time * (phase === 2 ? 1.5 : 0.65));
      ctx.strokeStyle = phase === 2 ? '#ff7c8f' : '#f5d27a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = i % 3 === 0 ? '#64f0ff' : '#f5d27a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 69, Math.sin(a) * 69, i % 3 === 0 ? 5.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 6 Luminous Seraph Wings
      for (const s of [-1, 1]) {
        for (let w = 0; w < 3; w++) {
          const flutter = Math.sin(time * 3.5 + w * 0.9) * 8;
          ctx.fillStyle = w === 1 ? '#5ce1ff' : phase === 2 ? '#e65c7b' : '#e8c468';
          ctx.strokeStyle = '#141933';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(s * 18, -110 + w * 18);
          ctx.quadraticCurveTo(s * (78 + w * 10), -150 + w * 28 + flutter, s * (96 - w * 8), -96 + w * 28 + flutter);
          ctx.quadraticCurveTo(s * 54, -84 + w * 20, s * 18, -94 + w * 18);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Celestial armored torso & swinging pendulum core
      ctx.fillStyle = '#1f2d59';
      ctx.strokeStyle = '#f5d27a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-34, -142);
      ctx.lineTo(34, -142);
      ctx.lineTo(22, -46);
      ctx.lineTo(0, -24);
      ctx.lineTo(-22, -46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Swinging golden pendulum inside chest
      const swing = Math.sin(time * 3.8) * 14;
      ctx.strokeStyle = '#f5d27a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(swing, -62);
      ctx.stroke();
      ctx.fillStyle = phase === 2 ? '#ff5c72' : '#64f0ff';
      ctx.beginPath();
      ctx.arc(swing, -62, 11, 0, Math.PI * 2);
      ctx.fill();

      // Crowned Astral Visage
      ctx.fillStyle = '#f2eadc';
      ctx.beginPath();
      ctx.arc(0, -162, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5d27a';
      ctx.beginPath();
      ctx.moveTo(-18, -172);
      ctx.lineTo(-8, -196);
      ctx.lineTo(0, -182);
      ctx.lineTo(8, -196);
      ctx.lineTo(18, -172);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = phase === 2 ? '#ff5c72' : '#5ce1ff';
      ctx.fillRect(-10, -164, 20, 4.5);
    } else if (kind === 'boss_warden' || kind === 'boss_leviathan') {
      // Colossal Clockwork Titan / Abyssal Leviathan Boss Rig
      const isAbyss = kind === 'boss_leviathan';
      const hover = Math.sin(time * 2.5) * 6;
      ctx.translate(0, hover);
      const hull = isAbyss ? '#125c73' : '#7a5c32';
      const trim = isAbyss ? '#5ce896' : '#f0cf7b';
      const eye = phase === 2 ? '#ff5252' : isAbyss ? '#ffe082' : '#5ce1ff';

      // Spinning outer turbine / hydro-coil halo
      ctx.save();
      ctx.translate(0, -104);
      ctx.rotate(-time * (phase === 2 ? 1.8 : 0.8));
      ctx.strokeStyle = trim;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 70, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = trim;
        ctx.fillRect(Math.cos(a) * 68 - 5, Math.sin(a) * 68 - 5, 10, 10);
      }
      ctx.restore();

      // Massive armored hull & pauldrons
      ctx.fillStyle = hull;
      ctx.strokeStyle = '#0c1221';
      ctx.lineWidth = 3;
      ctx.fillRect(-52, -148, 104, 106);
      ctx.strokeRect(-52, -148, 104, 106);
      ctx.fillStyle = trim;
      ctx.fillRect(-62, -154, 124, 18);
      ctx.strokeRect(-62, -154, 124, 18);
      // Glowing boiler core
      ctx.fillStyle = eye;
      ctx.beginPath();
      ctx.arc(0, -96, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b1426';
      ctx.fillRect(-26, -184, 52, 30);
      ctx.fillStyle = eye;
      ctx.fillRect(-18, -173, 36, 9);
    } else if (kind === 'boss_inquisitor' || kind === 'boss_lich' || kind === 'boss_phantom') {
      // Regal Arcane / Spectral Duelist Boss Rig (Vael / Boreas-Lich / Zero-Hour Phantom)
      const hover = Math.sin(time * 2.8) * 8;
      ctx.translate(0, hover);
      const cloak = kind === 'boss_lich' ? '#1c4063' : kind === 'boss_phantom' ? '#3a1a52' : '#572247';
      const glow = kind === 'boss_lich' ? '#7ceeff' : kind === 'boss_phantom' ? '#ff80ab' : '#f5d27a';

      // Ethereal crescent sigil behind boss
      ctx.save();
      ctx.translate(0, -110);
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = phase === 2 ? '#ff5c72' : glow;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 66, 0.3, Math.PI * 1.75);
      ctx.stroke();
      ctx.restore();

      // Flowing mantle
      ctx.fillStyle = cloak;
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -168);
      ctx.lineTo(54, -36);
      ctx.lineTo(0, -18);
      ctx.lineTo(-54, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hooded visage & glowing eyes
      ctx.fillStyle = '#141326';
      ctx.beginPath();
      ctx.arc(0, -164, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = phase === 2 ? '#ff5252' : glow;
      ctx.fillRect(-11, -168, 8, 4);
      ctx.fillRect(3, -168, 8, 4);

      // Spectral Greatsword / Staff
      ctx.strokeStyle = glow;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(42, -16);
      ctx.lineTo(58, -196);
      ctx.stroke();
    } else if (kind === 'boss_malakor' || kind === 'boss_omega') {
      // ULTIMATE FF6-STYLE MULTI-RING CELESTIAL SOVEREIGN (Malakor / Omega-Pendulum)
      const isOmega = kind === 'boss_omega';
      const hover = Math.sin(time * 2.1) * 9;
      ctx.translate(0, hover);

      // Soft celestial aura halo behind boss (lightweight layered translucent halos)
      ctx.fillStyle = phase === 2 ? 'rgba(255, 82, 82, 0.14)' : isOmega ? 'rgba(92, 225, 255, 0.13)' : 'rgba(214, 162, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(0, -118, 112, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240, 207, 123, 0.12)';
      ctx.beginPath();
      ctx.arc(0, -118, 76, 0, Math.PI * 2);
      ctx.fill();

      // Twin counter-rotating ornate Grand Astrolabe rings with clockwork ticks
      for (const dir of [1, -1]) {
        const radius = dir === 1 ? 88 : 66;
        ctx.save();
        ctx.translate(0, -116);
        ctx.rotate(time * dir * (phase === 2 ? 1.5 : 0.72));
        ctx.strokeStyle = dir === 1 ? '#f0cf7b' : isOmega ? '#ff6961' : '#c084fc';
        ctx.lineWidth = dir === 1 ? 5 : 3;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 230, 158, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, radius - 8, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const x1 = Math.cos(a) * (radius - 9);
          const y1 = Math.sin(a) * (radius - 9);
          const x2 = Math.cos(a) * radius;
          const y2 = Math.sin(a) * radius;
          ctx.strokeStyle = '#ffe69e';
          ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          if (i % 2 === 0) {
            ctx.fillStyle = phase === 2 ? '#ff6961' : '#ffe69e';
            ctx.beginPath();
            ctx.arc(x2, y2, 3.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 8 Layered Imperial Metallic-Gold & Twilight Wings (with dual-tone feather highlight)
      for (const s of [-1, 1]) {
        for (let w = 0; w < 4; w++) {
          const fl = Math.sin(time * 3.6 + w * 0.7) * 7;
          ctx.fillStyle = w % 2 === 0 ? (isOmega ? '#d9a441' : '#c73632') : '#2a1d54';
          ctx.strokeStyle = '#ffe69e';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(s * 20, -124 + w * 17);
          ctx.quadraticCurveTo(s * (90 + w * 8), -168 + w * 24 + fl, s * (114 - w * 9), -106 + w * 25 + fl);
          ctx.quadraticCurveTo(s * 60, -90 + w * 17, s * 20, -106 + w * 17);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Inner feather ridge highlight
          ctx.strokeStyle = w % 2 === 0 ? 'rgba(255, 246, 214, 0.72)' : 'rgba(138, 108, 212, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(s * 26, -115 + w * 17);
          ctx.quadraticCurveTo(s * (78 + w * 5), -144 + w * 22 + fl * 0.8, s * (100 - w * 8), -108 + w * 24 + fl);
          ctx.stroke();
        }
      }

      // Swinging gilded pendulum tip beneath sovereign chassis
      const pendSwing = Math.sin(time * 2.8) * 14;
      ctx.strokeStyle = '#f0cf7b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(pendSwing, 6);
      ctx.stroke();
      ctx.fillStyle = '#ffe69e';
      ctx.beginPath();
      ctx.moveTo(pendSwing, -4);
      ctx.lineTo(pendSwing + 8, 8);
      ctx.lineTo(pendSwing, 18);
      ctx.lineTo(pendSwing - 8, 8);
      ctx.closePath();
      ctx.fill();

      // Sovereign Obsidian-Gold Armored Chassis
      ctx.fillStyle = '#181438';
      ctx.strokeStyle = '#ffe69e';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-40, -156);
      ctx.lineTo(40, -156);
      ctx.lineTo(28, -40);
      ctx.lineTo(0, -16);
      ctx.lineTo(-28, -40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner gold filigree chest trim
      ctx.strokeStyle = 'rgba(240, 207, 123, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-26, -144);
      ctx.lineTo(0, -34);
      ctx.lineTo(26, -144);
      ctx.stroke();

      // Pulsing Crystalline Zero-Hour Core (layered concentric jewel)
      const coreR = 19 * (1 + Math.sin(time * 5.2) * 0.08);
      ctx.fillStyle = phase === 2 ? '#8f1622' : '#144c8c';
      ctx.beginPath();
      ctx.arc(0, -102, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe69e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = phase === 2 ? '#ff6961' : '#5ce1ff';
      ctx.beginPath();
      ctx.arc(0, -102, coreR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4, -106, coreR * 0.28, 0, Math.PI * 2);
      ctx.fill();

      // Crowned Horologist Helm & Glowing Visor
      ctx.fillStyle = '#dfe5f5';
      ctx.strokeStyle = '#ffe69e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -176, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f0cf7b';
      ctx.beginPath();
      ctx.moveTo(-21, -186);
      ctx.lineTo(-10, -216);
      ctx.lineTo(0, -196);
      ctx.lineTo(10, -216);
      ctx.lineTo(21, -186);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#785012';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#0c1026';
      ctx.fillRect(-13, -181, 26, 7);
      ctx.fillStyle = phase === 2 ? '#ff5252' : '#5ce1ff';
      ctx.fillRect(-10, -179, 20, 3);
    }

    // Persona DOWN dizzy stars above knocked-down enemy!
    if (down) {
      ctx.globalAlpha = 1;
      const starY = isLargeBoss ? -212 : -94;
      for (let i = 0; i < 3; i++) {
        const a = time * 5.2 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 20;
        const sy = starY + Math.sin(a) * 6;
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawProp(ctx, id, x, y, opts = {}) {
    const spr = bank.propSprites[id];
    if (!spr) return false;
    const {
      height = 64,
      flipX = false,
      time = 0,
      phase = 0,
      bobAmp = 0,
      tiltAmp = 0,
      shadowRx = 26,
      shadowRy = 8,
      shadowY = 2,
      waterWake = false,
      ruinTint = false,
      alpha = 1,
    } = opts;

    const bob = bobAmp ? Math.sin(time * 2.1 + phase) * bobAmp : 0;
    const tilt = tiltAmp ? Math.sin(time * 1.45 + phase) * tiltAmp : 0;
    const drawW = height * spr.aspect;

    ctx.save();
    if (waterWake) {
      const wakePulse = 1 + Math.sin(time * 2.3 + phase) * 0.08;
      ctx.strokeStyle = ruinTint ? 'rgba(255, 134, 146, 0.30)' : 'rgba(224, 248, 255, 0.44)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y + shadowY + 2, shadowRx * 1.18 * wakePulse, shadowRy * 1.18 * wakePulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft contact / water shadow
    ctx.fillStyle = 'rgba(6, 12, 26, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + shadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y + bob);
    if (flipX) ctx.scale(-1, 1);
    if (tilt) ctx.rotate(tilt);
    ctx.globalAlpha = alpha;
    ctx.drawImage(spr.canvas, -drawW * 0.5, -height + shadowY + 4, drawW, height);
    ctx.restore();
    return true;
  }

  return {
    bank,
    loadAll,
    drawRen,
    drawCompanion,
    drawNpc,
    drawEnemy,
    drawProp,
  };
}
