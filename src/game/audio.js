// Procedural Web Audio Soundscape for Realmwalker: City of Tides.
// Pentatonic chimes, springs, dash whoosh, crumbling slabs, checkpoints, relics,
// hazard dissolve/respawn, fast travel resonance, shrine awakening chords, and cat purr.

const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.00, // A5
  1046.50, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
];

export function createSoundEngine() {
  let ctx = null;
  let muted = false;
  let lastPushAt = 0;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.08, endFreq = freq, delay = 0) {
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    step() {
      const jitter = 0.92 + Math.random() * 0.16;
      tone(160 * jitter, 0.038, 'triangle', 0.026, 95);
    },
    jump(air) {
      if (air) {
        tone(420, 0.13, 'triangle', 0.055, 680);
      } else {
        tone(280, 0.13, 'triangle', 0.055, 490);
      }
    },
    land() {
      tone(125, 0.075, 'sine', 0.048, 65);
    },
    dash() {
      tone(520, 0.11, 'sine', 0.06, 210);
      tone(780, 0.08, 'triangle', 0.035, 360, 0.015);
    },
    spring(combo = 1) {
      const base = 220 + Math.min(combo, 6) * 24;
      tone(base, 0.22, 'sine', 0.085, base * 2.15);
      tone(base * 1.5, 0.18, 'triangle', 0.045, base * 2.6, 0.025);
    },
    chime(combo = 1) {
      const idx = Math.max(0, Math.min(PENTATONIC_HZ.length - 1, (combo - 1) % PENTATONIC_HZ.length));
      const f = PENTATONIC_HZ[idx];
      tone(f, 0.34, 'sine', 0.085, f);
      tone(f * 2, 0.18, 'triangle', 0.03, f * 2, 0.01);
    },
    cratePush() {
      const now = performance.now();
      if (now - lastPushAt < 140) return;
      lastPushAt = now;
      tone(110 + Math.random() * 18, 0.06, 'triangle', 0.028, 86);
    },
    switchOn() {
      tone(261.63, 0.22, 'triangle', 0.065, 261.63);
      tone(392.00, 0.28, 'sine', 0.06, 392.00, 0.055);
    },
    crumbleWarn() {
      tone(185, 0.09, 'triangle', 0.045, 130);
    },
    crumbleBreak() {
      tone(140, 0.16, 'sawtooth', 0.035, 62);
    },
    checkpoint() {
      tone(587.33, 0.24, 'sine', 0.07, 587.33);
      tone(880.00, 0.32, 'sine', 0.065, 880.00, 0.07);
    },
    relic() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        tone(f, 0.45, 'sine', 0.065, f, i * 0.055);
      });
    },
    respawnStart() {
      tone(310, 0.18, 'triangle', 0.065, 115);
      tone(220, 0.22, 'sine', 0.05, 85, 0.04);
    },
    respawnComplete() {
      tone(392.0, 0.16, 'sine', 0.055, 523.25);
    },
    fastTravel() {
      tone(440, 0.26, 'sine', 0.06, 659.25);
      tone(659.25, 0.34, 'triangle', 0.05, 880, 0.06);
    },
    beacon(count = 1) {
      const root = 261.63 * (1 + (count - 1) * 0.04);
      tone(root, 0.55, 'sine', 0.08, root);
      tone(root * 1.25, 0.55, 'sine', 0.065, root * 1.25, 0.06);
      tone(root * 1.5, 0.65, 'triangle', 0.06, root * 1.5, 0.12);
      tone(root * 2, 0.72, 'sine', 0.05, root * 2, 0.18);
    },
    catFriend() {
      tone(440, 0.12, 'sine', 0.055, 620);
      tone(580, 0.15, 'sine', 0.045, 510, 0.08);
    },
    victory() {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      chord.forEach((f, i) => tone(f, 0.9, 'sine', 0.072, f, i * 0.085));
    },
  };
}
