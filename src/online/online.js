import { firebaseConfig } from './config.js';
import { Throttle, cleanChat, cleanName, randomName } from './clean.js';
import { Ghosts } from './ghosts.js';
import { CHAT_MAX, HEARTBEAT, NAME_MAX, SEND_GAP, X_MAX, Y_MAX } from './limits.js';

const $ = (id) => document.getElementById(id);
const KEY = 'hello_world.name', LOG = 6;
const memory = {
  get: () => { try { return cleanName(localStorage.getItem(KEY)); } catch { return ''; } },
  set: (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode */ } },
};

// ?net=local: tabs of this browser. ?net=emulator: the Firebase emulators. Otherwise Firebase, once configured.
function transport() {
  const mode = new URLSearchParams(location.search).get('net');
  if (mode === 'local') return async () => (await import('./local.js')).connect();
  if (mode === 'emulator') return async (onLink) => (await import('./firebase.js')).connect(true, onLink);
  return firebaseConfig.apiKey ? async (onLink) => (await import('./firebase.js')).connect(false, onLink) : null;
}

// Other visitors and chat. Nothing is sent or loaded until the player picks a nickname and joins.
export class Online {
  constructor(game) {
    this.open = transport();
    if (!this.open) return;
    this.game = game;
    this.net = this.room = this.ghosts = null;
    this.throttle = new Throttle();
    this.sentAt = 0;
    this.want = 0;                                       // bumped by every join, leave and tab switch
    this.buildPanel();
    game.events.on('poststep', (_, delta) => this.step(Math.min(delta, 50) / 1000));
    // A hidden tab stops drawing, so it also gives up its place and its connection.
    document.addEventListener('visibilitychange', () => {
      if (!this.name) return;
      if (document.hidden) this.drop(false); else this.join(this.name);
    });
    window.addEventListener('pagehide', () => this.net?.leave());
    if (memory.get()) this.join(memory.get());
  }

  // ---- connection -----------------------------------------------------------
  async join(name) {
    this.name = name;
    if (this.net) this.drop(false);
    const want = ++this.want;
    if (document.hidden) return;                         // connects when the tab is shown
    this.status('Connecting…');
    try {
      await this.closing;                                // the previous connection finishes closing first
      if (want !== this.want) return;
      this.linked = true;
      const opening = this.open((up) => { if (want === this.want) this.link(up); });
      // An attempt that was given up still has to end before the next one starts.
      this.closing = opening.then((net) => (want === this.want ? null : net.stop(false)), () => {});
      const net = await opening;
      if (want !== this.want) return;
      this.net = net;
      this.link(this.linked);
    } catch (e) {
      if (want !== this.want) return;
      console.warn('online: could not connect', e);
      this.name = null;
      this.status('');
      $('netnote').textContent = 'Online is full or unavailable. You can keep playing alone.';
    }
  }

  link(up) {
    this.linked = up;
    if (this.net) this.status(up ? this.name : 'Reconnecting…');
  }

  drop(forget) {
    this.want++;
    this.ghosts?.clear();
    const net = this.net;
    this.net = this.room = this.ghosts = this.state = null;
    if (net) this.closing = net.stop(forget);
  }

  leave() {
    this.drop(true);
    this.name = null;
    memory.set('');
    $('netlog').replaceChildren();
    this.status('');
  }

  // ---- frame ------------------------------------------------------------------
  step(dt) {
    if (!this.net) return;
    const scene = this.game.scene.getScenes(true).find((s) => s.fx && (s.hero || s.player)), me = scene?.hero ?? scene?.player;
    if (!me?.form) return;
    // Zones of one group share a screen, so they share a room too.
    const room = scene.hero ? `realm-${scene.room.id}` : `world-${scene.zone.look.group || scene.zone.id}`;
    if (room !== this.room) this.enter(room, scene);
    this.ghosts.update(dt);

    const clamp = (v, hi) => Math.max(0, Math.min(hi, Math.round(v)));
    const now = performance.now();
    if (now - this.sentAt < SEND_GAP) return;
    const state = {
      n: this.name, x: clamp(me.x, X_MAX), y: clamp(me.y, Y_MAX),
      f: scene.hero ? scene.hero.biome : scene.zone.id, a: me.sprite.anims.currentAnim.key.split('/')[2], l: me.sprite.flipX,
    };
    const same = this.state && Object.keys(state).every((k) => state[k] === this.state[k]);
    if (same && now - this.sentAt < HEARTBEAT) return;
    this.state = state;
    this.sentAt = now;
    this.net.put(state);
  }

  enter(room, scene) {
    this.ghosts?.clear();
    const ghosts = this.ghosts = new Ghosts(scene);
    this.room = room;
    this.state = null;
    this.sentAt = 0;
    this.net.enter(room, {
      peer: (id, v) => { if (ghosts === this.ghosts) ghosts.peer(id, v); },
      gone: (id) => ghosts.gone(id),
      chat: (id, m) => {
        const said = ghosts === this.ghosts && ghosts.chat(id, m);
        if (said) this.log(said.n, said.m);
      },
    });
  }

  // ---- panel -------------------------------------------------------------------
  buildPanel() {
    const name = $('netname'), chat = $('netchat');
    $('net').hidden = false;
    name.maxLength = NAME_MAX;
    chat.maxLength = CHAT_MAX;
    name.value = memory.get() || randomName();
    $('netjoin').onsubmit = (e) => {
      e.preventDefault();
      const clean = cleanName(name.value) || randomName();   // also replaces names that are not allowed
      name.value = clean;
      name.blur();
      memory.set(clean);
      this.join(clean);
    };
    $('netsay').onsubmit = (e) => { e.preventDefault(); this.say(chat); };
    $('netleave').onclick = () => { $('netleave').blur(); this.leave(); };
    for (const el of [name, chat]) {
      el.addEventListener('focus', () => this.typing(true));
      el.addEventListener('blur', () => this.typing(false));
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.blur(); });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !this.net || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      chat.focus();
    });
    this.status('');
  }

  // Phaser reads keys from the whole window, so it must let go of them while a field has focus.
  typing(on) {
    this.game.input.keyboard.enabled = !on;
    for (const s of this.game.scene.getScenes(true)) s.inp?.clear();
  }

  status(text) {
    const inside = !!this.name;
    $('netjoin').hidden = inside;
    $('netroom').hidden = !inside;
    $('netme').textContent = text;
    if (inside) $('netnote').textContent = '';
  }

  async say(field) {
    const text = cleanChat(field.value), now = performance.now(), wait = this.throttle.wait(now);
    if (!text) { field.value = ''; field.blur(); return; }
    if (!this.net || !this.state) return;
    if (!this.linked) { $('netnote').textContent = 'Not connected. Message not sent.'; return; }
    if (wait) { $('netnote').textContent = `Wait ${Math.ceil(wait / 1000)} s`; return; }
    this.throttle.mark(now);
    field.value = '';
    field.blur();
    $('netnote').textContent = '';
    try {
      await this.net.say(this.name, text);
      this.log(this.name, text);
    } catch {
      $('netnote').textContent = 'Message not sent.';
    }
  }

  log(who, text) {
    const row = document.createElement('p'), b = document.createElement('b');
    b.textContent = `${who} `;
    row.append(b, text);                                 // text nodes only, never HTML
    $('netlog').append(row);
    while ($('netlog').childElementCount > LOG) $('netlog').firstChild.remove();
    setTimeout(() => row.remove(), 20000);
  }
}
