// Dynamic Weather & Time-of-Day Simulation (Node-safe, pure logic).
// Three distinct weather states:
//   - 'sun'     : Glaring Afternoon Sun (high-contrast glare, sunbeams, evaporating puddles, pedestrians seek shade)
//   - 'mist'    : Coastal Sea Mist (cool sea haze, drifting fog banks, haloed lamps, pedestrians stroll & pause)
//   - 'monsoon' : Monsoon Downpour (dark storm light, slanted rain, expanded rippling mirror puddles, pedestrians shelter under awnings)

export const WEATHER_STATES = ['sun', 'mist', 'monsoon'];

export const WEATHER_META = {
  sun: {
    id: 'sun',
    name: 'Glaring Afternoon Sun',
    short: 'Glaring Sun',
    th: 'แดดบ่ายจัด',
    desc: 'Sharp golden glare, crisp shadows, shimmering shallow puddles, pedestrians hug shaded awnings.',
    wetnessTarget: 0.34,
    rainTarget: 0,
    mistTarget: 0.06,
    glareTarget: 1.0,
    reflectionSharpness: 0.85,
  },
  mist: {
    id: 'mist',
    name: 'Coastal Sea Mist',
    short: 'Sea Mist',
    th: 'หมอกทะเลชายฝั่ง',
    desc: 'Cool salt haze drifting inland, soft lantern halos, mist-veiled puddles, relaxed pedestrian strolls.',
    wetnessTarget: 0.64,
    rainTarget: 0,
    mistTarget: 0.92,
    glareTarget: 0.14,
    reflectionSharpness: 0.56,
  },
  monsoon: {
    id: 'monsoon',
    name: 'Monsoon Downpour',
    short: 'Monsoon',
    th: 'ฝนตกหนักมรสุม',
    desc: 'Slanted tropical rain, storm lighting, expanded mirror puddles with raindrop ripples, pedestrians hurry under awnings.',
    wetnessTarget: 1.0,
    rainTarget: 1.0,
    mistTarget: 0.35,
    glareTarget: 0.0,
    reflectionSharpness: 0.96,
  },
};

