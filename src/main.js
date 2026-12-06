import { LEVELS } from './levels/index.js';
import { createInput } from './input.js';
import { loadSpriteSheet, createSpriteAnimator, updateSpriteAnimator, drawSprite } from './sprite.js';
import { createPlayer, resetPlayerTo, stepPlayer } from './player.js';
import { parseLevel, updateEntities, spawnParticles } from './entities.js';
import { VIEW_WIDTH, VIEW_HEIGHT, createCamera, updateCamera, triggerShake } from './world.js';
import {
  RENDER_SCALE,
  renderPainterlyWorld,
  renderPainterlyPlayer,
  renderHud,
  renderWorldMap,
} from './renderer.js';
import { loadSave, writeSave, recordLevelClear } from './save.js';
import { createAudio } from './audio.js';

const FIXED_DT = 1 / 60;

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_WIDTH * RENDER_SCALE;
  canvas.height = VIEW_HEIGHT * RENDER_SCALE;
  ctx.imageSmoothingEnabled = true;

  const hudLevel = document.getElementById('hud-level');
  const hudCoins = document.getElementById('hud-coins');
  const hudTime = document.getElementById('hud-time');
  const menuOverlay = document.getElementById('menu-overlay');
  const levelGrid = document.getElementById('level-grid');
  const clearOverlay = document.getElementById('clear-overlay');
  const clearStats = document.getElementById('clear-stats');
  const pauseOverlay = document.getElementById('pause-overlay');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');

  let save = loadSave();
  const audio = createAudio(save.muted);
  const input = createInput();

  // Bind touch controls
  input.bindTouchButton(document.getElementById('touch-left'), 'left');
  input.bindTouchButton(document.getElementById('touch-right'), 'right');
  input.bindTouchButton(document.getElementById('touch-jump'), 'jump');
  input.bindTouchButton(document.getElementById('touch-dash'), 'dash');

  const sheet = await loadSpriteSheet('assets/sprites/native/side.json');
  const anim = createSpriteAnimator(sheet);

  let scene = 'menu'; // menu | play | pause | clear
  let mapOpen = false;
  let currentLevelIdx = 0;
  let world = null;
  let player = null;
  let camera = null;
  let levelTimeMs = 0;
  let hitstopTimer = 0;
  let respawnTimer = 0;
  let elapsed = 0;

  function resizeCanvas() {
    const stage = document.getElementById('stage');
    const maxW = stage.clientWidth;
    const maxH = stage.clientHeight;
    const scale = Math.min(maxW / VIEW_WIDTH, maxH / VIEW_HEIGHT);
    canvas.style.width = `${Math.floor(VIEW_WIDTH * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW_HEIGHT * scale)}px`;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function updateMuteLabel() {
    btnMute.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON';
  }
  updateMuteLabel();

  btnMute.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    save.muted = audio.muted;
    save = writeSave(save);
    updateMuteLabel();
  });

  btnPause.addEventListener('click', () => {
    if (scene === 'play') setScene('pause');
    else if (scene === 'pause') setScene('play');
  });

  document.getElementById('btn-resume').addEventListener('click', () => setScene('play'));
  document.getElementById('btn-restart').addEventListener('click', () => startLevel(currentLevelIdx));
  document.getElementById('btn-menu').addEventListener('click', () => setScene('menu'));
  document.getElementById('btn-next').addEventListener('click', () => {
    const next = currentLevelIdx + 1;
    if (next < LEVELS.length) startLevel(next);
    else setScene('menu');
  });
  document.getElementById('btn-clear-menu').addEventListener('click', () => setScene('menu'));

  function renderLevelButtons() {
    levelGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const unlocked = idx <= save.unlockedLevel;
      const btn = document.createElement('button');
      btn.className = 'lvl-btn' + (unlocked ? '' : ' locked');
      btn.disabled = !unlocked;
      const bestC = save.bestCoins[String(idx)];
      const bestT = save.bestTimesMs[String(idx)];
      const sub = bestT ? `${(bestT / 1000).toFixed(1)}s · ${bestC ?? 0}c` : unlocked ? 'PLAY' : 'LOCKED';
      btn.innerHTML = `<span class="lvl-num">${lvl.id}</span><span class="lvl-name">${lvl.name.replace(/^\d+\.\s*/, '')}</span><span class="lvl-meta">${sub}</span>`;
      btn.addEventListener('click', () => startLevel(idx));
      levelGrid.appendChild(btn);
    });
  }

  function setScene(next) {
    scene = next;
    menuOverlay.hidden = next !== 'menu';
    clearOverlay.hidden = next !== 'clear';
    pauseOverlay.hidden = next !== 'pause';
    if (next === 'menu') renderLevelButtons();
  }

  function startLevel(idx) {
    currentLevelIdx = idx;
    world = parseLevel(LEVELS[idx]);
    player = createPlayer(world.spawn.x, world.spawn.y);
    camera = createCamera(world);
    levelTimeMs = 0;
    hitstopTimer = 0;
    respawnTimer = 0;
    hudLevel.textContent = world.name;
    setScene('play');
  }

  function handlePlayerDeath() {
    audio.die();
    hitstopTimer = 0.09;
    respawnTimer = 0.45;
    triggerShake(camera, 5, 0.22);
    spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h * 0.5, 14, '#f87171', 90, -60);
  }

  function step(dt) {
    elapsed += dt;
    const inp = input.poll();

    if (scene === 'play') {
      if (inp.pausePressed) {
        if (mapOpen) {
          mapOpen = false;
        } else {
          setScene('pause');
        }
        return;
      }
      if (inp.mapPressed) {
        mapOpen = !mapOpen;
        return;
      }
      if (mapOpen) {
        return;
      }
      if (inp.restartPressed) {
        startLevel(currentLevelIdx);
        return;
      }

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - dt);
        return;
      }

      if (player.dead) {
        respawnTimer -= dt;
        updateEntities(world, player, dt);
        updateCamera(camera, player, dt);
        if (respawnTimer <= 0) {
          resetPlayerTo(player, world.spawn.x, world.spawn.y);
          player.invulnTimer = 0.8;
        }
        return;
      }

      levelTimeMs += dt * 1000;
      stepPlayer(player, inp, world.grid, dt);

      for (const ev of player.events) {
        if (ev === 'jump') {
          audio.jump();
          spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h, 5, '#e2e8f0', 40, -15);
        } else if (ev === 'land') {
          audio.land();
          spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h, 6, '#a3e635', 50, -12);
        } else if (ev === 'dash') {
          audio.dash();
          triggerShake(camera, 2, 0.08);
          spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h * 0.5, 8, '#f0f9ff', 85, -10);
        } else if (ev === 'slash') {
          audio.slash();
        } else if (ev === 'splash') {
          audio.splash();
          spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h, 10, '#a7f3d0', 70, -65);
        } else if (ev === 'hurt') {
          audio.hurt();
          hitstopTimer = 0.06;
          triggerShake(camera, 4, 0.16);
          spawnParticles(world.particles, player.x + player.w * 0.5, player.y + player.h * 0.5, 10, '#fda4af', 85, -40);
        } else if (ev === 'die') {
          handlePlayerDeath();
        }
      }

      if (!player.dead) {
        const entityEvents = updateEntities(world, player, dt);
        for (const ev of entityEvents) {
          if (ev === 'coin') audio.coin();
          else if (ev === 'checkpoint') audio.checkpoint();
          else if (ev === 'slashHit') {
            audio.stomp();
            hitstopTimer = 0.04;
            triggerShake(camera, 2.5, 0.1);
          } else if (ev === 'hurt') {
            audio.hurt();
            hitstopTimer = 0.06;
            triggerShake(camera, 4, 0.16);
          } else if (ev === 'stomp') {
            audio.stomp();
            hitstopTimer = 0.05;
            triggerShake(camera, 3, 0.12);
          } else if (ev === 'die') {
            handlePlayerDeath();
          } else if (ev === 'goal') {
            audio.goal();
            const collected = world.coins.filter((c) => c.collected).length;
            save = recordLevelClear(save, currentLevelIdx, collected, levelTimeMs);
            clearStats.textContent = `${world.name} — Coins: ${collected}/${world.coins.length} · Time: ${(levelTimeMs / 1000).toFixed(2)}s`;
            const btnNext = document.getElementById('btn-next');
            btnNext.textContent = currentLevelIdx + 1 < LEVELS.length ? 'Next Level' : 'All Clear! Menu';
            setScene('clear');
          }
        }
      }

      updateSpriteAnimator(anim, player.clip, dt);
      updateCamera(camera, player, dt);

      const collected = world.coins.filter((c) => c.collected).length;
      hudCoins.textContent = `Coins: ${collected}/${world.coins.length}`;
      hudTime.textContent = `${(levelTimeMs / 1000).toFixed(1)}s`;
    } else if (scene === 'pause' && inp.pausePressed) {
      setScene('play');
    }
  }

  function draw() {
    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    ctx.imageSmoothingEnabled = true;

    if (!world || !player || !camera) {
      ctx.fillStyle = '#0b2218';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.restore();
      return;
    }

    renderPainterlyWorld(ctx, world, camera, elapsed);
    renderPainterlyPlayer(ctx, player, camera, elapsed);

    const collected = world.coins.filter((c) => c.collected).length;
    renderHud(ctx, player, world, collected);

    if (mapOpen) {
      renderWorldMap(ctx, LEVELS, currentLevelIdx, save, elapsed);
    }

    ctx.restore();
  }

  // Debug / Cook harness hook for deterministic still capture
  window.__MOSSVEIL_DEBUG__ = {
    startLevel(idx) {
      mapOpen = false;
      startLevel(idx);
    },
    setShotState(opts = {}) {
      if (opts.levelIdx !== undefined) {
        mapOpen = false;
        startLevel(opts.levelIdx);
      }
      if (opts.x !== undefined) player.x = opts.x;
      if (opts.y !== undefined) player.y = opts.y;
      if (opts.facing !== undefined) player.facing = opts.facing;
      if (opts.dashTimer !== undefined) {
        player.dashTimer = opts.dashTimer;
        player.dashTrail = [
          { x: player.x - player.facing * 14, y: player.y, facing: player.facing, life: 0.14, maxLife: 0.18 },
          { x: player.x - player.facing * 26, y: player.y, facing: player.facing, life: 0.09, maxLife: 0.18 },
        ];
      }
      if (opts.slashTimer !== undefined) {
        player.slashTimer = opts.slashTimer;
        player.slashDir = opts.slashDir || 'side';
      }
      if (opts.soul !== undefined) player.soul = opts.soul;
      if (opts.mapOpen !== undefined) mapOpen = opts.mapOpen;
      if (opts.camX !== undefined) camera.x = opts.camX;
      if (opts.camY !== undefined) camera.y = opts.camY;
      draw();
    },
  };

  // Register Service Worker for offline PWA
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  setScene('menu');

  // Support ?shot=S01..S04 for headless Cook still capture
  const shotParam = new URLSearchParams(window.location.search).get('shot');
  if (shotParam) {
    document.querySelectorAll('#hud, #touch-controls, #menu-overlay, #pause-overlay, #clear-overlay').forEach((el) => {
      el.style.display = 'none';
    });
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    if (shotParam === 'S01') {
      window.__MOSSVEIL_DEBUG__.setShotState({ levelIdx: 0, x: 168, y: 216, facing: 1, soul: 65, camX: 0, camY: 2 });
    } else if (shotParam === 'S02') {
      window.__MOSSVEIL_DEBUG__.setShotState({ levelIdx: 1, x: 175, y: 172, facing: 1, dashTimer: 0.12, slashTimer: 0.12, soul: 80, camX: 24, camY: 0 });
    } else if (shotParam === 'S03') {
      window.__MOSSVEIL_DEBUG__.setShotState({ levelIdx: 2, x: 140, y: 196, facing: 1, soul: 50, camX: 0, camY: 0 });
    } else if (shotParam === 'S04') {
      window.__MOSSVEIL_DEBUG__.setShotState({ levelIdx: 0, x: 168, y: 216, facing: 1, soul: 65, mapOpen: true, camX: 0, camY: 2 });
    }
    return; // Single deterministic frame for headless still capture
  }

  let lastTime = performance.now();
  let acc = 0;

  function loop(now) {
    const frameDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    acc += frameDt;

    while (acc >= FIXED_DT) {
      step(FIXED_DT);
      acc -= FIXED_DT;
    }

    draw();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

boot().catch((err) => {
  console.error('Failed to boot game:', err);
});
