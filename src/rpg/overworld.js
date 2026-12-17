// Classic Top-Down 2D JRPG Overworld Engine (Chrono Trigger / FF6 / Chained Echoes style)
// High-performance offscreen tilemap baking + caterpillar party follow + visible patrolling enemies.

import { isWalkableTile } from './data.js';
import { ZONES } from './story.js';

const TILE = 48;

export function createOverworld(spriteBank) {
  const trail = [];
  const runtimePatrols = new Map();
  let zoneTime = 0;

  // Baked static offscreen map canvas for blazing-fast 60fps Canvas2D rendering
  let bakedZoneId = null;
  let bakedCanvas = null;

  const motes = Array.from({ length: 24 }, (_, i) => ({
    x: (i * 137) % 1200,
    y: (i * 89) % 760,
    r: 1.5 + (i % 3) * 0.8,
    speed: 10 + (i % 5) * 6,
    phase: i * 0.7,
  }));

  function bakeZoneMap(zone) {
    const c = document.createElement('canvas');
    c.width = zone.width * TILE;
    c.height = zone.height * TILE;
    const g = c.getContext('2d');
    const pal = zone.palette;

    const at = (tx, ty) => {
      if (ty < 0 || ty >= zone.height || tx < 0 || tx >= zone.width) return '~';
      return zone.map[ty][tx] || '~';
    };
    const isWater = (ch) => ch === '~';

    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        const ch = zone.map[y][x];
        const px = x * TILE;
        const py = y * TILE;
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;

        if (ch === '~') {
          g.fillStyle = (x + y) % 2 === 0 ? pal.water : pal.water;
          g.fillRect(px, py, TILE, TILE);
          // Subtle deep-water ripple shimmer
          g.fillStyle = pal.waterHi;
          g.globalAlpha = 0.24;
          const ox = (hash % 14) + 4;
          g.fillRect(px + ox, py + 13, 18, 2.5);
          g.fillRect(px + ((ox + 15) % 24), py + 33, 14, 2);
          g.globalAlpha = 1;

          // Shoreline seafoam wherever water touches land
          g.fillStyle = 'rgba(218, 246, 255, 0.34)';
          if (!isWater(at(x, y - 1))) g.fillRect(px, py, TILE, 4);
          if (!isWater(at(x, y + 1))) g.fillRect(px, py + TILE - 4, TILE, 4);
          if (!isWater(at(x - 1, y))) g.fillRect(px, py, 4, TILE);
          if (!isWater(at(x + 1, y))) g.fillRect(px + TILE - 4, py, 4, TILE);
        } else if (ch === ',' || ch === 'T') {
          g.fillStyle = (x + y) % 2 === 0 ? pal.grass : pal.grassAlt;
          g.fillRect(px, py, TILE, TILE);
          // Painterly grass tufts & wildflowers
          g.fillStyle = 'rgba(255, 248, 210, 0.18)';
          g.fillRect(px + 9 + (hash % 6), py + 12, 2.5, 6);
          g.fillRect(px + 13 + (hash % 6), py + 14, 2.5, 4);
          g.fillRect(px + 29, py + 28 + (hash % 5), 2.5, 6);
          if (hash % 5 === 0 && ch === ',') {
            g.fillStyle = zone.id === 'sanctum' ? '#7ceeff' : '#ffe48f';
            g.fillRect(px + 18 + (hash % 12), py + 22, 3, 3);
          }
          if (ch === 'T') {
            drawTreeOrPillar(g, px + TILE * 0.5, py + TILE * 0.86, zone.id);
          }
        } else if (ch === '.' || ch === 'G') {
          g.fillStyle = (x + y) % 2 === 0 ? pal.stone : pal.stoneAlt;
          g.fillRect(px, py, TILE, TILE);
          // Classic JRPG offset flagstone masonry seams
          g.strokeStyle = 'rgba(14, 20, 38, 0.16)';
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
          g.beginPath();
          g.moveTo(px, py + TILE * 0.5);
          g.lineTo(px + TILE, py + TILE * 0.5);
          g.moveTo(px + (y % 2 === 0 ? 18 : 30), py);
          g.lineTo(px + (y % 2 === 0 ? 18 : 30), py + TILE * 0.5);
          g.moveTo(px + (y % 2 === 0 ? 34 : 14), py + TILE * 0.5);
          g.lineTo(px + (y % 2 === 0 ? 34 : 14), py + TILE);
          g.stroke();

          // Warm stone highlight bevel
          g.fillStyle = 'rgba(255, 248, 230, 0.08)';
          g.fillRect(px + 2, py + 2, TILE - 4, 3);

          if (ch === 'G') {
            // Ornate brass-and-cyan Astral Compass Plaza inlay
            const cx = px + TILE * 0.5;
            const cy = py + TILE * 0.5;
            g.fillStyle = 'rgba(20, 34, 68, 0.42)';
            g.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
            g.strokeStyle = '#e8c468';
            g.lineWidth = 1.6;
            g.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
            g.strokeStyle = pal.glow;
            g.lineWidth = 1.3;
            g.beginPath();
            g.arc(cx, cy, 13, 0, Math.PI * 2);
            g.stroke();
            g.fillStyle = pal.glow;
            g.globalAlpha = 0.25;
            g.beginPath();
            g.arc(cx, cy, 10, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;
            g.fillStyle = '#ffe59e';
            g.beginPath();
            g.moveTo(cx, cy - 8);
            g.lineTo(cx + 3, cy);
            g.lineTo(cx, cy + 8);
            g.lineTo(cx - 3, cy);
            g.closePath();
            g.fill();
          }
        } else if (ch === '=') {
          g.fillStyle = pal.bridge;
          g.fillRect(px, py, TILE, TILE);
          // Timber plank grains
          g.fillStyle = 'rgba(28, 16, 8, 0.34)';
          for (let i = 0; i < 4; i++) g.fillRect(px, py + i * 12, TILE, 2);
          g.fillStyle = 'rgba(255, 224, 168, 0.12)';
          for (let i = 0; i < 4; i++) g.fillRect(px, py + i * 12 + 2, TILE, 2);
          // Brass-capped wooden railing & mooring posts
          g.fillStyle = '#6b4728';
          g.fillRect(px, py, TILE, 5);
          g.fillRect(px, py + TILE - 5, TILE, 5);
          g.fillStyle = '#f0cf7b';
          g.fillRect(px + 2, py, 7, 6);
          g.fillRect(px + TILE - 9, py, 7, 6);
          g.fillRect(px + 2, py + TILE - 6, 7, 6);
          g.fillRect(px + TILE - 9, py + TILE - 6, 7, 6);
        } else if (ch === '#') {
          // Layered coastal stone parapet wall with coping & recessed masonry
          g.fillStyle = pal.wall;
          g.fillRect(px, py, TILE, TILE);
          g.fillStyle = pal.wallTop;
          g.fillRect(px, py, TILE, 16);
          g.fillStyle = 'rgba(255, 232, 180, 0.16)';
          g.fillRect(px, py, TILE, 3);
          g.fillStyle = 'rgba(7, 10, 22, 0.34)';
          g.fillRect(px, py + 15, TILE, 3);
          g.strokeStyle = 'rgba(8, 12, 24, 0.28)';
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 18.5, TILE * 0.5 - 1, TILE - 19);
          g.strokeRect(px + TILE * 0.5 + 0.5, py + 18.5, TILE * 0.5 - 1, TILE - 19);
          // Subtle warm lantern sconce on every 5th wall block facing walkable ground
          if ((x + y) % 5 === 0 && at(x, y + 1) === '.') {
            g.fillStyle = 'rgba(255, 212, 120, 0.22)';
            g.beginPath();
            g.arc(px + TILE * 0.5, py + TILE - 8, 16, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#ffd573';
            g.fillRect(px + TILE * 0.5 - 3, py + TILE - 13, 6, 8);
          }
        } else if (ch === 'B') {
          // Detailed JRPG Coastal Cottage / Clockwork Workshop facade
          // Ground shadow
          g.fillStyle = 'rgba(8, 12, 26, 0.32)';
          g.fillRect(px, py + TILE - 4, TILE, 4);
          // Timbered plaster wall
          g.fillStyle = '#e3d8c5';
          g.fillRect(px, py + 20, TILE, TILE - 22);
          g.fillStyle = '#5c4230';
          g.fillRect(px, py + 20, 4, TILE - 22);
          g.fillRect(px + TILE - 4, py + 20, 4, TILE - 22);
          // Pitched shingled terracotta/slate roof with eaves shadow
          g.fillStyle = pal.roof;
          g.fillRect(px, py, TILE, 24);
          g.fillStyle = 'rgba(255, 220, 170, 0.18)';
          g.fillRect(px, py + 2, TILE, 3);
          g.fillStyle = 'rgba(18, 10, 10, 0.25)';
          for (let r = 8; r < 22; r += 6) g.fillRect(px, py + r, TILE, 2);
          g.fillStyle = 'rgba(12, 14, 24, 0.38)';
          g.fillRect(px, py + 23, TILE, 3);
          // Warm glowing mullioned window or wooden door
          if (x % 2 === 0) {
            g.fillStyle = '#ffd97d';
            g.fillRect(px + 13, py + 29, 22, 12);
            g.strokeStyle = '#3d281b';
            g.lineWidth = 1.6;
            g.strokeRect(px + 13, py + 29, 22, 12);
            g.beginPath();
            g.moveTo(px + 24, py + 29);
            g.lineTo(px + 24, py + 41);
            g.moveTo(px + 13, py + 35);
            g.lineTo(px + 35, py + 35);
            g.stroke();
          } else {
            g.fillStyle = '#6d4428';
            g.fillRect(px + 16, py + 28, 16, 17);
            g.strokeStyle = '#2e1b0e';
            g.lineWidth = 1.6;
            g.strokeRect(px + 16, py + 28, 16, 17);
            g.fillStyle = '#f0cf7b';
            g.fillRect(px + 28, py + 36, 2.5, 2.5);
          }
        }
      }
    }

    // Bake static portal sign labels once
    const seenLabels = new Set();
    for (const portal of zone.portals) {
      if (seenLabels.has(portal.label)) continue;
      seenLabels.add(portal.label);
      const px = (portal.x + 0.5) * TILE;
      const py = (portal.y + 0.5) * TILE;
      g.font = '700 12px "Plus Jakarta Sans", sans-serif';
      g.textAlign = 'center';
      const tx = Math.max(76, Math.min(c.width - 76, px));
      const ty = Math.max(24, py - 20);
      g.fillStyle = 'rgba(7, 11, 24, 0.88)';
      const w = g.measureText(`→ ${portal.label}`).width + 18;
      g.fillRect(tx - w * 0.5, ty - 13, w, 20);
      g.strokeStyle = 'rgba(240, 207, 123, 0.65)';
      g.lineWidth = 1;
      g.strokeRect(tx - w * 0.5, ty - 13, w, 20);
      g.fillStyle = '#ffe59e';
      g.fillText(`→ ${portal.label}`, tx, ty + 1);
    }

    bakedZoneId = zone.id;
    bakedCanvas = c;
  }

  function initZone(gameState) {
    const zone = ZONES[gameState.zoneId];
    bakeZoneMap(zone);
    trail.length = 0;

    // Spread initial caterpillar party positions cleanly behind Ren on walkable tiles
    const face = gameState.facing || 'right';
    const backDx = face === 'right' ? -1 : face === 'left' ? 1 : 0;
    const backDy = face === 'down' ? -1 : face === 'up' ? 1 : 0;
    let curX = gameState.playerX;
    let curY = gameState.playerY;
    for (let i = 0; i < 42; i++) {
      trail.push({ x: curX, y: curY, facing: face });
      const nx = curX + backDx * 0.11;
      const ny = curY + backDy * 0.11;
      if (canStand(zone, nx, ny)) {
        curX = nx;
        curY = ny;
      }
    }
    runtimePatrols.clear();
    for (const p of zone.patrols) {
      if (gameState.defeatedPatrols.includes(p.id)) continue;
      if (p.requiresFlag && !gameState.flags?.[p.requiresFlag]) continue;
      runtimePatrols.set(p.id, {
        ...p,
        curX: p.x + 0.5,
        curY: p.y + 0.5,
        dirX: 1,
        dirY: 0,
        alertTimer: 0,
      });
    }
  }

  function tileAt(zone, tx, ty) {
    const x = Math.floor(tx);
    const y = Math.floor(ty);
    if (y < 0 || y >= zone.height || x < 0 || x >= zone.width) return '#';
    return zone.map[y][x] || '#';
  }

  function canStand(zone, x, y) {
    const r = 0.28;
    return (
      isWalkableTile(tileAt(zone, x - r, y - r)) &&
      isWalkableTile(tileAt(zone, x + r, y - r)) &&
      isWalkableTile(tileAt(zone, x - r, y + r)) &&
      isWalkableTile(tileAt(zone, x + r, y + r))
    );
  }

  function getNearestInteractable(gameState) {
    const zone = ZONES[gameState.zoneId];
    const px = gameState.playerX;
    const py = gameState.playerY;
    let best = null;
    let bestDist = 1.65;

    for (const npc of zone.npcs) {
      const d = Math.hypot(npc.x + 0.5 - px, npc.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = {
          kind: npc.shopId ? 'shop' : 'npc',
          data: npc,
          label: npc.shopId ? `Open ${npc.name}’s Shop` : `Talk to ${npc.name}`,
        };
      }
    }
    for (const cr of zone.crystals) {
      const d = Math.hypot(cr.x + 0.5 - px, cr.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'crystal', data: cr, label: `Rest & Save (${cr.label})` };
      }
    }
    for (const ch of zone.chests) {
      if (gameState.openedChests.includes(ch.id)) continue;
      const d = Math.hypot(ch.x + 0.5 - px, ch.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'chest', data: ch, label: 'Open Treasure Chest' };
      }
    }
    for (const p of runtimePatrols.values()) {
      const d = Math.hypot(p.curX - px, p.curY - py);
      if (p.isBoss && d < 2.2) {
        best = { kind: 'boss', data: p, label: `Challenge ${p.bossName || 'Boss'}` };
        bestDist = 0;
      } else if (!p.isBoss && d < 1.85 && d < bestDist) {
        bestDist = d;
        best = { kind: 'ambush', data: p, label: 'Preemptive Strike!' };
      }
    }
    return best;
  }

  function update(gameState, input, dt, callbacks) {
    zoneTime += dt;
    const zone = ZONES[gameState.zoneId];
    if (!zone) return;

    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;

    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;

      if (Math.abs(mx) >= Math.abs(my)) {
        gameState.facing = mx > 0 ? 'right' : 'left';
      } else {
        gameState.facing = my > 0 ? 'down' : 'up';
      }

      const speed = input.sprint ? 6.4 : 4.5;
      const nx = gameState.playerX + mx * speed * dt;
      const ny = gameState.playerY + my * speed * dt;

      if (canStand(zone, nx, gameState.playerY)) gameState.playerX = nx;
      if (canStand(zone, gameState.playerX, ny)) gameState.playerY = ny;

      const last = trail[0];
      if (!last || Math.hypot(gameState.playerX - last.x, gameState.playerY - last.y) > 0.14) {
        trail.unshift({ x: gameState.playerX, y: gameState.playerY, facing: gameState.facing });
        if (trail.length > 48) trail.pop();
      }
    }

    const tileX = Math.floor(gameState.playerX);
    const tileY = Math.floor(gameState.playerY);
    for (const portal of zone.portals) {
      if (portal.requiresFlag && !gameState.flags?.[portal.requiresFlag]) continue;
      if (portal.x === tileX && portal.y === tileY) {
        gameState.zoneId = portal.toZone;
        gameState.playerX = portal.toX + 0.5;
        gameState.playerY = portal.toY + 0.5;
        if (!gameState.discoveredZones.includes(portal.toZone)) {
          gameState.discoveredZones.push(portal.toZone);
        }
        initZone(gameState);
        callbacks.onZoneChange?.(ZONES[gameState.zoneId]);
        return;
      }
    }

    for (const p of runtimePatrols.values()) {
      if (p.isBoss) continue;
      const dx = gameState.playerX - p.curX;
      const dy = gameState.playerY - p.curY;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.78) {
        callbacks.onEncounter?.(p, false);
        return;
      }

      if (dist < 3.6) {
        p.alertTimer = 0.5;
        const chaseX = p.curX + (dx / dist) * (p.speed * 1.15) * dt;
        const chaseY = p.curY + (dy / dist) * (p.speed * 1.15) * dt;
        if (canStand(zone, chaseX, p.curY)) p.curX = chaseX;
        if (canStand(zone, p.curX, chaseY)) p.curY = chaseY;
      } else {
        p.alertTimer = Math.max(0, p.alertTimer - dt);
        const nx = p.curX + p.dirX * p.speed * dt;
        if (nx > p.maxX + 0.5 || nx < p.minX + 0.5 || !canStand(zone, nx, p.curY)) {
          p.dirX *= -1;
        } else {
          p.curX = nx;
        }
      }
    }

    const near = getNearestInteractable(gameState);
    callbacks.onPrompt?.(near);

    if (input.interactPressed && near) {
      if (near.kind === 'shop') {
        callbacks.onShop?.(near.data);
      } else if (near.kind === 'npc') {
        callbacks.onDialogue?.(near.data);
      } else if (near.kind === 'crystal') {
        callbacks.onCrystal?.(near.data);
      } else if (near.kind === 'chest') {
        callbacks.onChest?.(near.data);
      } else if (near.kind === 'boss') {
        callbacks.onBossTrigger?.(near.data);
      } else if (near.kind === 'ambush') {
        callbacks.onEncounter?.(near.data, true);
      }
    }
  }

  function render(ctx, width, height, gameState, moving) {
    const zone = ZONES[gameState.zoneId];
    if (!zone) return;
    if (bakedZoneId !== zone.id || !bakedCanvas) bakeZoneMap(zone);
    const pal = zone.palette;

    ctx.fillStyle = pal.water;
    ctx.fillRect(0, 0, width, height);

    const mapW = zone.width * TILE;
    const mapH = zone.height * TILE;
    let camX = gameState.playerX * TILE - width * 0.5;
    let camY = gameState.playerY * TILE - height * 0.5;
    if (mapW > width) camX = Math.max(0, Math.min(mapW - width, camX));
    else camX = (mapW - width) * 0.5;
    if (mapH > height) camY = Math.max(0, Math.min(mapH - height, camY));
    else camY = (mapH - height) * 0.5;

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 1. Single blit of baked static tilemap!
    ctx.drawImage(bakedCanvas, 0, 0);

    // 2. Animated portal beacons
    const glow = 0.45 + Math.sin(zoneTime * 4.5) * 0.25;
    ctx.fillStyle = `rgba(100, 240, 255, ${glow})`;
    for (const portal of zone.portals) {
      ctx.beginPath();
      ctx.arc((portal.x + 0.5) * TILE, (portal.y + 0.5) * TILE, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Y-sorted dynamic entities
    const drawList = [];

    for (const cr of zone.crystals) {
      drawList.push({
        y: (cr.y + 0.7) * TILE,
        draw: () => drawSaveCrystal(ctx, (cr.x + 0.5) * TILE, (cr.y + 0.75) * TILE, zoneTime),
      });
    }

    for (const ch of zone.chests) {
      const opened = gameState.openedChests.includes(ch.id);
      drawList.push({
        y: (ch.y + 0.7) * TILE,
        draw: () => drawChest(ctx, (ch.x + 0.5) * TILE, (ch.y + 0.75) * TILE, opened, zoneTime),
      });
    }

    for (const npc of zone.npcs) {
      drawList.push({
        y: (npc.y + 0.75) * TILE,
        draw: () => {
          spriteBank.drawNpc(ctx, npc, (npc.x + 0.5) * TILE, (npc.y + 0.78) * TILE, zoneTime);
          const tagLabel = npc.shopId ? `${npc.name} · SHOP` : npc.name;
          const tagColor = npc.shopId ? '#5ce896' : '#ffe59e';
          drawNameTag(ctx, (npc.x + 0.5) * TILE, (npc.y + 0.78) * TILE - 84, tagLabel, tagColor);
          if (npc.questId && gameState.quests?.[npc.questId] !== 'completed' && gameState.quests?.[npc.questId] !== 'locked') {
            const qBob = Math.sin(zoneTime * 4.5) * 3;
            ctx.font = '800 18px "Cinzel", serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffe066';
            ctx.fillText('!', (npc.x + 0.5) * TILE, (npc.y + 0.78) * TILE - 102 + qBob);
          }
        },
      });
    }

    for (const p of runtimePatrols.values()) {
      drawList.push({
        y: p.curY * TILE,
        draw: () => {
          if (p.isSuperboss) {
            const pulse = 0.35 + Math.sin(zoneTime * 4) * 0.2;
            ctx.strokeStyle = `rgba(255, 92, 114, ${pulse})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(p.curX * TILE, p.curY * TILE + 8, 46, 14, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          spriteBank.drawEnemy(ctx, p.kind, p.curX * TILE, p.curY * TILE + 12, {
            time: zoneTime,
            scale: p.isBoss ? 0.78 : 0.62,
          });
          if (p.alertTimer > 0) {
            ctx.font = '800 20px "Cinzel", serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ff5252';
            ctx.fillText('!', p.curX * TILE, p.curY * TILE - 48);
          }
          if (p.isBoss) {
            drawNameTag(
              ctx,
              p.curX * TILE,
              p.curY * TILE - 150,
              p.bossName || 'BOSS',
              p.isSuperboss ? '#ff6961' : '#ff9ebb',
            );
          }
        },
      });
    }

    const lyraPos = trail[Math.min(trail.length - 1, 8)] || { x: gameState.playerX - 0.8, y: gameState.playerY, facing: gameState.facing };
    const vancePos = trail[Math.min(trail.length - 1, 16)] || { x: gameState.playerX - 1.5, y: gameState.playerY, facing: gameState.facing };

    drawList.push({
      y: vancePos.y * TILE,
      draw: () =>
        spriteBank.drawCompanion(ctx, 'vance', vancePos.x * TILE, vancePos.y * TILE + 14, {
          facing: vancePos.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });
    drawList.push({
      y: lyraPos.y * TILE,
      draw: () =>
        spriteBank.drawCompanion(ctx, 'lyra', lyraPos.x * TILE, lyraPos.y * TILE + 14, {
          facing: lyraPos.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });
    drawList.push({
      y: gameState.playerY * TILE,
      draw: () =>
        spriteBank.drawRen(ctx, gameState.playerX * TILE, gameState.playerY * TILE + 14, {
          facing: gameState.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    ctx.restore();

    // 4. World of Shattered Hours atmospheric crimson tint (FF6 World of Ruin!)
    if (gameState.flags?.worldRuined) {
      ctx.fillStyle = 'rgba(130, 26, 48, 0.14)';
      ctx.fillRect(0, 0, width, height);
    }

    // 5. Drifting starlight / blossom / ruin ash motes
    ctx.fillStyle = gameState.flags?.worldRuined
      ? 'rgba(255, 118, 128, 0.52)'
      : zone.id === 'blossom'
        ? 'rgba(255, 182, 206, 0.6)'
        : zone.id === 'glacier' || zone.id === 'sanctum'
          ? 'rgba(100, 240, 255, 0.48)'
          : 'rgba(255, 232, 168, 0.42)';
    for (const m of motes) {
      const mx = (m.x + zoneTime * m.speed) % (width + 40) - 20;
      const my = (m.y + Math.sin(zoneTime * 1.4 + m.phase) * 20 + height) % height;
      ctx.fillRect(mx, my, m.r * 2, m.r * 2);
    }
  }

  function removePatrol(patrolId) {
    runtimePatrols.delete(patrolId);
  }

  return {
    initZone,
    update,
    render,
    removePatrol,
    getNearestInteractable,
  };
}

function drawTreeOrPillar(ctx, x, y, zoneId) {
  ctx.save();
  if (zoneId === 'sanctum') {
    ctx.fillStyle = '#3d4a7a';
    ctx.fillRect(x - 10, y - 42, 20, 42);
    ctx.fillStyle = '#f0cf7b';
    ctx.fillRect(x - 12, y - 44, 24, 6);
  } else {
    ctx.fillStyle = '#5e3f28';
    ctx.fillRect(x - 5, y - 18, 10, 18);
    ctx.fillStyle = '#2b6b45';
    ctx.beginPath();
    ctx.arc(x, y - 30, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8c5c';
    ctx.beginPath();
    ctx.arc(x - 4, y - 36, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSaveCrystal(ctx, x, y, time) {
  const hover = Math.sin(time * 3.2) * 4;
  ctx.save();
  ctx.fillStyle = 'rgba(100, 240, 255, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x, y, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, y - 26 + hover);
  ctx.fillStyle = '#64f0ff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(11, 0);
  ctx.lineTo(0, 18);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawChest(ctx, x, y, opened, time) {
  ctx.save();
  ctx.translate(x, y - 12);
  ctx.fillStyle = opened ? '#594230' : '#8f552b';
  ctx.strokeStyle = '#21140a';
  ctx.lineWidth = 2;
  ctx.fillRect(-14, -10, 28, 18);
  ctx.strokeRect(-14, -10, 28, 18);
  ctx.fillStyle = '#f0cf7b';
  ctx.fillRect(-14, -4, 28, 4);
  ctx.fillRect(-3, -6, 6, 8);
  if (!opened) {
    const sparkle = 0.5 + Math.sin(time * 6) * 0.4;
    ctx.fillStyle = `rgba(255, 232, 148, ${sparkle})`;
    ctx.beginPath();
    ctx.arc(10, -14, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawNameTag(ctx, x, y, text, color) {
  ctx.save();
  ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(7, 11, 24, 0.85)';
  const w = text.length * 7 + 16;
  ctx.fillRect(x - w * 0.5, y - 12, w, 17);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}
