const SAVE_KEY = 'pixel_platformer_save_v1';
const SAVE_VERSION = 1;
const MAX_LEVELS = 8;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    unlockedLevel: 0,
    bestCoins: {},
    bestTimesMs: {},
    muted: false,
  };
}

/**
 * Strict boundary schema validator for save payloads loaded from localStorage.
 */
export function validateSaveData(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return def;
  }
  if (raw.version !== SAVE_VERSION) {
    return def;
  }

  const unlockedLevel =
    Number.isInteger(raw.unlockedLevel) &&
    raw.unlockedLevel >= 0 &&
    raw.unlockedLevel < MAX_LEVELS
      ? raw.unlockedLevel
      : 0;

  const bestCoins = {};
  if (raw.bestCoins && typeof raw.bestCoins === 'object' && !Array.isArray(raw.bestCoins)) {
    for (const [k, v] of Object.entries(raw.bestCoins)) {
      if (/^[0-7]$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 999) {
        bestCoins[k] = v;
      }
    }
  }

  const bestTimesMs = {};
  if (raw.bestTimesMs && typeof raw.bestTimesMs === 'object' && !Array.isArray(raw.bestTimesMs)) {
    for (const [k, v] of Object.entries(raw.bestTimesMs)) {
      if (/^[0-7]$/.test(k) && Number.isInteger(v) && v > 0 && v <= 3600000) {
        bestTimesMs[k] = v;
      }
    }
  }

  const muted = typeof raw.muted === 'boolean' ? raw.muted : false;

  return {
    version: SAVE_VERSION,
    unlockedLevel,
    bestCoins,
    bestTimesMs,
    muted,
  };
}

export function loadSave(storage = globalThis.localStorage) {
  try {
    if (!storage) return createDefaultSave();
    const text = storage.getItem(SAVE_KEY);
    if (!text) return createDefaultSave();
    return validateSaveData(JSON.parse(text));
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(data, storage = globalThis.localStorage) {
  const clean = validateSaveData(data);
  try {
    if (storage) {
      storage.setItem(SAVE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Ignore quota/private-mode storage errors
  }
  return clean;
}

export function recordLevelClear(save, levelIndex, coins, timeMs, storage = globalThis.localStorage) {
  const next = validateSaveData(save);
  const key = String(levelIndex);
  if (levelIndex + 1 > next.unlockedLevel && levelIndex + 1 < MAX_LEVELS) {
    next.unlockedLevel = levelIndex + 1;
  }
  if (next.bestCoins[key] === undefined || coins > next.bestCoins[key]) {
    next.bestCoins[key] = coins;
  }
  const roundedMs = Math.max(1, Math.round(timeMs));
  if (next.bestTimesMs[key] === undefined || roundedMs < next.bestTimesMs[key]) {
    next.bestTimesMs[key] = roundedMs;
  }
  return writeSave(next, storage);
}
