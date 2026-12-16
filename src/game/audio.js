// Procedural Web Audio Zelda x Honkai: Star Rail Soundscape (Zero external assets).
// Synthesizes crystalline Starlight Blade slashes, Zelda harp/celesta Space Anchor chords,
// Paraglider canopy snap, Honkai: Star Rail Astral Burst fanfare, Fairy Spring arpeggios,
// spirit guide chimes, and crisp combat parries.

export function createSoundEngine() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      noiseBuf = buildNoiseBuffer(ctx);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function buildNoiseBuffer(ac) {
    const len = ac.sampleRate * 1.4;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function playTone({ freq, endFreq, type = 'sine', dur = 0.2, gain = 0.12, delay = 0, attack = 0.008 }) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise({ dur = 0.2, gain = 0.1, filterType = 'bandpass', freq = 1000, endFreq = 400, q = 1.5, delay = 0 }) {
    const ac = ensureCtx();
    if (!ac || !noiseBuf) return;
    const now = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ac.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, now);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    filt.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.04, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(ac.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  return {
    isMuted: () => muted,
    setMuted: (v) => { muted = Boolean(v); },
    toggleMute: () => { muted = !muted; return muted; },
    unlock: () => { ensureCtx(); },

    step(sprinting = false) {
      playNoise({
        dur: 0.06,
        gain: sprinting ? 0.048 : 0.03,
        filterType: 'bandpass',
        freq: sprinting ? 560 : 410,
        endFreq: 190,
        q: 1.2,
      });
    },

    jump() {
      playNoise({ dur: 0.14, gain: 0.06, filterType: 'bandpass', freq: 460, endFreq: 1120, q: 1.4 });
      playTone({ freq: 240, endFreq: 420, type: 'triangle', dur: 0.12, gain: 0.05 });
    },

    glideOpen() {
      // Crisp Zelda paraglider cloth snap + airy upward breeze
      playNoise({ dur: 0.28, gain: 0.11, filterType: 'bandpass', freq: 340, endFreq: 1350, q: 1.8 });
      playTone({ freq: 523.25, endFreq: 783.99, type: 'sine', dur: 0.22, gain: 0.055 });
    },

    land() {
      playNoise({ dur: 0.09, gain: 0.07, filterType: 'lowpass', freq: 340, endFreq: 110, q: 1.0 });
    },

    dodge() {
      playNoise({ dur: 0.20, gain: 0.09, filterType: 'bandpass', freq: 1100, endFreq: 320, q: 1.5 });
      playTone({ freq: 680, endFreq: 980, type: 'sine', dur: 0.12, gain: 0.04 });
    },

    slash(combo = 1) {
      const pitch = combo === 3 ? 1950 : combo === 2 ? 1580 : 1320;
      playNoise({ dur: 0.15, gain: 0.12, filterType: 'bandpass', freq: pitch, endFreq: 420, q: 2.2 });
      playTone({ freq: pitch * 0.55, endFreq: 320, type: 'triangle', dur: 0.12, gain: 0.055 });
    },

    astralBurst() {
      // Honkai: Star Rail radiant starfall impact + crystalline harmonic swell
      playTone({ freq: 130.81, endFreq: 55, type: 'sine', dur: 0.52, gain: 0.20 });
      playNoise({ dur: 0.45, gain: 0.15, filterType: 'bandpass', freq: 2400, endFreq: 480, q: 1.4 });
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, idx) => {
        playTone({ freq: f, type: 'triangle', dur: 0.65, gain: 0.085, delay: idx * 0.055, attack: 0.01 });
      });
    },

    hit(heavy = false) {
      playTone({ freq: heavy ? 155 : 210, endFreq: 58, type: 'triangle', dur: heavy ? 0.2 : 0.14, gain: heavy ? 0.17 : 0.12 });
      playNoise({ dur: 0.1, gain: heavy ? 0.13 : 0.085, filterType: 'highpass', freq: 1600, endFreq: 680, q: 1.0 });
    },

    enemyKo() {
      playTone({ freq: 130, endFreq: 48, type: 'sine', dur: 0.28, gain: 0.15 });
      playTone({ freq: 880, endFreq: 1320, type: 'sine', dur: 0.24, gain: 0.05, delay: 0.05 });
    },

    parryStance() {
      playTone({ freq: 980, endFreq: 1320, type: 'sine', dur: 0.08, gain: 0.045 });
    },

    block() {
      playTone({ freq: 1220, endFreq: 820, type: 'triangle', dur: 0.14, gain: 0.10 });
      playTone({ freq: 1840, endFreq: 1560, type: 'sine', dur: 0.12, gain: 0.07 });
    },

    perfectParry() {
      // Crystalline Starlight Guard Counter ring
      playTone({ freq: 1760, endFreq: 1760, type: 'sine', dur: 0.45, gain: 0.14 });
      playTone({ freq: 2637, endFreq: 2610, type: 'triangle', dur: 0.36, gain: 0.09 });
      playTone({ freq: 523.25, endFreq: 261.63, type: 'triangle', dur: 0.16, gain: 0.10 });
      playNoise({ dur: 0.08, gain: 0.13, filterType: 'highpass', freq: 2800, endFreq: 1400, q: 1.5 });
    },

    telegraph() {
      playTone({ freq: 1380, endFreq: 2120, type: 'sine', dur: 0.13, gain: 0.075 });
    },

    arrowShot() {
      playNoise({ dur: 0.15, gain: 0.08, filterType: 'bandpass', freq: 2300, endFreq: 950, q: 3.0 });
    },

    playerHurt() {
      playTone({ freq: 150, endFreq: 58, type: 'sawtooth', dur: 0.22, gain: 0.13 });
      playNoise({ dur: 0.16, gain: 0.10, filterType: 'lowpass', freq: 620, endFreq: 160, q: 1.0 });
    },

    windGust() {
      // Zelda breezy highland gust + luminous astral chime
      playNoise({ dur: 1.1, gain: 0.12, filterType: 'bandpass', freq: 420, endFreq: 1250, q: 2.0 });
      playTone({ freq: 587.33, endFreq: 590, type: 'sine', dur: 0.65, gain: 0.045, delay: 0.10, attack: 0.14 });
      playTone({ freq: 880.0, endFreq: 876, type: 'sine', dur: 0.62, gain: 0.035, delay: 0.22, attack: 0.14 });
    },

    shrineHonored() {
      // Iconic Zelda Shrine / HSR Space Anchor luminous Lydian harp arpeggio
      const notes = [392.0, 493.88, 587.33, 739.99, 783.99, 1174.66];
      notes.forEach((f, idx) => {
        playTone({ freq: f, endFreq: f * 0.998, type: 'triangle', dur: 0.65, gain: 0.09, delay: idx * 0.085, attack: 0.008 });
      });
    },

    bambooSlice() {
      // Faceted Aether Crystal chime shatter
      playNoise({ dur: 0.12, gain: 0.13, filterType: 'highpass', freq: 2200, endFreq: 900, q: 2.0 });
      playTone({ freq: 1046.5, endFreq: 1567.98, type: 'sine', dur: 0.28, gain: 0.09 });
      playTone({ freq: 1318.5, endFreq: 1318.5, type: 'triangle', dur: 0.38, gain: 0.075, delay: 0.09 });
    },

    onsenRest() {
      // Great Fairy Fountain cascading harp arpeggio!
      const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
      chord.forEach((f, i) => {
        playTone({ freq: f, type: 'sine', dur: 0.95, gain: 0.065, delay: i * 0.09, attack: 0.03 });
      });
    },

    foxBark() {
      playTone({ freq: 1046.5, endFreq: 1567.98, type: 'sine', dur: 0.10, gain: 0.07 });
      playTone({ freq: 1318.5, endFreq: 1760.0, type: 'sine', dur: 0.12, gain: 0.06, delay: 0.09 });
    },

    heal() {
      playTone({ freq: 440.0, endFreq: 659.25, type: 'sine', dur: 0.34, gain: 0.09 });
      playTone({ freq: 659.25, endFreq: 880.0, type: 'sine', dur: 0.38, gain: 0.075, delay: 0.09 });
    },

    campCleared() {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((f, i) => {
        playTone({ freq: f, type: 'triangle', dur: 0.65, gain: 0.09, delay: i * 0.1 });
      });
    },

    fastTravel() {
      playNoise({ dur: 0.65, gain: 0.1, filterType: 'bandpass', freq: 620, endFreq: 1800, q: 1.8 });
      playTone({ freq: 783.99, endFreq: 1174.66, type: 'sine', dur: 0.52, gain: 0.065, delay: 0.10 });
    },

    victory() {
      const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
      notes.forEach((f, idx) => {
        playTone({ freq: f, type: 'triangle', dur: 0.9, gain: 0.095, delay: idx * 0.11, attack: 0.01 });
      });
    },

    defeat() {
      playTone({ freq: 246.94, endFreq: 164.81, type: 'sine', dur: 0.55, gain: 0.12 });
      playTone({ freq: 164.81, endFreq: 110.0, type: 'triangle', dur: 0.8, gain: 0.11, delay: 0.28 });
    },
  };
}
