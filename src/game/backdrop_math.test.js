import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTER_BACKDROPS,
  computeBackdropBlend,
  computeParallaxCoverRect,
  buildPromenadeDecor,
} from './backdrop_math.js';
import { createLevelBlueprint, WORLD_WIDTH, ZONE_WIDTH, isChasmAt } from './level.js';

test('CHAPTER_BACKDROPS provides all 9 painted chapter entries', () => {
  assert.equal(CHAPTER_BACKDROPS.length, 9);
  for (const bg of CHAPTER_BACKDROPS) {
    assert.ok(bg.src.startsWith('/src/assets/images/painted_'));
    assert.ok(bg.src.endsWith('.jpg'));
  }
});

test('computeBackdropBlend smoothly crossfades across 2000px chapter boundaries', () => {
  const start = computeBackdropBlend(400);
  assert.equal(start.index0, 0);
  assert.equal(start.weight0, 1);
  assert.equal(start.weight1, 0);

  const seam = computeBackdropBlend(ZONE_WIDTH);
  assert.equal(seam.index0, 0);
  assert.equal(seam.index1, 1);
  assert.ok(Math.abs(seam.weight0 - 0.5) < 0.01);
  assert.ok(Math.abs(seam.weight1 - 0.5) < 0.01);

  const end = computeBackdropBlend(WORLD_WIDTH - 200);
  assert.equal(end.index0, 8);
  assert.equal(end.weight0, 1);
});

test('computeParallaxCoverRect covers full viewport without exposed seams at any scroll position', () => {
  const viewports = [
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [390, 844],
  ];
  for (const [vw, vh] of viewports) {
    for (const camX of [0, 4500, 9000, 13500, WORLD_WIDTH - vw]) {
      const rect = computeParallaxCoverRect(vw, vh, 1376, 768, Math.max(0, camX));
      assert.ok(rect.x <= 0, `left edge exposed for ${vw}x${vh}`);
      assert.ok(rect.x + rect.w >= vw, `right edge exposed for ${vw}x${vh}`);
      assert.ok(rect.y <= 0, `top edge exposed for ${vw}x${vh}`);
      assert.ok(rect.y + rect.h >= vh, `bottom edge exposed for ${vw}x${vh}`);
    }
  }
});

test('buildPromenadeDecor avoids colliding with springs, switches, hazards, and chasms', () => {
  const bp = createLevelBlueprint();
  const decor = buildPromenadeDecor(bp);
  assert.ok(decor.length >= 24);
  for (const d of decor) {
    assert.equal(isChasmAt(d.x), false, 'decor must not float over chasm');
    for (const sp of bp.springs) {
      assert.ok(Math.abs(d.x - sp.x) >= 64, 'decor overlaps spring');
    }
    for (const sw of bp.switches) {
      assert.ok(Math.abs(d.x - sw.x) >= 60, 'decor overlaps switch');
    }
    for (const hz of bp.hazards) {
      assert.ok(Math.abs(d.x - hz.x) >= hz.w * 0.5 + 32, 'decor overlaps hazard');
    }
  }
});
