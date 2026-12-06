export const TILE_SIZE = 16;

export const TILE = {
  EMPTY: '.',
  SOLID: '#',
  ONE_WAY: '=',
  SPIKE: '^',
  BRIDGE: '-',
  WATER: '~',
};

export function isSolidTile(ch) {
  return ch === TILE.SOLID;
}

export function isOneWayTile(ch) {
  return ch === TILE.ONE_WAY || ch === TILE.BRIDGE;
}

export function isHazardTile(ch) {
  return ch === TILE.SPIKE;
}

export function isWaterTile(ch) {
  return ch === TILE.WATER;
}

export function getTileAt(grid, col, row) {
  if (row < 0 || row >= grid.length) return TILE.EMPTY;
  const line = grid[row];
  if (col < 0 || col >= line.length) return TILE.SOLID; // world side walls
  return line[col];
}

export function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Move an AABB body against a 16px tile grid with separate X/Y resolution.
 * Supports solid tiles (#) and one-way platforms (=, -).
 */
export function moveAndCollide(body, grid, dt) {
  const result = {
    onGround: false,
    hitCeiling: false,
    hitWallLeft: false,
    hitWallRight: false,
    hitHazard: false,
  };

  // --- Horizontal pass ---
  body.x += body.vx * dt;
  const topRow = Math.floor((body.y + 0.01) / TILE_SIZE);
  const bottomRow = Math.floor((body.y + body.h - 0.01) / TILE_SIZE);

  if (body.vx > 0) {
    const rightCol = Math.floor((body.x + body.w - 0.01) / TILE_SIZE);
    for (let r = topRow; r <= bottomRow; r++) {
      if (isSolidTile(getTileAt(grid, rightCol, r))) {
        body.x = rightCol * TILE_SIZE - body.w;
        body.vx = 0;
        result.hitWallRight = true;
        break;
      }
    }
  } else if (body.vx < 0) {
    const leftCol = Math.floor((body.x + 0.01) / TILE_SIZE);
    for (let r = topRow; r <= bottomRow; r++) {
      if (isSolidTile(getTileAt(grid, leftCol, r))) {
        body.x = (leftCol + 1) * TILE_SIZE;
        body.vx = 0;
        result.hitWallLeft = true;
        break;
      }
    }
  }

  // --- Vertical pass ---
  const prevBottom = body.y + body.h;
  body.y += body.vy * dt;

  const leftCol = Math.floor((body.x + 0.01) / TILE_SIZE);
  const rightCol = Math.floor((body.x + body.w - 0.01) / TILE_SIZE);

  if (body.vy >= 0) {
    const newBottomRow = Math.floor((body.y + body.h - 0.01) / TILE_SIZE);
    for (let c = leftCol; c <= rightCol; c++) {
      const ch = getTileAt(grid, c, newBottomRow);
      if (isSolidTile(ch)) {
        body.y = newBottomRow * TILE_SIZE - body.h;
        body.vy = 0;
        result.onGround = true;
        break;
      }
      if (isOneWayTile(ch) && !body.dropThrough) {
        const tileTop = newBottomRow * TILE_SIZE;
        if (prevBottom <= tileTop + 2) {
          body.y = tileTop - body.h;
          body.vy = 0;
          result.onGround = true;
          break;
        }
      }
    }
  } else if (body.vy < 0) {
    const newTopRow = Math.floor((body.y + 0.01) / TILE_SIZE);
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidTile(getTileAt(grid, c, newTopRow))) {
        body.y = (newTopRow + 1) * TILE_SIZE;
        body.vy = 0;
        result.hitCeiling = true;
        break;
      }
    }
  }

  // --- Water check ---
  const centerCol = Math.floor((body.x + body.w * 0.5) / TILE_SIZE);
  const midRow = Math.floor((body.y + body.h * 0.6) / TILE_SIZE);
  result.inWater = isWaterTile(getTileAt(grid, centerCol, midRow));

  // --- Hazard check (inset hitbox for fair spike feel) ---
  const insetX = 3;
  const insetY = 4;
  const hLeft = Math.floor((body.x + insetX) / TILE_SIZE);
  const hRight = Math.floor((body.x + body.w - insetX) / TILE_SIZE);
  const hTop = Math.floor((body.y + insetY) / TILE_SIZE);
  const hBottom = Math.floor((body.y + body.h - 1) / TILE_SIZE);

  for (let r = hTop; r <= hBottom; r++) {
    for (let c = hLeft; c <= hRight; c++) {
      if (isHazardTile(getTileAt(grid, c, r))) {
        result.hitHazard = true;
      }
    }
  }

  return result;
}
