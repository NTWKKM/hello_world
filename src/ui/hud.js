// HUD, 9-District Transit Map, Field Journal, Weather/Time Bench Modal, Camera & Pause Controller.

import { DISTRICTS, KEEPSAKES, PHOTO_SUBJECTS, WORLD_WIDTH } from '../data/world_data.js';
import { WEATHER_META } from '../sim/weather.js';
import { computeMasteryPercent, formatPlaytime } from '../sim/exploration.js';

const $ = (id) => document.getElementById(id);

export function createHudController(actions) {
  let activeOverlay = null; // null | 'map' | 'journal' | 'dialogue' | 'bench' | 'pause' | 'camera'
  let journalTab = 'overview';
  let toastTimer = 0;

  function setOverlay(next) {
    activeOverlay = next;
    $('mapModal').hidden = next !== 'map';
    $('journalModal').hidden = next !== 'journal';
    $('dialogueModal').hidden = next !== 'dialogue';
    $('benchModal').hidden = next !== 'bench';
    $('pauseModal').hidden = next !== 'pause';
    $('cameraOverlay').hidden = next !== 'camera';

    if (next === 'pause') document.body.dataset.state = 'paused';
    else if (document.body.dataset.state !== 'title') document.body.dataset.state = 'playing';

    if (!next) {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      actions.focusCanvas();
    }
  }

  function showToast(title, detail = '', ms = 3200) {
    $('toastTitle').textContent = title;
    $('toastDetail').textContent = detail;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => $('toast').classList.remove('on'), ms);
  }

  function renderDistrictMap(player, save, weather, clock) {
    const grid = $('districtGrid');
    grid.innerHTML = '';
    $('mapMeta').textContent = `${save.districtsVisited.length}/9 Districts Visited · ${WEATHER_META[weather.current].name} · ${clock.formatted} ${clock.period}`;

    for (const d of DISTRICTS) {
      const visited = save.districtsVisited.includes(d.id);
      const here = player.x >= d.x0 && player.x < d.x1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `district-card${here ? ' current' : ''}${visited ? ' visited' : ''}`;
      btn.innerHTML = `
        <div class="dc-top">
          <span class="dc-name">${d.index + 1}. ${d.name}</span>
          <span class="dc-tag">${here ? 'Here' : visited ? 'Visited' : 'Explore'}</span>
        </div>
        <div class="dc-th">${d.th}</div>
        <div class="dc-meta">Cats ${d.catCount} · Gulls ${d.gullCount} · Fireflies ${d.fireflyCount}</div>
      `;
      btn.onclick = () => {
        actions.travelToDistrict(d);
        setOverlay(null);
      };
      grid.appendChild(btn);
    }

    // Update linear position marker bar
    const pct = Math.max(0, Math.min(100, (player.x / WORLD_WIDTH) * 100));
    $('mapPlayerBar').style.left = `${pct.toFixed(1)}%`;
  }

  function renderJournal(save, weather, clock) {
    const mastery = computeMasteryPercent(save);
    $('journalSummary').textContent = `Mastery ${mastery}% · ${save.districtsVisited.length}/9 Districts · ${save.keepsakes.length}/${KEEPSAKES.length} Keepsakes · ${save.photos.length}/${PHOTO_SUBJECTS.length} Photos`;

    for (const b of document.querySelectorAll('#journalTabs button')) {
      b.classList.toggle('active', b.dataset.tab === journalTab);
    }

    const body = $('journalBody');
    if (journalTab === 'overview') {
      body.innerHTML = `
        <div class="j-grid">
          <div class="j-stat"><div class="j-stat-k">Districts Explored</div><div class="j-stat-v">${save.districtsVisited.length} / 9</div></div>
          <div class="j-stat"><div class="j-stat-k">Keepsakes Found</div><div class="j-stat-v">${save.keepsakes.length} / ${KEEPSAKES.length}</div></div>
          <div class="j-stat"><div class="j-stat-k">35mm Photos</div><div class="j-stat-v">${save.photos.length} / ${PHOTO_SUBJECTS.length}</div></div>
          <div class="j-stat"><div class="j-stat-k">Weather Experienced</div><div class="j-stat-v">${save.weatherSeen.length} / 3</div></div>
        </div>
        <h3 class="j-subhead">Dynamic Weather Field Notes</h3>
        <div class="j-list">
          ${Object.values(WEATHER_META).map((w) => `
            <div class="j-row${save.weatherSeen.includes(w.id) ? ' done' : ''}">
              <div>
                <strong>${w.name}</strong> <span class="muted">· ${w.th}</span>
                <div class="j-desc">${w.desc}</div>
              </div>
              <span class="mono">${weather.current === w.id ? 'Active' : save.weatherSeen.includes(w.id) ? 'Observed' : 'Unseen'}</span>
            </div>
          `).join('')}
        </div>
      `;
    } else if (journalTab === 'wildlife') {
      const rows = [
        {
          id: 'alley_cat',
          name: 'Stray Alley Cats',
          th: 'แมวจรประจำซอย',
          desc: 'Populate all 9 districts on streets and awnings. Approach slowly to see them perk up and purr (press E to pet), sprint past to startle them, or watch them sleep in glaring sun and shelter under awnings during monsoon rain.',
          stat: `${save.catsPetted.length} petted`,
        },
        {
          id: 'harbor_gull',
          name: 'Harbor Seagulls',
          th: 'นกนางนวลท่าเรือ',
          desc: 'Abundant along Aow Lom Harbor, Pine Ridge & Cape, and Mirror Salt Flats. Perched gulls startle and burst into arcing skyward flight as you approach, and roost lower during coastal sea mist and night.',
          stat: save.wildlifeSeen.includes('harbor_gull') ? 'Photographed' : 'Active Coast',
        },
        {
          id: 'evening_firefly',
          name: 'Evening Fireflies',
          th: 'หิ่งห้อยยามค่ำคืน',
          desc: 'Emerge smoothly during Golden Hour and Night (17:00–05:30), densest in Banburi Civic Park, Mirror Salt Flats, and Astral Terminus. Walk through them to swirl and brighten their glow; they retreat during glaring afternoon sun.',
          stat: clock.fireflyTimeFactor > 0.2 ? 'Glowing Now' : 'Dusk / Night',
        },
      ];
      body.innerHTML = `<div class="j-list">${rows.map((r) => `
        <div class="j-row done">
          <div>
            <strong>${r.name}</strong> <span class="muted">· ${r.th}</span>
            <div class="j-desc">${r.desc}</div>
          </div>
          <span class="mono">${r.stat}</span>
        </div>
      `).join('')}</div>`;
    } else if (journalTab === 'keepsakes') {
      body.innerHTML = `<div class="j-list">${KEEPSAKES.map((k) => {
        const done = save.keepsakes.includes(k.id);
        const d = DISTRICTS.find((x) => x.id === k.district);
        return `
          <div class="j-row${done ? ' done' : ''}">
            <div>
              <strong>${k.name}</strong>
              <div class="j-desc">${d?.name || ''} · ${k.yOffset < -50 ? 'High Awning / Rooftop' : 'Street Level'}</div>
            </div>
            <span class="mono">${done ? 'Collected' : 'Unfound'}</span>
          </div>
        `;
      }).join('')}</div>`;
    } else {
      body.innerHTML = `<div class="j-list">${PHOTO_SUBJECTS.map((p) => {
        const done = save.photos.includes(p.id);
        return `
          <div class="j-row${done ? ' done' : ''}">
            <div>
              <strong>${p.name}</strong>
              <div class="j-desc">${p.desc}</div>
            </div>
            <span class="mono">${done ? 'Shot' : 'Unshot'}</span>
          </div>
        `;
      }).join('')}</div>`;
    }
  }

  function setTextIfChanged(id, val) {
    const el = $(id);
    if (el && el.textContent !== val) el.textContent = val;
  }

  function updateHud({ player, save, weather, clock, district, interactable, muted, cameraHint }) {
    const wMeta = WEATHER_META[weather.current];
    setTextIfChanged('hudDistrict', district.name);
    setTextIfChanged('hudDistrictTh', `${district.th.split('·')[0].trim()} · ${district.index + 1}/9`);
    setTextIfChanged('hudClockLine', `${clock.formatted} · ${wMeta.short}`);
    setTextIfChanged('hudCountsLine', `◆ ${save.keepsakes.length}/${KEEPSAKES.length} · ◎ ${save.photos.length}/${PHOTO_SUBJECTS.length}`);

    // Contextual diegetic interact prompt
    const promptWrap = $('promptWrap');
    if (interactable && !activeOverlay) {
      if (promptWrap.hidden) promptWrap.hidden = false;
      setTextIfChanged('promptText', interactable.label);
    } else if (!promptWrap.hidden) {
      promptWrap.hidden = true;
    }

    // Active states in optional quick strip
    $('btnMute').classList.toggle('muted', muted);
    const bikeBtn = document.querySelector('#toolDock button[data-tool="bike"]');
    if (bikeBtn) bikeBtn.classList.toggle('active', player.bikeActive);
    const weatherBtn = document.querySelector('#toolDock button[data-tool="weather"]');
    if (weatherBtn) {
      const sub = weatherBtn.querySelector('.tool-sub');
      if (sub && sub.textContent !== wMeta.short) sub.textContent = wMeta.short;
    }
    const timeBtn = document.querySelector('#toolDock button[data-tool="time"]');
    if (timeBtn) {
      const sub = timeBtn.querySelector('.tool-sub');
      if (sub && sub.textContent !== clock.period) sub.textContent = clock.period;
    }

    if (activeOverlay === 'camera') {
      $('cameraStatus').textContent = cameraHint;
    }

    // Update live bench modal active buttons when open
    if (activeOverlay === 'bench') {
      for (const b of document.querySelectorAll('[data-weather-set]')) {
        b.classList.toggle('active-pick', b.dataset.weatherSet === weather.current);
      }
    }
  }

  // Wire all DOM buttons with clean blur() so Space/Enter never re-trigger them!
  const wire = (id, fn) => {
    const el = $(id);
    if (!el) return;
    el.onclick = (e) => {
      e.currentTarget.blur();
      fn();
    };
  };

  wire('btnMap', () => actions.toggleMap());
  wire('btnJournal', () => actions.toggleJournal());
  wire('btnWeather', () => actions.cycleWeather());
  wire('btnTime', () => actions.cycleTime());
  wire('btnMute', () => actions.toggleMute());
  wire('btnPause', () => actions.togglePause());
  wire('promptBtn', () => actions.interact());
  wire('closeMap', () => setOverlay(null));
  wire('closeJournal', () => setOverlay(null));
  wire('closeDialogue', () => setOverlay(null));
  wire('closeBench', () => setOverlay(null));
  wire('closeCamera', () => setOverlay(null));
  wire('shutterBtn', () => actions.takePhoto());
  wire('resumeBtn', () => setOverlay(null));
  wire('saveNowBtn', () => { actions.saveNow(); showToast('Progress Saved', 'Saved to browser storage.', 1800); });
  wire('toTitleBtn', () => { setOverlay(null); actions.returnToTitle(); });
  wire('resetSaveBtn', () => { setOverlay(null); actions.resetSave(); });

  wire('dockToggle', () => {
    const wrap = $('toolDockWrap');
    const collapsed = wrap.classList.toggle('collapsed');
    $('dockToggle').textContent = collapsed ? 'Show Tools [H]' : 'Hide Tools [H]';
  });

  for (const b of document.querySelectorAll('#toolDock button[data-tool]')) {
    b.onclick = (e) => {
      e.currentTarget.blur();
      const t = b.dataset.tool;
      if (t === 'map') actions.toggleMap();
      else if (t === 'camera') actions.toggleCamera();
      else if (t === 'bike') actions.toggleBike();
      else if (t === 'weather') actions.cycleWeather();
      else if (t === 'time') actions.openBench('Time & Weather');
    };
  }

  for (const b of document.querySelectorAll('#journalTabs button[data-tab]')) {
    b.onclick = (e) => {
      e.currentTarget.blur();
      journalTab = b.dataset.tab;
      actions.refreshJournal();
    };
  }

  for (const b of document.querySelectorAll('[data-time-jump]')) {
    b.onclick = (e) => {
      e.currentTarget.blur();
      actions.setTime(Number(b.dataset.timeJump));
    };
  }

  for (const b of document.querySelectorAll('[data-weather-set]')) {
    b.onclick = (e) => {
      e.currentTarget.blur();
      actions.setWeather(b.dataset.weatherSet);
    };
  }

  return {
    get activeOverlay() { return activeOverlay; },
    setOverlay,
    showToast,
    updateHud,
    openMap(player, save, weather, clock) {
      renderDistrictMap(player, save, weather, clock);
      setOverlay('map');
    },
    openJournal(save, weather, clock) {
      renderJournal(save, weather, clock);
      setOverlay('journal');
    },
    refreshJournal(save, weather, clock) {
      renderJournal(save, weather, clock);
    },
    openDialogue(title, sub, body) {
      $('dlgTitle').textContent = title;
      $('dlgSub').textContent = sub;
      $('dlgBody').textContent = body;
      setOverlay('dialogue');
    },
    openBench(title) {
      $('benchName').textContent = title;
      setOverlay('bench');
    },
    openCamera() {
      setOverlay('camera');
    },
    flashCamera() {
      const f = $('cameraFlash');
      f.classList.add('on');
      setTimeout(() => f.classList.remove('on'), 160);
    },
    toggleDock() {
      const wrap = $('toolDockWrap');
      const collapsed = wrap.classList.toggle('collapsed');
      $('dockToggle').textContent = collapsed ? 'Show Tools [H]' : 'Hide Tools [H]';
    },
  };
}
