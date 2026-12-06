/**
 * Zero-dependency WebAudio retro synth for SFX.
 */
export function createAudio(initialMuted = false) {
  let ctx = null;
  let muted = initialMuted;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(type, startFreq, endFreq, duration, volume = 0.12) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    get muted() {
      return muted;
    },
    setMuted(val) {
      muted = Boolean(val);
    },
    jump() {
      tone('square', 220, 520, 0.11, 0.09);
    },
    land() {
      tone('triangle', 140, 65, 0.06, 0.08);
    },
    coin() {
      tone('square', 660, 990, 0.09, 0.08);
      setTimeout(() => tone('square', 990, 1320, 0.09, 0.07), 55);
    },
    stomp() {
      tone('sawtooth', 260, 95, 0.12, 0.11);
    },
    checkpoint() {
      tone('triangle', 440, 660, 0.12, 0.1);
      setTimeout(() => tone('triangle', 660, 880, 0.16, 0.1), 80);
    },
    die() {
      tone('sawtooth', 240, 60, 0.24, 0.12);
    },
    hurt() {
      tone('sawtooth', 190, 85, 0.14, 0.11);
    },
    dash() {
      tone('triangle', 520, 180, 0.12, 0.1);
    },
    slash() {
      tone('sine', 780, 260, 0.08, 0.09);
    },
    splash() {
      tone('triangle', 280, 120, 0.14, 0.08);
    },
    goal() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => {
        setTimeout(() => tone('square', n, n * 1.02, 0.14, 0.08), i * 85);
      });
    },
  };
}
