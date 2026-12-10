import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRICTS, WORLD_WIDTH, SHELTERS, PLATFORMS, PUDDLES, districtAtX,
} from '../data/world_data.js';
import {
  createWeatherState, setWeatherState, stepWeather, getClockInfo, computeLightingPalette,
} from './weather.js';
import { createPedestrians, stepPedestrians } from './pedestrians.js';
import { createWildlife, stepWildlife, petAlleyCat } from './wildlife.js';
import { createPlayer, stepPlayer } from './player.js';
import { createTrailSystem, stepTrailSystem, resolveTrailStyle, isTrailLocomotionActive } from './trails.js';

test('all 9 districts exist and are populated with shelters, puddles, and wildlife', () => {
  assert.equal(DISTRICTS.length, 9);
  assert.equal(districtAtX(100).id, 'soi_phloen');
  assert.equal(districtAtX(WORLD_WIDTH - 10).id, 'astral_terminus');

  const wildlife = createWildlife();
  for (const d of DISTRICTS) {
    assert.ok(SHELTERS.some((s) => s.district === d.id), `Missing shelters in ${d.id}`);
    assert.ok(PUDDLES.some((p) => p.district === d.id), `Missing puddles in ${d.id}`);
    assert.ok(wildlife.cats.some((c) => c.district === d.id), `Missing stray alley cats in ${d.id}`);
    assert.ok(wildlife.fireflies.some((f) => f.district === d.id), `Missing evening fireflies in ${d.id}`);
  }
  const coastalGulls = wildlife.gulls.filter((g) => ['aow_lom', 'lighthouse_cape', 'salt_flats'].includes(g.district));
  assert.ok(coastalGulls.length >= 15, 'Harbor and coastal districts should have abundant seagulls');
});

test('dynamic weather states alter wetness, glare, mist, and lighting palette', () => {
  const weather = createWeatherState('sun');
  const afternoon = getClockInfo(840); // 14:00
  const soi = DISTRICTS[0];

  for (let i = 0; i < 40; i++) stepWeather(weather, 0.1, soi, afternoon);
  const sunLight = computeLightingPalette(weather, afternoon, soi);
  assert.ok(weather.sunGlare > 0.7, 'Glaring sun should have high sunGlare');
  assert.ok(weather.wetness < 0.45, 'Glaring sun should evaporate street puddles');

  setWeatherState(weather, 'mist');
  for (let i = 0; i < 60; i++) stepWeather(weather, 0.1, DISTRICTS[4], afternoon);
  assert.ok(weather.mistDensity > 0.75, 'Coastal sea mist should produce thick mistDensity');
  assert.equal(Math.round(weather.rainIntensity * 10), 0);

  setWeatherState(weather, 'monsoon');
  for (let i = 0; i < 60; i++) stepWeather(weather, 0.1, soi, afternoon);
  const monsoonLight = computeLightingPalette(weather, afternoon, soi);
  assert.ok(weather.rainIntensity > 0.9, 'Monsoon should ramp rainIntensity near 1');
  assert.ok(weather.wetness > 0.9, 'Monsoon should expand street puddles near 1');
  assert.ok(monsoonLight.lampGlow > sunLight.lampGlow, 'Monsoon storm should illuminate street lamps more than afternoon sun');
});

test('pedestrian NPCs alter paths under monsoon, sea mist, and glaring afternoon sun', () => {
  const peds = createPedestrians();
  const afternoon = getClockInfo(840);

  // Monsoon: pedestrians open umbrellas and move into awnings/shelters
  const monsoon = createWeatherState('monsoon');
  for (let i = 0; i < 120; i++) stepPedestrians(peds, monsoon, afternoon, 0.1);
  const shelteringCount = peds.filter((p) => p.behavior === 'sheltering' || p.inShelter).length;
  assert.ok(shelteringCount >= peds.length * 0.65, `Expected most pedestrians to shelter in monsoon, got ${shelteringCount}/${peds.length}`);
  assert.ok(peds.some((p) => p.umbrella), 'Pedestrians should open umbrellas in monsoon');

  // Coastal sea mist: umbrellas close and pedestrians stroll/pause
  const mist = createWeatherState('mist');
  for (let i = 0; i < 40; i++) stepPedestrians(peds, mist, afternoon, 0.1);
  assert.ok(peds.every((p) => !p.umbrella), 'Pedestrians should close umbrellas in coastal sea mist');
  assert.ok(peds.some((p) => p.behavior === 'stroll_mist' || p.behavior === 'admiring_mist'));

  // Glaring afternoon sun: pedestrians seek awning shade / cool off in shade
  const sun = createWeatherState('sun');
  for (let i = 0; i < 40; i++) stepPedestrians(peds, sun, afternoon, 0.1);
  assert.ok(peds.some((p) => p.behavior === 'seeking_shade' || p.behavior === 'cooling_in_shade'));
});

