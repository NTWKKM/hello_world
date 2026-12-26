//! 2.5D Belvedere Coast / Harbor Plaza (`1440×1200` px, `30°` tilt):
//! Sunlit Italian Riviera waterfront reached from the eastern end of 2D Via della Valle
//! or via the northern sea-gate connecting to 2D Old Aqueduct & Wine Cellar.

use crate::cellar::{CELLAR_EAST_SPAWN_X, CELLAR_GROUND_Y};
use crate::tuscany::{NpcSpec, ViewpointSpec};
use crate::valley::{VALLEY_EAST_SPAWN_X, VALLEY_GROUND_Y};
use crate::world::{Exit, SignSpec, Zone};
use std::f32::consts::TAU;
use std::path::Path;
use susuki::assets::Assets;
use susuki::collide::{Collider, Shape, World};
use susuki::effects::Effects;
use susuki::scene::{Dither, Motion, Object, Pattern, Rng, Scene, Sprite, Wind};
use susuki::tiles::{Tile, TileMap, TileSheet};

pub const COAST_W: f32 = 1440.0;
pub const COAST_H: f32 = 1200.0;
pub const COAST_SIZE: [f32; 2] = [COAST_W, COAST_H];
pub const COAST_START: [f32; 2] = [235.0, 650.0];
pub const COAST_FROM_CELLAR: [f32; 2] = [720.0, 415.0];
const BORDER: f32 = 112.0;

const TILE_SEA_SHALLOW: u16 = 1;
const TILE_SEA_MID: u16 = 2;
const TILE_FOAM: u16 = 3;
const TILE_SAND: u16 = 4;
const TILE_QUAY: u16 = 5;
const TILE_QUAY_WORN: u16 = 6;
const TILE_QUAY_CURB: u16 = 7;
const TILE_PIER: u16 = 8;
const TILE_TERRACOTTA: u16 = 9;
const TILE_PATIO_EDGE: u16 = 10;
const TILE_GRASS: u16 = 11;
const TILE_FLOWERS: u16 = 12;
const TILE_ROAD: u16 = 13;
const TILE_COMPASS: u16 = 14;
const TILE_CAVE_STEP: u16 = 15;
const TILE_SEA_DEEP: u16 = 16;

pub const COAST_VIEWPOINTS: [ViewpointSpec; 5] = [
    ViewpointSpec {
        title: "Harbor Promenade",
        note: "Warm limestone flagstones meet the turquoise Tyrrhenian breeze beneath a compass medallion.",
        pos: [720.0, 675.0],
    },
    ViewpointSpec {
        title: "Lighthouse Point",
        note: "The whitewashed coastal tower watches over fishing skiffs and golden late-afternoon waves.",
        pos: [1100.0, 675.0],
    },
    ViewpointSpec {
        title: "West Fishing Pier",
        note: "Salt-worn timber planks creak softly as white and cobalt boats bob beside the quay.",
        pos: [505.0, 880.0],
    },
    ViewpointSpec {
        title: "Terracotta Sea Cafe",
        note: "Striped umbrellas shade espresso tables facing the sea, smelling of lemon zest and roast beans.",
        pos: [540.0, 505.0],
    },
    ViewpointSpec {
        title: "Sea-Gate Arch",
        note: "Cool air drifts up from the ancient brick aqueduct cellar hidden beneath the hillside.",
        pos: [720.0, 395.0],
    },
];

pub const COAST_NPCS: [NpcSpec; 2] = [
    NpcSpec {
        name: "Chiara",
        role: "Harbor Artist",
        line: "Gulls circle the lighthouse at sunset. Try pressing Q to watch the harbor water turn deep cobalt!",
        pos: [615.0, 650.0],
    },
    NpcSpec {
        name: "Bruno",
        role: "Fisherman",
        line: "That northern stone arch leads straight through the Old Aqueduct Cellar back to Tuscany Village!",
        pos: [950.0, 835.0],
    },
];

pub const COAST_LAMPS: [([f32; 2], usize); 6] = [
    ([320.0, 588.0], 0),
    ([560.0, 588.0], 0),
    ([880.0, 588.0], 0),
    ([1120.0, 588.0], 1),
    ([470.0, 748.0], 1),
    ([970.0, 748.0], 1),
];