export function getClockInfo(worldMinutes) {
  const m = ((worldMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  const formatted = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  let period = 'Morning';
  let periodTh = 'ยามเช้า';
  if (m >= 720 && m < 990) {
    period = 'Afternoon';
    periodTh = 'ยามบ่าย';
  } else if (m >= 990 && m < 1140) {
    period = 'Golden Hour';
    periodTh = 'ยามเย็น';
  } else if (m >= 1140 || m < 330) {
    period = 'Night';
    periodTh = 'ยามค่ำคืน';
  }

  // Smooth nightFactor (0 = full day, 1 = full night)
  let nightFactor = 0;
  if (m >= 1050 && m < 1200) {
    nightFactor = (m - 1050) / 150;
  } else if (m >= 1200 || m < 300) {
    nightFactor = 1;
  } else if (m >= 300 && m < 420) {
    nightFactor = 1 - (m - 300) / 120;
  }

  // Evening / golden-hour warmth peak (16:30..19:15)
  let goldenFactor = 0;
  if (m >= 960 && m < 1060) goldenFactor = (m - 960) / 100;
  else if (m >= 1060 && m < 1160) goldenFactor = 1 - (m - 1060) / 100;

  // Firefly activity window: emerges smoothly from 17:00 (1020) through night until 05:30 (330)
  let fireflyTimeFactor = 0;
  if (m >= 1000 && m < 1090) fireflyTimeFactor = (m - 1000) / 90;
  else if (m >= 1090 || m < 290) fireflyTimeFactor = 1;
  else if (m >= 290 && m < 360) fireflyTimeFactor = 1 - (m - 290) / 70;

  // Sun horizontal angle across sky (0 = dawn east, 0.5 = noon, 1 = dusk west)
  const dayProgress = Math.max(0, Math.min(1, (m - 340) / 800));
  const sunElevation = Math.max(0, Math.sin(dayProgress * Math.PI));

  return {
    minutes: m,
    hour: hh,
    minute: mm,
    formatted,
    period,
    periodTh,
    nightFactor,
    goldenFactor,
    fireflyTimeFactor,
    dayProgress,
    sunElevation,
    isNight: nightFactor > 0.55,
  };
}

export function createWeatherState(initial = 'monsoon') {
  const id = WEATHER_STATES.includes(initial) ? initial : 'monsoon';
  const meta = WEATHER_META[id];
  return {
    current: id,
    autoCycle: true,
    cycleTimer: 48, // seconds until next organic weather shift
    wetness: meta.wetnessTarget,
    rainIntensity: meta.rainTarget,
    mistDensity: meta.mistTarget,
    sunGlare: meta.glareTarget,
    reflectionSharpness: meta.reflectionSharpness,
    windX: id === 'monsoon' ? -155 : id === 'mist' ? -42 : -18,
    lightningFlash: 0,
    lightningCooldown: 7.5,
  };
}

export function setWeatherState(weather, nextId, immediate = false) {
  if (!WEATHER_STATES.includes(nextId)) return weather.current;
  weather.current = nextId;
  weather.cycleTimer = 55;
  if (immediate) {
    const meta = WEATHER_META[nextId];
    weather.wetness = meta.wetnessTarget;
    weather.rainIntensity = meta.rainTarget;
    weather.mistDensity = meta.mistTarget;
    weather.sunGlare = meta.glareTarget;
    weather.reflectionSharpness = meta.reflectionSharpness;
    weather.windX = nextId === 'monsoon' ? -155 : nextId === 'mist' ? -42 : -18;
    weather.lightningFlash = 0;
  }
  return weather.current;
}

export function cycleWeatherState(weather) {
  const idx = WEATHER_STATES.indexOf(weather.current);
  const next = WEATHER_STATES[(idx + 1) % WEATHER_STATES.length];
  return setWeatherState(weather, next, false);
}

export function stepWeather(weather, dt, district, clock) {
  if (weather.autoCycle) {
    weather.cycleTimer -= dt;
    if (weather.cycleTimer <= 0) {
      // Choose next weather with natural coastal/time flavor
      const coastal = district?.coastalFactor || 0.2;
      let next = 'mist';
      if (weather.current === 'sun') {
        next = coastal > 0.6 ? 'mist' : 'monsoon';
      } else if (weather.current === 'mist') {
        next = clock.isNight ? 'monsoon' : 'sun';
      } else {
        next = coastal > 0.5 ? 'mist' : 'sun';
      }
      setWeatherState(weather, next, false);
    }
  }

  const meta = WEATHER_META[weather.current];
  const blend = 1 - Math.exp(-1.9 * dt);
  const coastalMistBoost = (district?.coastalFactor || 0) * 0.14;
  const glareScale = Math.max(0.12, 1 - clock.nightFactor * 0.85);

  const targetMist = Math.min(1, meta.mistTarget + (weather.current === 'mist' ? coastalMistBoost : 0));
  const targetGlare = meta.glareTarget * glareScale;
  const targetWind = weather.current === 'monsoon' ? -160 : weather.current === 'mist' ? -45 : -18;

  weather.wetness += (meta.wetnessTarget - weather.wetness) * blend;
  weather.rainIntensity += (meta.rainTarget - weather.rainIntensity) * blend;
  weather.mistDensity += (targetMist - weather.mistDensity) * blend;
  weather.sunGlare += (targetGlare - weather.sunGlare) * blend;
  weather.reflectionSharpness += (meta.reflectionSharpness - weather.reflectionSharpness) * blend;
  weather.windX += (targetWind - weather.windX) * blend;

  // Subtle periodic storm lightning flash only in monsoon downpour
  weather.lightningFlash = Math.max(0, weather.lightningFlash - dt * 3.6);
  if (weather.rainIntensity > 0.65) {
    weather.lightningCooldown -= dt;
    if (weather.lightningCooldown <= 0) {
      weather.lightningFlash = 0.72;
      weather.lightningCooldown = 8.5 + ((Math.sin(clock.minutes * 1.7) + 1) * 4.5);
    }
  }
}

// Compute nostalgic 16-bit Thai-coastal pixel-art lighting palette aligned with hero sprite tones
export function computeLightingPalette(weather, clock, district) {
  const n = clock.nightFactor;
  const g = clock.goldenFactor;
  const rain = weather.rainIntensity;
  const mist = weather.mistDensity;
  const glare = weather.sunGlare;
  const isAstral = district?.id === 'astral_terminus';

  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  const mixRgb = (c1, c2, t) => [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
  const rgb = (c, a = 1) => (a < 1 ? `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})` : `rgb(${c[0]},${c[1]},${c[2]})`);

  let top = [68, 134, 186];
  let mid = [138, 194, 206];
  let bot = [246, 232, 202];

  top = mixRgb(top, [46, 54, 102], g * 0.90);
  mid = mixRgb(mid, [202, 114, 110], g * 0.92);
  bot = mixRgb(bot, [248, 182, 116], g * 0.96);

  top = mixRgb(top, [16, 22, 46], n);
  mid = mixRgb(mid, [34, 46, 84], n);
  bot = mixRgb(bot, [68, 78, 120], n);

  if (isAstral) {
    top = mixRgb(top, [22, 24, 68], 0.54);
    mid = mixRgb(mid, [56, 56, 118], 0.48);
    bot = mixRgb(bot, [118, 108, 174], 0.42);
  }

  top = mixRgb(top, [74, 148, 204], glare * 0.42);
  mid = mixRgb(mid, [186, 218, 206], glare * 0.46);
  bot = mixRgb(bot, [252, 238, 200], glare * 0.68);

  top = mixRgb(top, n > 0.5 ? [30, 44, 68] : [126, 166, 172], mist * 0.65);
  mid = mixRgb(mid, n > 0.5 ? [50, 70, 96] : [178, 204, 200], mist * 0.74);
  bot = mixRgb(bot, n > 0.5 ? [78, 96, 118] : [224, 224, 212], mist * 0.80);

  top = mixRgb(top, [32, 46, 70], rain * 0.78);
  mid = mixRgb(mid, [58, 78, 102], rain * 0.76);
  bot = mixRgb(bot, [98, 118, 134], rain * 0.72);

  if (weather.lightningFlash > 0.01) {
    const lf = weather.lightningFlash * 0.40;
    top = mixRgb(top, [226, 236, 252], lf);
    mid = mixRgb(mid, [240, 244, 255], lf);
  }

  const ambientTint = mixRgb(
    mixRgb([252, 230, 198], [242, 166, 134], g),
    [34, 42, 76],
    Math.max(n * 0.85, rain * 0.48),
  );
  const shadowColor = mixRgb([32, 42, 66], [12, 14, 30], n);

  const lampGlow = Math.min(1, Math.max(n * 1.05, g * 0.70, rain * 0.84, mist * 0.50, isAstral ? 0.78 : 0));
  const ambientDim = Math.min(0.44, n * 0.34 + rain * 0.16 - glare * 0.06);

  return {
    skyTop: rgb(top),
    skyMid: rgb(mid),
    skyBot: rgb(bot),
    skyMidRgb: mid,
    skyBotRgb: bot,
    mistColor: rgb(mixRgb([214, 228, 222], [60, 78, 108], n), 1),
    sunColor: rgb(mixRgb([255, 244, 206], [247, 178, 116], g), 1),
    ambientWash: rgb(ambientTint, 1),
    shadowRgba: (a) => rgb(shadowColor, a),
    lampGlow,
    ambientDim: Math.max(0, ambientDim),
    shadowStrength: Math.max(0.10, glare * 0.44 + (1 - rain) * (1 - mist) * 0.24 * (1 - n)),
    puddleTint: rgb(mixRgb(bot, [38, 52, 82], rain * 0.38 + n * 0.44), 0.74),
  };
}
