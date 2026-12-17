// Side-View Classic JRPG Battle Stage Renderer (FF4/FF6 Formation x Chrono Trigger Techs x Persona Kinetic VFX)
// Features:
// - High-fidelity illustrated 16:9 battle arena backdrops (Harbor Viaduct & Astral Sanctum)
// - Enemies on the left (clickable for target selection!), Party on the right (Ren using real HD side.png!)
// - Zero-GC pooled particle ring buffer, slash arcs, spell rings, hitstop, trauma camera shake
// - Floating damage numbers (WEAK!, CRIT!, RESIST, +HP), enemy HP bars & revealed elemental badges
// - Dramatic Persona ALL-OUT ATTACK! whirlwind rush animation

import { ELEMENTS } from './data.js';

export function createBattleStage(spriteBank) {
  let time = 0;
  let trauma = 0;
  let hitstop = 0;
  let allOutFxTimer = 0;

  // Actor animation offsets & flash timers keyed by id/uid
  const anims = new Map();
  const popups = [];
  const slashes = [];

  // Fixed-capacity Zero-GC particle ring buffer
  const MAX_PARTICLES = 96;
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.6,
    size: 4,
    color: '#ffe082',
  }));
  let particleCursor = 0;

  function spawnParticle(x, y, vx, vy, size, color, life = 0.55) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.life = life;
    p.maxLife = life;
  }

  function burst(x, y, color, count = 18, speed = 220) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const sp = speed * (0.4 + Math.random() * 0.85);
      spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 45, 3 + Math.random() * 4.5, color, 0.35 + Math.random() * 0.35);
    }
  }

  let cachedScrimH = 0;
  let cachedTopScrim = null;
  let cachedBotScrim = null;

  function getActorPos(battle, id, width, height) {
    // Keep entire battle formation strictly inside the unobstructed HUD-safe arena
    const isNarrow = width <= 960;
    const safeTop = isNarrow ? 124 : 92;
    const safeBottom = isNarrow ? Math.max(250, height - 242) : Math.max(260, height - 168);
    const safeSpan = Math.max(120, safeBottom - safeTop);
    const floorY = safeTop + safeSpan * 0.62;
    const stepY = Math.min(48, safeSpan * 0.19);

    const allyIdx = battle.allies.findIndex((a) => a.id === id);
    if (allyIdx >= 0) {
      const baseX = width * (isNarrow ? 0.68 : 0.67) + allyIdx * Math.min(54, width * 0.042);
      const baseY = Math.min(safeBottom - 8, floorY - stepY * 1.15 + allyIdx * stepY);
      return { x: baseX, y: baseY, side: 'ally' };
    }
    const enemyIdx = battle.enemies.findIndex((e) => e.uid === id);
    if (enemyIdx >= 0) {
      const e = battle.enemies[enemyIdx];
      if (e.isBoss) {
        return { x: width * 0.28, y: Math.min(safeBottom - 26, floorY + 18), side: 'enemy' };
      }
      const total = battle.enemies.length;
      const enemyStepY = Math.min(72, safeSpan * 0.27);
      const spreadY = total === 1 ? 0 : (enemyIdx - (total - 1) * 0.5) * enemyStepY;
      const spreadX = enemyIdx % 2 === 0 ? 0 : Math.min(134, width * 0.105);
      return {
        x: width * (isNarrow ? 0.18 : 0.21) + spreadX,
        y: Math.min(safeBottom - 34, Math.max(safeTop + 108, floorY + spreadY - 8)),
        side: 'enemy',
      };
    }
    return { x: width * 0.5, y: floorY, side: 'center' };
  }

  function triggerLunge(actorId, dir = -1, action = 'attack') {
    anims.set(actorId, {
      lunge: 1,
      lungeDir: dir,
      action,
      flash: 0,
      koProgress: 0,
    });
  }

  function triggerEvents(battle, events, width, height, element = 'phys') {
    const elColor = ELEMENTS[element]?.color || '#ffe082';
    for (const ev of events) {
      if (ev.kind === 'damage') {
        const pos = getActorPos(battle, ev.targetId, width, height);
        const cur = anims.get(ev.targetId) || { lunge: 0, lungeDir: 1, action: 'idle', flash: 0, koProgress: 0 };
        cur.flash = 0.22;
        anims.set(ev.targetId, cur);

        const heavy = ev.affinity === 'weak' || ev.isCrit || ev.amount >= 95;
        if (heavy) {
          hitstop = Math.max(hitstop, 0.055);
          trauma = Math.min(1, trauma + 0.55);
        } else {
          trauma = Math.min(1, trauma + 0.24);
        }

        burst(pos.x, pos.y - 46, ev.affinity === 'weak' ? '#ff5252' : elColor, heavy ? 24 : 12, heavy ? 260 : 170);
        slashes.push({
          x: pos.x,
          y: pos.y - 44,
          color: ev.affinity === 'weak' ? '#ffe066' : elColor,
          life: 0.34,
          maxLife: 0.34,
          angle: -0.65 + (Math.random() - 0.5) * 0.4,
        });

        let tag = '';
        let color = '#ffffff';
        if (ev.affinity === 'weak') {
          tag = 'WEAK!';
          color = '#ffe066';
        } else if (ev.affinity === 'resist') {
          tag = 'RESIST';
          color = '#94a3b8';
        } else if (ev.affinity === 'null') {
          tag = 'BLOCK';
          color = '#94a3b8';
        } else if (ev.isCrit) {
          tag = 'CRIT!';
          color = '#ff8a65';
        }

        popups.push({
          x: pos.x + (Math.random() - 0.5) * 20,
          y: pos.y - 78,
          vy: -68,
          text: String(ev.amount),
          tag,
          color,
          life: 1.15,
          maxLife: 1.15,
        });
      } else if (ev.kind === 'heal') {
        const pos = getActorPos(battle, ev.targetId, width, height);
        burst(pos.x, pos.y - 44, '#5ce896', 16, 135);
        popups.push({
          x: pos.x,
          y: pos.y - 74,
          vy: -52,
          text: ev.text || `+${ev.amount}`,
          tag: 'HEAL',
          color: '#5ce896',
          life: 1.1,
          maxLife: 1.1,
        });
      } else if (ev.kind === 'status') {
        const pos = getActorPos(battle, ev.targetId, width, height);
        popups.push({
          x: pos.x,
          y: pos.y - 92,
          vy: -42,
          text: ev.text,
          tag: '',
          color: ev.color || '#ffe082',
          life: 1.25,
          maxLife: 1.25,
        });
      }
    }
  }

  function triggerAllOutFx(width, height) {
    allOutFxTimer = 0.85;
    trauma = 0.95;
    hitstop = 0.06;
    for (let i = 0; i < 6; i++) {
      slashes.push({
        x: width * (0.2 + Math.random() * 0.3),
        y: height * (0.48 + Math.random() * 0.22),
        color: i % 2 === 0 ? '#e04f47' : '#ffe066',
        life: 0.55,
        maxLife: 0.55,
        angle: -1.2 + i * 0.45,
      });
    }
    burst(width * 0.3, height * 0.6, '#e04f47', 28, 320);
    burst(width * 0.3, height * 0.6, '#ffe066', 24, 280);
  }

  function update(dt) {
    time += dt;
    trauma = Math.max(0, trauma - dt * 1.9);
    if (allOutFxTimer > 0) allOutFxTimer = Math.max(0, allOutFxTimer - dt);

    const simDt = hitstop > 0 ? 0 : dt;
    if (hitstop > 0) hitstop = Math.max(0, hitstop - dt);

    for (const [key, a] of anims.entries()) {
      a.lunge = Math.max(0, a.lunge - dt * 3.4);
      a.flash = Math.max(0, a.flash - dt);
      if (a.lunge <= 0.01 && a.action !== 'idle') a.action = 'idle';
      if (a.lunge <= 0 && a.flash <= 0 && a.koProgress <= 0) anims.delete(key);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.life -= dt;
      p.y += p.vy * dt;
      p.vy *= 0.92;
      if (p.life <= 0) popups.splice(i, 1);
    }

    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt;
      if (slashes[i].life <= 0) slashes.splice(i, 1);
    }

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.vy += 320 * simDt;
    }
  }

  function render(ctx, width, height, battle, selectedTargetId, atmosphere = null) {
    const shake = trauma * trauma * 14;
    const sx = (Math.random() - 0.5) * 2 * shake;
    const sy = (Math.random() - 0.5) * 2 * shake;

    ctx.save();
    ctx.translate(sx, sy);

    // 1. Scenic 16:9 Battle Backdrop
    const bgImg = spriteBank.bank.battleBgs[battle.bg];
    if (bgImg) {
      const imgAspect = bgImg.width / bgImg.height;
      const viewAspect = width / height;
      let dw = width;
      let dh = height;
      let dx = 0;
      let dy = 0;
      if (viewAspect > imgAspect) {
        dh = width / imgAspect;
        dy = (height - dh) * 0.5;
      } else {
        dw = height * imgAspect;
        dx = (width - dw) * 0.5;
      }
      ctx.drawImage(bgImg, dx, dy, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, '#0e1836');
      g.addColorStop(0.55, '#1d325e');
      g.addColorStop(1, '#242238');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }

    // Dynamic Time-of-Day & FF6 World of Ruin atmospheric grading on battle stage
    if (atmosphere) {
      if (atmosphere.ambientOverlay) {
        ctx.fillStyle = atmosphere.ambientOverlay;
        ctx.fillRect(0, 0, width, height);
      }
      if (atmosphere.isRuined) {
        ctx.fillStyle = 'rgba(130, 22, 46, 0.16)';
        ctx.fillRect(0, 0, width, height);
      }
      // Subtle ambient weather motes in battle sky (embers in Ruin, petals in Blossom, snow in Glacier)
      ctx.save();
      const pColor = atmosphere.isRuined
        ? 'rgba(255, 128, 92, 0.62)'
        : battle.bg === 'blossom'
          ? 'rgba(255, 188, 212, 0.68)'
          : battle.bg === 'glacier'
            ? 'rgba(220, 248, 255, 0.65)'
            : 'rgba(255, 232, 168, 0.36)';
      ctx.fillStyle = pColor;
      for (let i = 0; i < 20; i++) {
        const px = ((i * 157 + time * (22 + (i % 5) * 9)) % (width + 40)) - 20;
        const py = ((i * 93 + Math.sin(time * 1.6 + i) * 26 + height) % (height * 0.72));
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 3) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Persona 5 Royal Graphic Corner Framing & Diagonal Crimson/Gold Stage Accents
    if (cachedScrimH !== height || !cachedTopScrim || !cachedBotScrim) {
      cachedScrimH = height;
      cachedTopScrim = ctx.createLinearGradient(0, 0, 0, height * 0.22);
      cachedTopScrim.addColorStop(0, 'rgba(11, 11, 15, 0.72)');
      cachedTopScrim.addColorStop(1, 'rgba(11, 11, 15, 0)');
      cachedBotScrim = ctx.createLinearGradient(0, height * 0.68, 0, height);
      cachedBotScrim.addColorStop(0, 'rgba(11, 11, 15, 0)');
      cachedBotScrim.addColorStop(1, 'rgba(11, 11, 15, 0.88)');
    }
    ctx.fillStyle = cachedTopScrim;
    ctx.fillRect(0, 0, width, height * 0.22);
    ctx.fillStyle = cachedBotScrim;
    ctx.fillRect(0, height * 0.68, width, height * 0.32);

    // Bold Persona 5 diagonal corner wedges & halftone-inspired graphic slash
    ctx.save();
    ctx.fillStyle = 'rgba(11, 11, 15, 0.84)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(156, 0);
    ctx.lineTo(0, 74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e2182c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(156, 0);
    ctx.lineTo(0, 74);
    ctx.stroke();

    // Dynamic diagonal Phantom Crimson / P4 Gold graphic beam behind the active battle side
    ctx.fillStyle = atmosphere?.isRuined ? 'rgba(226, 24, 44, 0.14)' : 'rgba(245, 200, 26, 0.10)';
    ctx.beginPath();
    ctx.moveTo(width * 0.56, 0);
    ctx.lineTo(width * 0.76, 0);
    ctx.lineTo(width * 0.96, height);
    ctx.lineTo(width * 0.72, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Render Enemies (Left side)
    const scaleFactor = Math.max(0.68, Math.min(1.12, Math.min(width / 1280, height / 760)));
    for (const enemy of battle.enemies) {
      if (!enemy.alive) continue;
      const pos = getActorPos(battle, enemy.uid, width, height);
      const a = anims.get(enemy.uid);
      const offsetX = a ? Math.sin(a.lunge * Math.PI) * 52 * a.lungeDir : 0;
      const ex = pos.x + offsetX;
      const ey = pos.y;

      // Persona 5 Spinning Crimson & White Crosshair Target Reticle
      if (selectedTargetId === enemy.uid) {
        const pulse = 0.82 + Math.sin(time * 9) * 0.18;
        const rad = (enemy.isBoss ? 68 : 34) * scaleFactor;
        ctx.save();
        ctx.translate(ex, ey - 2);
        ctx.scale(1, 0.34);
        ctx.rotate(time * 1.9);
        ctx.strokeStyle = '#0b0b0f';
        ctx.lineWidth = 7;
        ctx.strokeRect(-rad * 0.75, -rad * 0.75, rad * 1.5, rad * 1.5);
        ctx.strokeStyle = `rgba(226, 24, 44, ${pulse})`;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(-rad * 0.75, -rad * 0.75, rad * 1.5, rad * 1.5);
        ctx.restore();

        // Persona 5 tilted "TARGET" graphic stamp above enemy
        const triY = ey - (enemy.isBoss ? 222 : 116) * scaleFactor + Math.sin(time * 7.5) * 4;
        ctx.save();
        ctx.translate(ex, triY);
        ctx.rotate(-0.07);
        ctx.fillStyle = '#0b0b0f';
        ctx.fillRect(-30, -14, 60, 17);
        ctx.fillStyle = '#e2182c';
        ctx.fillRect(-32, -16, 60, 17);
        ctx.font = '700 12px "Bebas Neue", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f8f5ec';
        ctx.fillText('TARGET', -2, -7);
        // Down pointer chevron
        ctx.fillStyle = '#f5c81a';
        ctx.strokeStyle = '#0b0b0f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(-8, 2);
        ctx.lineTo(8, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      spriteBank.drawEnemy(ctx, enemy.kind, ex, ey, {
        time,
        scale: (enemy.isBoss ? 1.15 : 1.05) * scaleFactor,
        down: enemy.down,
        charging: enemy.charging,
        flash: a && a.flash > 0,
        palette: enemy.palette,
        phase: enemy.phase,
      });

      drawEnemyHudPlate(ctx, enemy, battle, ex, ey + 18 * scaleFactor);
    }

    // 3. Render Party Members (Right side, facing left!)
    for (const ally of battle.allies) {
      const pos = getActorPos(battle, ally.id, width, height);
      const a = anims.get(ally.id);
      const isTurn = battle.activeActorId === ally.id;
      const stepForward = isTurn ? -34 : 0;
      const lungeX = a ? Math.sin(a.lunge * Math.PI) * -96 : 0;
      const ax = pos.x + stepForward + lungeX;
      const ay = pos.y;

      // Persona 5 Rotating Active-Turn Starburst Pedestal
      if (isTurn && ally.alive) {
        ctx.save();
        ctx.translate(ax, ay - 2);
        ctx.scale(1, 0.35);
        ctx.rotate(-time * 2.1);
        const sr = 38 * scaleFactor;
        ctx.fillStyle = 'rgba(226, 24, 44, 0.32)';
        ctx.strokeStyle = '#f5c81a';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? sr : sr * 0.56;
          if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Guarding Runic Shield barrier
      if (ally.guarding && ally.alive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(92, 225, 255, 0.78)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ax - 24 * scaleFactor, ay - 46 * scaleFactor, 38 * scaleFactor, Math.PI * 0.65, Math.PI * 1.35);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (!ally.alive) {
        ctx.globalAlpha = 0.45;
      }

      const act = battle.outcome === 'victory' ? 'victory' : a ? a.action : 'idle';
      if (ally.id === 'ren') {
        spriteBank.drawRen(ctx, ax, ay, {
          facing: 'left',
          moving: Boolean(a && a.lunge > 0.1),
          action: act,
          time,
          scale: 1.18 * scaleFactor,
          flipX: true,
          flash: a && a.flash > 0,
        });
      } else {
        spriteBank.drawCompanion(ctx, ally.id, ax, ay, {
          facing: 'left',
          moving: Boolean(a && a.lunge > 0.1),
          action: act,
          time,
          scale: 1.18 * scaleFactor,
          lowHp: ally.hp < ally.stats.maxHp * 0.3,
          flash: a && a.flash > 0,
        });
      }
      ctx.restore();
    }

    // 4. All-Out Attack Persona Chaotic Dust & Slash Rush
    if (allOutFxTimer > 0) {
      const prog = allOutFxTimer / 0.85;
      ctx.save();
      ctx.fillStyle = `rgba(224, 79, 71, ${prog * 0.28})`;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = `rgba(255, 224, 102, ${prog * 0.9})`;
      ctx.lineWidth = 6;
      for (let i = 0; i < 8; i++) {
        const y0 = height * (0.2 + i * 0.08);
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(width, y0 - 110 + (i % 2) * 220);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Slash Arcs
    for (const s of slashes) {
      const u = s.life / s.maxLife;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = u;
      ctx.lineWidth = 7 * u + 2;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + (1 - u) * 22, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Pooled Particles
    for (const p of particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Persona 5 Comic Pop-Art Damage / WEAK! / HEAL Popups
    for (const pop of popups) {
      const alpha = Math.min(1, pop.life / 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.rotate(-0.09);
      ctx.textAlign = 'center';
      if (pop.tag) {
        ctx.font = '700 17px "Bebas Neue", Impact, sans-serif';
        const tw = ctx.measureText(pop.tag).width + 14;
        ctx.fillStyle = '#0b0b0f';
        ctx.fillRect(-tw * 0.5 + 2, -41, tw, 18);
        ctx.fillStyle = pop.tag === 'WEAK!' ? '#e2182c' : '#f5c81a';
        ctx.fillRect(-tw * 0.5, -43, tw, 18);
        ctx.fillStyle = pop.tag === 'WEAK!' ? '#f8f5ec' : '#0b0b0f';
        ctx.fillText(pop.tag, 0, -29);
      }
      ctx.font = '700 38px "Bebas Neue", Impact, sans-serif';
      ctx.fillStyle = '#0b0b0f';
      ctx.fillText(pop.text, 4, 4);
      ctx.strokeStyle = '#0b0b0f';
      ctx.lineWidth = 5;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  function hitTestEnemy(battle, clientX, clientY, rect) {
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (const e of battle.enemies) {
      if (!e.alive) continue;
      const pos = getActorPos(battle, e.uid, rect.width, rect.height);
      const rx = e.isBoss ? 95 : 54;
      const ry = e.isBoss ? 120 : 68;
      if (Math.abs(x - pos.x) <= rx && y >= pos.y - ry * 1.6 && y <= pos.y + 28) {
        return e.uid;
      }
    }
    return null;
  }

  return {
    update,
    render,
    triggerLunge,
    triggerEvents,
    triggerAllOutFx,
    hitTestEnemy,
  };
}

function drawEnemyHudPlate(ctx, enemy, battle, x, y) {
  const barW = enemy.isBoss ? 168 : 112;
  const frac = Math.max(0, enemy.hp / enemy.maxHp);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.025);

  // Angled Persona Name Ribbon
  ctx.font = '700 12px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = enemy.down
    ? `${enemy.name} · DOWN!`
    : enemy.charging
      ? `${enemy.name} · CHARGING!`
      : enemy.name;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0b0b0f';
  ctx.lineWidth = 4;
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = enemy.down ? '#f5c81a' : enemy.charging ? '#ff4757' : '#f8f5ec';
  ctx.fillText(label, 0, 0);

  // Skewed Persona 5 Parallelogram HP Bar
  ctx.save();
  ctx.transform(1, 0, -0.22, 1, 0, 0);
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(-barW * 0.5 - 2, 5, barW + 4, 10);
  ctx.strokeStyle = '#f8f5ec';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-barW * 0.5 - 1, 6, barW + 2, 8);
  ctx.fillStyle = enemy.isBoss ? '#e2182c' : '#ff2e44';
  ctx.fillRect(-barW * 0.5, 7, Math.max(0, barW * frac), 6);
  ctx.restore();

  // Tilted Golden Weakness Badge
  const known = battle.knownWeaknesses[enemy.templateId] || [];
  const knownWeaks = enemy.weak.filter((w) => known.includes(w));
  const weakText = knownWeaks.length
    ? `WEAK · ${knownWeaks.map((w) => ELEMENTS[w]?.short || w.toUpperCase()).join(' / ')}`
    : 'WEAK · ?';
  ctx.font = '700 10.5px "Space Grotesk", system-ui, sans-serif';
  ctx.strokeStyle = '#0b0b0f';
  ctx.lineWidth = 3.2;
  ctx.strokeText(weakText, 0, 26);
  ctx.fillStyle = knownWeaks.length ? '#f5c81a' : '#c7c3b8';
  ctx.fillText(weakText, 0, 26);
  ctx.restore();
}