pub const COAST_EXITS: [Exit; 2] = [
    Exit {
        pos: [128.0, 650.0],
        half: [24.0, 54.0],
        label: "<- Via della Valle (2D)",
        to: Zone::Valley,
        spawn: [VALLEY_EAST_SPAWN_X, VALLEY_GROUND_Y],
        facing: [-1.0, 0.0],
    },
    Exit {
        pos: [720.0, 344.0],
        half: [34.0, 20.0],
        label: "^ Old Cellar (2D)",
        to: Zone::Cellar,
        spawn: [CELLAR_EAST_SPAWN_X, CELLAR_GROUND_Y],
        facing: [-1.0, 0.0],
    },
];

pub const COAST_SIGNS: [SignSpec; 2] = [
    SignSpec {
        pos: [275.0, 608.0],
        title: "Harbor Crossroads",
        text: "West: Via della Valle (2D) | North Arch: Old Aqueduct Cellar | East: Lighthouse Point",
    },
    SignSpec {
        pos: [765.0, 392.0],
        title: "Sea-Gate Passage",
        text: "Step beneath the northern archway to enter the subterranean Roman Aqueduct & Wine Cellar.",
    },
];

pub struct BuiltCoast {
    pub scene: Scene,
    pub world: World,
    pub lamps: Vec<usize>,
    pub boat_sprites: Vec<(usize, [f32; 2])>,
}

fn fill_rect(map: &mut TileMap, x0: u32, y0: u32, x1: u32, y1: u32, tile: Tile) {
    for y in y0..=y1 {
        for x in x0..=x1 {
            map.set(x, y, tile);
        }
    }
}

fn build_tiles(rng: &mut Rng) -> Result<TileMap, String> {
    let sheet = TileSheet::load(Path::new("hello_world/assets/tiles/coast.png"), 16)?;
    let mut map = TileMap::covering(sheet, COAST_SIZE);
    let cols = (COAST_W / 16.0) as u32; // 90
    let rows = (COAST_H / 16.0) as u32; // 75

    // Upper coastal thyme meadow
    for y in 0..36 {
        for x in 0..cols {
            let t = if rng.f() < 0.16 { TILE_FLOWERS } else { TILE_GRASS };
            map.set(x, y, Tile::new(t).turned(rng.below(4) as u8));
        }
    }

    // Coastal approach road from Via della Valle (west edge y=38..43)
    fill_rect(&mut map, 0, 38, 12, 43, Tile::new(TILE_ROAD));

    // Terracotta café terrace north of the harbor promenade
    fill_rect(&mut map, 24, 24, 66, 35, Tile::new(TILE_TERRACOTTA));
    for x in 24..=66 {
        map.set(x, 23, Tile::new(TILE_PATIO_EDGE));
    }
    // Sea-cave cellar stairway threshold leading north (x=43..47, y=20..23)
    fill_rect(&mut map, 43, 20, 47, 23, Tile::new(TILE_CAVE_STEP));

    // Main limestone harbor quay promenade (x=12..78, y=36..48)
    for y in 36..=47 {
        for x in 12..=78 {
            let t = if rng.f() < 0.16 { TILE_QUAY_WORN } else { TILE_QUAY };
            map.set(x, y, Tile::new(t));
        }
    }
    // Harbor seawall curb overlooking the Tyrrhenian Sea
    fill_rect(&mut map, 12, 48, 78, 48, Tile::new(TILE_QUAY_CURB));
    // Compass rose medallion centerpiece
    map.set(45, 42, Tile::new(TILE_COMPASS));

    // Sand coves flanking the harbor quay
    fill_rect(&mut map, 0, 44, 11, 49, Tile::new(TILE_SAND));
    fill_rect(&mut map, 79, 44, cols - 1, 49, Tile::new(TILE_SAND));
    fill_rect(&mut map, 0, 50, cols - 1, 50, Tile::new(TILE_FOAM));

    // Layered turquoise-to-cobalt Mediterranean sea
    fill_rect(&mut map, 0, 51, cols - 1, 59, Tile::new(TILE_SEA_SHALLOW));
    fill_rect(&mut map, 0, 60, cols - 1, 66, Tile::new(TILE_SEA_MID));
    fill_rect(&mut map, 0, 67, cols - 1, rows - 1, Tile::new(TILE_SEA_DEEP));

    // Twin weathered timber piers extending south into the bay
    fill_rect(&mut map, 29, 49, 34, 61, Tile::new(TILE_PIER));
    fill_rect(&mut map, 57, 49, 62, 61, Tile::new(TILE_PIER));

    Ok(map)
}