test('stray alley cats, harbor seagulls, and evening fireflies react to player proximity and time of day', () => {
  const wildlife = createWildlife();
  const player = createPlayer(240, 1);

  // 1. Stray alley cat: slow approach -> curious; fast sprint -> startled; monsoon -> shelter
  const cat = wildlife.cats.find((c) => !c.perchPlatform);
  const mild = createWeatherState('mist');
  const afternoon = getClockInfo(840);
  player.x = cat.x - 75;
  player.y = cat.y;
  player.vx = 40;
  stepWildlife(wildlife, player, mild, afternoon, 0.1);
  assert.equal(cat.state, 'curious');

  petAlleyCat(cat);
  assert.ok(cat.purrTimer > 0 && cat.petCount === 1);

  player.vx = 300; // Sprint right near cat!
  stepWildlife(wildlife, player, mild, afternoon, 0.1);
  assert.equal(cat.state, 'startled');

  const monsoon = createWeatherState('monsoon');
  player.x = cat.x + 500;
  player.vx = 0;
  stepWildlife(wildlife, player, monsoon, afternoon, 0.1);
  assert.equal(cat.state, 'shelter');

  // 2. Harbor seagull: perched gull bursts into takeoff when player approaches
  const gull = wildlife.gulls.find((g) => g.state === 'perched');
  assert.ok(gull, 'Should have at least one perched gull');
  player.x = gull.x - 50;
  player.y = gull.y;
  player.vx = 60;
  const evs = stepWildlife(wildlife, player, mild, afternoon, 0.1);
  assert.equal(gull.state, 'takeoff');
  assert.ok(evs.some((e) => e.type === 'gull_startle'));

  // 3. Evening fireflies: emerge at night, scatter on player proximity, hide in glaring afternoon sun
  const ff = wildlife.fireflies.find((f) => f.district === 'civic_park');
  const night = getClockInfo(1320); // 22:00
  player.x = ff.homeX + 400;
  for (let i = 0; i < 40; i++) stepWildlife(wildlife, player, mild, night, 0.1);
  assert.ok(ff.alpha > 0.7, `Fireflies should glow at night (alpha=${ff.alpha})`);

  // Walk through firefly -> scatters and flares!
  player.x = ff.x - 25;
  player.y = ff.y + 20;
  player.vx = 180;
  stepWildlife(wildlife, player, mild, night, 0.1);
  assert.ok(ff.flare > 0.1 && Math.hypot(ff.vx, ff.vy) > 5, 'Firefly should scatter and flare near player');

  // Switch to glaring afternoon sun -> fireflies fade out
  const sun = createWeatherState('sun');
  for (let i = 0; i < 60; i++) stepWildlife(wildlife, player, sun, afternoon, 0.1);
  assert.ok(ff.alpha < 0.08, `Fireflies should hide in glaring afternoon sun (alpha=${ff.alpha})`);
});

test('2D sidescrolling player moves, jumps, double-jumps, and lands on awning platforms', () => {
  const player = createPlayer(200, 1);
  const idle = { left: false, right: false, down: false, sprint: false, jumpPressed: false, jumpHeld: false };

  // Move right
  for (let i = 0; i < 20; i++) stepPlayer(player, { ...idle, right: true }, 1 / 60);
  assert.ok(player.x > 240, 'Player should move right');
  assert.equal(player.facing, 1);

  // Jump + double jump
  stepPlayer(player, { ...idle, jumpPressed: true, jumpHeld: true }, 1 / 60);
  assert.ok(player.events.includes('jump'));
  assert.equal(player.grounded, false);

  for (let i = 0; i < 10; i++) stepPlayer(player, { ...idle, jumpHeld: true }, 1 / 60);
  stepPlayer(player, { ...idle, jumpPressed: true, jumpHeld: true }, 1 / 60);
  assert.ok(player.events.includes('airjump'));

  // Landing on an awning platform
  const aw = PLATFORMS.find((p) => p.kind === 'awning');
  player.x = (aw.x0 + aw.x1) * 0.5;
  player.y = aw.y - 25;
  player.vy = 180;
  player.grounded = false;
  for (let i = 0; i < 30; i++) {
    stepPlayer(player, idle, 1 / 60);
    if (player.onPlatformId === aw.id) break;
  }
  assert.equal(player.onPlatformId, aw.id, 'Player should land cleanly on one-way awning platform');
});

