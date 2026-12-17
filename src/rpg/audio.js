// Procedural Classic JRPG Web Audio Synthesizer (Chrono Trigger / FF6 / Persona feel)
// Zero external audio files; unlocks cleanly on first user interaction and respects Mute [M].

export function createRpgAudio() {
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;
  let muted = false;
  let currentTrack = null;
  let stepTimer = null;
  let stepIdx = 0;

  const TRACKS = {
    title: {
      tempo: 380,
      wave: 'triangle',
      bassWave: 'sine',
      notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
      bass: [130.81, 130.81, 164.81, 164.81, 174.61, 174.61, 146.83, 196.0],
    },
    town: {
      tempo: 300,
      wave: 'triangle',
      bassWave: 'sine',
      notes: [392.0, 440.0, 493.88, 587.33, 523.25, 493.88, 440.0, 392.0, 329.63, 392.0, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63],
      bass: [196.0, 196.0, 164.81, 164.81, 174.61, 146.83, 196.0, 146.83],
    },
    dungeon: {
      tempo: 250,
      wave: 'triangle',
      bassWave: 'sawtooth',
      notes: [220.0, 261.63, 329.63, 311.13, 329.63, 392.0, 329.63, 261.63, 246.94, 293.66, 349.23, 329.63, 293.66, 246.94, 220.0, 196.0],
      bass: [110.0, 110.0, 130.81, 123.47, 116.54, 110.0, 98.0, 110.0],
    },
    sanctum: {
      tempo: 290,
      wave: 'sine',
      bassWave: 'triangle',
      notes: [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 415.3, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 349.23, 329.63],
      bass: [146.83, 146.83, 130.81, 130.81, 116.54, 116.54, 110.0, 146.83],
    },
    battle: {
      tempo: 155,
      wave: 'square',
      bassWave: 'sawtooth',
      notes: [329.63, 392.0, 440.0, 493.88, 523.25, 493.88, 440.0, 392.0, 349.23, 440.0, 493.88, 587.33, 523.25, 493.88, 440.0, 329.63],
      bass: [164.81, 164.81, 196.0, 164.81, 174.61, 174.61, 146.83, 196.0],
    },
    boss: {
      tempo: 135,
      wave: 'sawtooth',
      bassWave: 'square',
      notes: [293.66, 349.23, 440.0, 466.16, 587.33, 523.25, 466.16, 440.0, 392.0, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0],
      bass: [146.83, 146.83, 116.54, 130.81, 146.83, 146.83, 164.81, 130.81],
    },
    past: {
      tempo: 330,
      wave: 'sine',
      bassWave: 'triangle',
      notes: [440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 392.0, 329.63, 392.0, 440.0, 587.33, 493.88, 440.0, 392.0, 329.63],
      bass: [220.0, 220.0, 196.0, 196.0, 164.81, 146.83, 196.0, 220.0],
    },
    ruin: {
      tempo: 350,
      wave: 'triangle',
      bassWave: 'sine',
      notes: [220.0, 261.63, 246.94, 220.0, 196.0, 220.0, 261.63, 329.63, 293.66, 261.63, 246.94, 196.0, 220.0, 196.0, 174.61, 164.81],
      bass: [110.0, 110.0, 98.0, 98.0, 87.31, 87.31, 82.41, 110.0],
    },
    superboss: {
      tempo: 118,
      wave: 'sawtooth',
      bassWave: 'square',
      notes: [329.63, 392.0, 466.16, 523.25, 659.25, 587.33, 523.25, 466.16, 440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25],
      bass: [164.81, 164.81, 146.83, 130.81, 164.81, 196.0, 185.0, 164.81],
    },
  };

  let unlocked = false;

  function ensureContext() {
    if (!unlocked) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.42;
      masterGain.connect(ctx.destination);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.16;
      bgmGain.connect(masterGain);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.48;
      sfxGain.connect(masterGain);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, dur, wave, gainNode, vol = 0.25, delay = 0, slideTo = null) {
    const ac = ensureContext();
    if (!ac || muted) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(gainNode);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function startTrack(trackName) {
    if (currentTrack === trackName && stepTimer) return;
    currentTrack = trackName;
    if (stepTimer) {
      clearInterval(stepTimer);
      stepTimer = null;
    }
    const spec = TRACKS[trackName];
    if (!spec) return;
    stepIdx = 0;

    stepTimer = setInterval(() => {
      if (muted || !unlocked || !ctx || ctx.state !== 'running') return;
      const note = spec.notes[stepIdx % spec.notes.length];
      playNote(note, (spec.tempo / 1000) * 0.85, spec.wave, bgmGain, 0.22);
      if (stepIdx % 2 === 0) {
        const b = spec.bass[Math.floor(stepIdx / 2) % spec.bass.length];
        playNote(b, (spec.tempo / 1000) * 1.65, spec.bassWave, bgmGain, 0.14);
      }
      stepIdx += 1;
    }, spec.tempo);
  }

  function stopBgm() {
    if (stepTimer) {
      clearInterval(stepTimer);
      stepTimer = null;
    }
    currentTrack = null;
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : 0.42, ctx.currentTime);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function unlock() {
    unlocked = true;
    ensureContext();
    if (currentTrack && !stepTimer) startTrack(currentTrack);
  }

  const sfx = {
    cursor() {
      playNote(740, 0.055, 'triangle', sfxGain, 0.22, 0, 880);
    },
    confirm() {
      playNote(587.33, 0.08, 'triangle', sfxGain, 0.28, 0);
      playNote(880.0, 0.12, 'triangle', sfxGain, 0.28, 0.05);
    },
    cancel() {
      playNote(440, 0.08, 'triangle', sfxGain, 0.22, 0, 310);
    },
    slash() {
      playNote(420, 0.09, 'sawtooth', sfxGain, 0.3, 0, 120);
      playNote(680, 0.07, 'square', sfxGain, 0.16, 0.03, 210);
    },
    magic(el) {
      const base =
        el === 'fire' ? 320 : el === 'ice' ? 880 : el === 'volt' ? 620 : el === 'wind' ? 520 : 440;
      playNote(base, 0.16, 'triangle', sfxGain, 0.26, 0, base * 1.6);
      playNote(base * 1.25, 0.2, 'sine', sfxGain, 0.24, 0.08, base * 2.0);
    },
    weak() {
      playNote(659.25, 0.09, 'square', sfxGain, 0.28, 0);
      playNote(880.0, 0.1, 'square', sfxGain, 0.3, 0.06);
      playNote(1318.5, 0.2, 'triangle', sfxGain, 0.34, 0.12);
    },
    allOut() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        playNote(f, 0.18, 'sawtooth', sfxGain, 0.26, i * 0.06);
      });
      playNote(130.81, 0.45, 'square', sfxGain, 0.35, 0.28, 65);
    },
    heal() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playNote(f, 0.15, 'sine', sfxGain, 0.22, i * 0.055);
      });
    },
    hurt() {
      playNote(210, 0.14, 'sawtooth', sfxGain, 0.32, 0, 88);
    },
    chest() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playNote(f, 0.16, 'triangle', sfxGain, 0.3, i * 0.075);
      });
    },
    victory() {
      const fanfare = [523.25, 523.25, 523.25, 659.25, 587.33, 659.25, 783.99];
      const times = [0, 0.11, 0.22, 0.34, 0.5, 0.64, 0.78];
      fanfare.forEach((f, i) => {
        playNote(f, i === fanfare.length - 1 ? 0.5 : 0.13, 'triangle', sfxGain, 0.3, times[i]);
      });
    },
    defeat() {
      [392.0, 349.23, 311.13, 261.63].forEach((f, i) => {
        playNote(f, 0.28, 'triangle', sfxGain, 0.26, i * 0.18);
      });
    },
    encounter() {
      [330, 440, 587, 784].forEach((f, i) => {
        playNote(f, 0.08, 'square', sfxGain, 0.24, i * 0.045);
      });
    },
  };

  return {
    unlock,
    startTrack,
    stopBgm,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    sfx,
  };
}
