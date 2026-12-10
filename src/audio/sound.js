// Procedural Web Audio Synthesizer for footsteps, jumps, rain/mist/sun weather cues,
// cat purrs, seagull cries, bike bell, and 35mm shutter (zero external audio files).

export function createAudio() {
  let ctx = null;
  let muted = false;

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

  function tone(freq, dur, type = 'sine', gain = 0.08, endFreq = freq) {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    step(isBike, isWet) {
      const jitter = 0.92 + Math.random() * 0.16;
      if (isBike) tone(240 * jitter, 0.035, 'triangle', 0.025, 190);
      else if (isWet) tone(520 * jitter, 0.045, 'sine', 0.03, 280);
      else tone(155 * jitter, 0.04, 'triangle', 0.03, 95);
    },
    jump(isAir) {
      tone(isAir ? 390 : 270, 0.14, 'triangle', 0.06, isAir ? 620 : 460);
    },
    land() {
      tone(130, 0.08, 'sine', 0.055, 68);
    },
    bikeBell() {
      tone(1320, 0.16, 'sine', 0.065, 1310);
      setTimeout(() => tone(1760, 0.18, 'sine', 0.055, 1750), 75);
    },
    keepsake() {
      tone(587, 0.14, 'sine', 0.07);
      setTimeout(() => tone(880, 0.24, 'triangle', 0.065), 85);
    },
    catPurr() {
      tone(420, 0.13, 'sine', 0.05, 560);
      setTimeout(() => tone(520, 0.15, 'sine', 0.04, 460), 90);
    },
    gullCry() {
      tone(1180, 0.18, 'triangle', 0.035, 860);
    },
    shutter() {
      tone(980, 0.035, 'square', 0.045, 220);
      setTimeout(() => tone(620, 0.03, 'triangle', 0.03, 180), 40);
    },
    weatherShift(id) {
      if (id === 'monsoon') tone(220, 0.35, 'sine', 0.055, 150);
      else if (id === 'mist') tone(330, 0.35, 'sine', 0.05, 392);
      else tone(523, 0.28, 'triangle', 0.055, 659);
    },
  };
}