test('player particle trails activate only when sprinting or cycling in stormy or glowing districts', () => {
  const soiPhloen = DISTRICTS.find((d) => d.id === 'soi_phloen');
  const nightMarket = DISTRICTS.find((d) => d.id === 'night_market');
  const astral = DISTRICTS.find((d) => d.id === 'astral_terminus');
  const afternoon = getClockInfo(840);
  const night = getClockInfo(1320);
  const sun = createWeatherState('sun');
  const mist = createWeatherState('mist');
  const monsoon = createWeatherState('monsoon');

  // 1. Style resolution across districts & weather
  assert.equal(resolveTrailStyle(soiPhloen, sun, afternoon).mode, 'none');
  assert.equal(resolveTrailStyle(soiPhloen, monsoon, afternoon).mode, 'storm');
  assert.equal(resolveTrailStyle(nightMarket, mist, night).mode, 'glow');
  assert.equal(resolveTrailStyle(astral, sun, afternoon).mode, 'glow');
  assert.equal(resolveTrailStyle(nightMarket, monsoon, night).mode, 'storm_glow');

  // 2. Normal walk does NOT emit trail even in monsoon
  const trails = createTrailSystem(64);
  const walker = createPlayer(300, 1);
  walker.vx = 180;
  assert.equal(isTrailLocomotionActive(walker).active, false);
  for (let i = 0; i < 20; i++) stepTrailSystem(trails, walker, soiPhloen, monsoon, afternoon, 0.05);
  assert.equal(trails.particles.length, 0, 'Walking should not spawn trail particles');

  // 3. Sprinting in clear daytime non-glowing district does NOT emit trail
  const sprinter = createPlayer(300, 1);
  sprinter.vx = 305;
  assert.equal(isTrailLocomotionActive(sprinter).active, true);
  for (let i = 0; i < 20; i++) stepTrailSystem(trails, sprinter, soiPhloen, sun, afternoon, 0.05);
  assert.equal(trails.particles.length, 0, 'Sunny non-glowing district should not spawn storm/glow trails');

  // 4. Riding bicycle in monsoon spawns storm spray trailing behind player
  const biker = createPlayer(300, 1);
  biker.bikeActive = true;
  biker.vx = 360;
  for (let i = 0; i < 16; i++) stepTrailSystem(trails, biker, soiPhloen, monsoon, afternoon, 0.05);
  assert.ok(trails.particles.length >= 6, `Expected storm spray particles behind biker, got ${trails.particles.length}`);
  assert.ok(trails.particles.every((p) => p.kind === 'storm' && p.x < biker.x), 'Storm droplets should trail behind player');

  // 5. Sprinting in Astral Terminus spawns glowing starlight particles with upward drift
  const glowTrails = createTrailSystem(64);
  const astralRunner = createPlayer(11600, 1);
  astralRunner.vx = 310;
  for (let i = 0; i < 16; i++) stepTrailSystem(glowTrails, astralRunner, astral, mist, night, 0.05);
  assert.ok(glowTrails.particles.length >= 6, `Expected starlight trail in Astral Terminus, got ${glowTrails.particles.length}`);
  assert.ok(glowTrails.particles.every((p) => p.kind === 'glow' && p.shape === 'star'));

  // 6. Combined monsoon + glowing Night Market emits both storm and glow particles and expires cleanly when stopped
  const comboTrails = createTrailSystem(32);
  biker.x = 1800;
  for (let i = 0; i < 30; i++) stepTrailSystem(comboTrails, biker, nightMarket, monsoon, night, 0.05);
  assert.ok(comboTrails.particles.length <= 32, 'Pool cap must be respected');
  assert.ok(comboTrails.particles.some((p) => p.kind === 'storm'), 'Combined mode should include storm spray');
  assert.ok(comboTrails.particles.some((p) => p.kind === 'glow'), 'Combined mode should include glowing embers');

  biker.vx = 0;
  for (let i = 0; i < 40; i++) stepTrailSystem(comboTrails, biker, nightMarket, monsoon, night, 0.05);
  assert.equal(comboTrails.particles.length, 0, 'Trail particles must expire cleanly after player stops');
});

