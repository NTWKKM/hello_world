#!/usr/bin/env node
import { LEVELS } from '../src/levels/index.js';
import { isSolidTile, isOneWayTile, isHazardTile } from '../src/physics.js';

const VALID_CHARS = new Set(['.', '#', '=', '-', '^', 'P', 'F', 'C', 'o', 'E']);

function checkLevel(lvl) {
  const errors = [];
  const rows = lvl.map;
  if (!Array.isArray(rows) || rows.length < 5) {
    return [`Level ${lvl.id}: map too small`];
  }

  const width = rows[0].length;
  let spawn = null;
  let flag = null;

  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    if (line.length !== width) {
      errors.push(`Level ${lvl.id} row ${r}: width ${line.length} != ${width}`);
    }
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (!VALID_CHARS.has(ch)) {
        errors.push(`Level ${lvl.id} (${c},${r}): unknown tile '${ch}'`);
      }
      if (ch === 'P') {
        if (spawn) errors.push(`Level ${lvl.id}: multiple spawns`);
        spawn = { c, r };
      }
      if (ch === 'F') {
        if (flag) errors.push(`Level ${lvl.id}: multiple flags`);
        flag = { c, r };
      }
    }
  }

  if (!spawn) errors.push(`Level ${lvl.id}: missing spawn 'P'`);
  if (!flag) errors.push(`Level ${lvl.id}: missing flag 'F'`);
  if (errors.length > 0) return errors;

  // Standable tile check: tile (c, r) is standable if not solid/hazard and (c, r+1) is solid or one-way
  const isStandable = (c, r) => {
    if (c < 0 || c >= width || r < 0 || r + 1 >= rows.length) return false;
    const here = rows[r][c];
    const below = rows[r + 1][c];
    if (isSolidTile(here) || isHazardTile(here)) return false;
    return isSolidTile(below) || isOneWayTile(below);
  };

  // BFS over standable tiles using realistic jump envelope (up to 6 tiles horizontally, 3 tiles up, 8 tiles down)
  const key = (c, r) => `${c},${r}`;
  const visited = new Set([key(spawn.c, spawn.r)]);
  const queue = [spawn];
  let reachedFlag = false;

  while (queue.length > 0) {
    const cur = queue.shift();
    if (Math.abs(cur.c - flag.c) <= 1 && Math.abs(cur.r - flag.r) <= 1) {
      reachedFlag = true;
      break;
    }

    for (let dc = -6; dc <= 6; dc++) {
      for (let dr = -3; dr <= 8; dr++) {
        if (dc === 0 && dr === 0) continue;
        // Rough parabolic jump envelope: higher jumps have shorter horizontal reach
        if (dr < 0 && Math.abs(dc) > 5 + dr) continue;
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        const k = key(nc, nr);
        if (visited.has(k)) continue;
        if (!isStandable(nc, nr)) continue;

        visited.add(k);
        queue.push({ c: nc, r: nr });
      }
    }
  }

  if (!reachedFlag) {
    errors.push(`Level ${lvl.id} (${lvl.name}): flag at (${flag.c},${flag.r}) is not reachable from spawn (${spawn.c},${spawn.r})`);
  }

  return errors;
}

let allErrors = [];
for (const lvl of LEVELS) {
  const errs = checkLevel(lvl);
  if (errs.length === 0) {
    console.log(`PASS: ${lvl.name} (${lvl.map[0].length}x${lvl.map.length})`);
  } else {
    for (const e of errs) console.error(`FAIL: ${e}`);
    allErrors = allErrors.concat(errs);
  }
}

if (allErrors.length > 0) {
  process.exit(1);
}
console.log(`\nAll ${LEVELS.length} levels passed validation.`);