pub fn build(assets: &Assets, seed: u64) -> Result<BuiltCoast, String> {
    let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}'"));
    let find_sp = |id: &str| assets.sprites.sheet(id).ok_or_else(|| format!("missing sprite '{id}'"));

    let arch = find("arch-wall")?;
    let cypress = find("cypress")?;
    let olive = find("olive")?;
    let lamp_off = find("tuscany-lamp")?;
    let pot = find("pot")?;
    let bench = find("bench")?;

    let sp_lighthouse = find_sp("prop-lighthouse")?;
    let sp_cafe = find_sp("prop-cafe-table")?;
    let sp_cart = find_sp("prop-flower-cart")?;
    let sp_boat = find_sp("prop-boat")?;
    let sp_crates = find_sp("prop-crates")?;
    let sp_sign = find_sp("prop-signpost")?;
    let sp_wild = find_sp("prop-wildflowers")?;
    let sp_chiara = find_sp("npc-chiara")?;
    let sp_bruno = find_sp("npc-bruno")?;

    let mut rng = Rng(seed.max(1));
    let mut objects: Vec<Object> = Vec::new();
    let mut sprites: Vec<Sprite> = Vec::new();

    let put_obj = |list: &mut Vec<Object>, def: usize, paint: usize, pos: [f32; 2], turn: f32, size: f32, sway: Option<f32>| {
        let idx = list.len();
        list.push(Object {
            def: assets.sized(def, size),
            paint: paint % assets.defs[def].paints.len(),
            pos,
            turn,
            alt: 0.0,
            phase: 0.0,
            motion: Motion::Still,
            sway,
            flash: 0.0,
            solid: None,
            scale: 1.0,
            ..Object::default()
        });
        idx
    };

    // Lamps first for stable toggle indices
    let lamps: Vec<usize> = COAST_LAMPS.iter().map(|&(pos, paint)| put_obj(&mut objects, lamp_off, paint, pos, 0.0, 1.0, None)).collect();

    // West entrance archway & northern sea-gate archway
    put_obj(&mut objects, arch, 0, [140.0, 622.0], 0.0, 1.0, None);
    put_obj(&mut objects, arch, 0, [720.0, 326.0], 0.0, 1.0, None);

    // Scenic stone benches & flower pots along the harbor quay
    for &pos in &[[440.0, 616.0], [720.0, 612.0], [990.0, 616.0]] {
        put_obj(&mut objects, bench, 0, pos, 0.0, 1.0, None);
    }
    for (i, &pos) in [[680.0, 355.0], [760.0, 355.0], [385.0, 560.0], [1045.0, 560.0], [208.0, 690.0]].iter().enumerate() {
        put_obj(&mut objects, pot, i % 2, pos, 0.0, 1.0, None);
    }

    // Coastal cypress & olive backdrop treeline along northern bluff
    for k in 0..20 {
        let along = 88.0 + k as f32 * 66.0;
        if (along - 720.0).abs() > 72.0 {
            let tree = if k % 3 == 0 { olive } else { cypress };
            put_obj(&mut objects, tree, k % 2, [along, 185.0 + (rng.f() - 0.5) * 44.0], rng.f() * TAU, 1.3, Some(0.06));
        }
    }
    for &pos in &[[165.0, 440.0], [260.0, 350.0], [1165.0, 420.0], [1260.0, 330.0]] {
        put_obj(&mut objects, olive, 0, pos, rng.f() * TAU, 1.2, Some(0.07));
    }

    // Nano Banana flat centerpiece props!
    sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_lighthouse, 0, [1125.0, 695.0], 0.0) });
    for &pos in &[[490.0, 470.0], [600.0, 470.0], [840.0, 470.0], [950.0, 470.0]] {
        sprites.push(Sprite { scale: 0.96, ..Sprite::new(sp_cafe, 0, pos, 0.0) });
    }
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_cart, 0, [415.0, 515.0], 0.0) });
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_cart, 0, [1015.0, 515.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_crates, 0, [488.0, 848.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_crates, 0, [976.0, 848.0], 0.0) });
    for s in &COAST_SIGNS {
        sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_sign, 0, s.pos, 0.0) });
    }

    // Gently bobbing fishing boats anchored off the piers
    let mut boat_sprites = Vec::new();
    for &pos in &[[345.0, 875.0], [690.0, 915.0], [1095.0, 905.0]] {
        let idx = sprites.len();
        sprites.push(Sprite { scale: 1.1, time: rng.f() * 2.0, ..Sprite::new(sp_boat, 0, pos, 0.0) });
        boat_sprites.push((idx, pos));
    }

    // Soft swaying coastal wildflowers across upper meadow
    for _ in 0..38 {
        let wx = 150.0 + rng.f() * (COAST_W - 300.0);
        let wy = 240.0 + rng.f() * 290.0;
        if wx > 370.0 && wx < 1070.0 && wy > 360.0 {
            continue;
        }
        sprites.push(Sprite { scale: 0.95, time: rng.f() * 2.0, ..Sprite::new(sp_wild, 0, [wx, wy], 0.0) });
    }

    // Friendly flat NPCs (Chiara, Bruno)
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_chiara, 0, COAST_NPCS[0].pos, 0.0) });
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_bruno, 0, COAST_NPCS[1].pos, 0.0) });

    let mut scene = Scene::new(objects, COAST_SIZE, None, Effects::new(&assets.sprites));
    scene.sprites = sprites;
    scene.wind = Wind { dir: [1.0, 0.2], strength: 0.42, gust_len: 340.0, gust_speed: 85.0 };
    scene.tiles = Some(build_tiles(&mut rng)?);
    scene.dither = Dither { pattern: Pattern::Fine, steps: 4.0 };
    scene.shadow_edge = 1.0;
    scene.focus = COAST_START;

    // Colliders keeping Ren cleanly on the quay, terracotta patio, and twin piers (never walking on deep water)
    let wall = |pos: [f32; 2], half: [f32; 2]| Collider { pos, shape: Shape::Box { half, rot: [1.0, 0.0] }, z: [0.0, 1000.0], tag: usize::MAX };
    let round = |pos: [f32; 2], r: f32| Collider { pos, shape: Shape::Circle { r }, z: [0.0, 1000.0], tag: usize::MAX };
    let solid = vec![
        // Lighthouse tower footprint
        round([1125.0, 695.0], 24.0),
        // North bluff wall left & right of sea-gate cellar arch (gap x=680..760)
        wall([340.0, 260.0], [340.0, 72.0]),
        wall([1100.0, 260.0], [340.0, 72.0]),
        // Outer perimeter walls (gap west y=596..704)
        wall([BORDER - 100.0, 298.0], [100.0, 298.0]),
        wall([BORDER - 100.0, 952.0], [100.0, 248.0]),
        wall([COAST_W - BORDER + 100.0, 600.0], [100.0, 600.0]),
        // Water boundary segments leaving twin wooden piers open (piers x=464..560, x=912..1008 down to y=990)
        wall([232.0, 990.0], [232.0, 214.0]), // west of pier 1
        wall([736.0, 990.0], [176.0, 214.0]), // between piers
        wall([1224.0, 990.0], [216.0, 214.0]), // east of pier 2
        wall([512.0, 1090.0], [56.0, 100.0]), // end of pier 1
        wall([960.0, 1090.0], [56.0, 100.0]), // end of pier 2
    ];

    Ok(BuiltCoast { scene, world: World::new(solid), lamps, boat_sprites })
}
