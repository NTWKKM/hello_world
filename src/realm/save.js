const KEY = 'hello_world.realm';
const EMPTY = { lamp: null, lamps: [], can: {}, doors: [], vessels: [], embers: [], purse: 0, might: 1, seen: [], boss: false };

// Progress of the main world, kept in localStorage.
export const save = { ...structuredClone(EMPTY) };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode or damaged data */ }

export function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

export function reset() {
  Object.assign(save, structuredClone(EMPTY));
  store();
}
