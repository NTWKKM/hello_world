import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRICTS, LANDMARKS, OVERWORLD_KEEPSAKES, PHOTO_SUBJECTS, FIELD_LEADS, FIELD_NOTES, TOOLS,
  groundHeightAt, districtAt,
} from '../data/world_data.js';
import { PASSAGES, buildPassageLevel, updatePassageMovers, TOTAL_KEEPSAKES } from '../data/passages.js';
import {
  createFreshSave, deserializeSave, getClockInfo, revealFog, makeOverworldPlayer,
  stepOverworld, makePassageBody, stepPassageBody, checkPassiveDiscoveries,
  findNearestInteractable, evaluatePhoto, getCompletionStats, formatPlaytime,
} from './exploration.js';

test('world data covers 9 districts, 36 landmarks, 90 total keepsakes, 27 photos, 18 leads, 24 notes', () => {
  assert.equal(DISTRICTS.length, 9);
  assert.equal(LANDMARKS.length, 36);
  assert.equal(OVERWORLD_KEEPSAKES.length, 60);
  assert.equal(PASSAGES.length, 6);
  assert.equal(TOTAL_KEEPSAKES, 90);
  assert.equal(PHOTO_SUBJECTS.length, 27);
  assert.equal(FIELD_LEADS.length, 18);
  assert.equal(FIELD_NOTES.length, 24);
  assert.equal(TOOLS.length, 6);
});

test('terrain height and district lookup behave consistently across urban, coastal, and surreal zones', () => {
  assert.equal(districtAt(0, 6).id, 'soi_phloen');
  assert.equal(districtAt(-122, -8).id, 'night_market');
  assert.equal(districtAt(0, 122).id, 'aow_lom');
  assert.equal(districtAt(136, 126).id, 'lighthouse_cape');
  assert.equal(districtAt(124, -122).id, 'astral_terminus');
  assert.ok(groundHeightAt(134, 126) > groundHeightAt(0, 120), 'lighthouse headland sits higher than harbor');
  assert.ok(groundHeightAt(-124, 122) < groundHeightAt(0, 0), 'salt flats basin sits lower than urban center');
});

test('24-hour clock and tide cycle report morning, golden hour, night, and low tide accurately', () => {
  const morning = getClockInfo(8 * 60 + 30);
  assert.equal(morning.period, 'Morning');
  assert.equal(morning.isMorning, true);
  assert.equal(morning.lampStrength, 0);

  const golden = getClockInfo(17 * 60 + 30);
  assert.equal(golden.period, 'Golden Hour');
  assert.equal(golden.isGolden, true);
  assert.equal(golden.isLowTide, true);

  const midnight = getClockInfo(23 * 60);
  assert.equal(midnight.period, 'Night');
  assert.equal(midnight.isNight, true);
  assert.ok(midnight.lampStrength > 0.8);
});

test('overworld movement slides cleanly, respects buildings, and doubles speed on City Bike', () => {
  const save = createFreshSave();
  const clock = getClockInfo(save.worldMinutes);
  const pWalk = makeOverworldPlayer(0, 6);
  for (let i = 0; i < 60; i++) stepOverworld(pWalk, { up: true }, 1 / 60, save, clock);
  const walkDist = 6 - pWalk.z;
  assert.ok(walkDist > 5, `expected walking > 5m, got ${walkDist}`);

  save.tools.push('bike');
  save.bikeActive = true;
  const pBike = makeOverworldPlayer(0, 6);
  for (let i = 0; i < 60; i++) stepOverworld(pBike, { up: true }, 1 / 60, save, clock);
  const bikeDist = 6 - pBike.z;
  assert.ok(bikeDist > walkDist * 1.7, `expected bike (${bikeDist}) significantly faster than walk (${walkDist})`);
});

test('fog-of-war, passive discovery, interactions, and photo evaluation update save cleanly', () => {
  const save = createFreshSave();
  const added = revealFog(save.fog, 0, 6, 30);
  assert.ok(added > 0);
  assert.equal(revealFog(save.fog, 0, 6, 30), 0);

  const ev = checkPassiveDiscoveries(18, 12, save);
  assert.ok(ev.some((e) => e.type === 'landmark' && e.item.id === 'lm_phloen_cafe'));

  const clockMorning = getClockInfo(8 * 60 + 30);
  const nearCam = findNearestInteractable(14, 12, save, clockMorning);
  assert.equal(nearCam?.type, 'tool');
  assert.equal(nearCam?.id, 'camera');

  const photo = evaluatePhoto(18, 14, save, clockMorning);
  assert.equal(photo.ok, true);
  assert.equal(photo.subject.id, 'ph_sp_1');

  const stats = getCompletionStats(save);
  assert.equal(stats.photos, 1);
  assert.ok(stats.fogPct > 0);
  assert.equal(formatPlaytime(3665), '1:01:05');

  const roundTrip = deserializeSave(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(roundTrip.photos, save.photos);
  assert.deepEqual(roundTrip.landmarks, save.landmarks);
});

test('all 6 2.5D side-view passages build cleanly and support jump + sneakers double-jump', () => {
  for (const p of PASSAGES) {
    const level = buildPassageLevel(p.id);
    assert.equal(p.keepsakes.length, 5);
    updatePassageMovers(level, 1.5);
    const body = makePassageBody(p.spawn.x, p.spawn.y);
    // Settle onto starting floor
    for (let i = 0; i < 10; i++) stepPassageBody(body, {}, 1 / 60, level, false);
    assert.ok(body.ground, `passage ${p.id} spawn should land on solid ground`);

    // Jump + air jump with sneakers
    stepPassageBody(body, { jump: true, jumpPressed: true, right: true }, 1 / 60, level, true);
    assert.ok(body.events.includes('jump'));
    for (let i = 0; i < 15; i++) stepPassageBody(body, { jump: true, right: true }, 1 / 60, level, true);
    stepPassageBody(body, { jump: true, jumpPressed: true, right: true }, 1 / 60, level, true);
    assert.ok(body.events.includes('airjump'));
    assert.equal(body.airJumps, 1, 'sneakers should grant a second air jump');
  }
});
