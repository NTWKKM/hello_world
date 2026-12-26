//! Dedicated 2D Side-Scrolling expansion scene ("Via della Valle"):
//! A 2880 px wide Tuscan hillside road linking 2.5D Tuscany Village (west) to 2.5D Belvedere Coast (east).
//! Uses 100% upright flat pixel-art sprites + Nano Banana panoramic backdrop parallax (ZERO broken 10° voxels!)
//! and cozy non-punitive one-way platforms.

use crate::coast::COAST_START;
use crate::tuscany::{NpcSpec, ViewpointSpec, EAST_RETURN_POS};
use crate::world::{Exit, Platform, SignSpec, Zone};
use std::path::Path;
use susuki::assets::Assets;
use susuki::collide::{Collider, Shape, World};
use susuki::effects::Effects;
use susuki::scene::{Dither, Object, Pattern, Rng, Scene, Sprite, Wind};
use susuki::tiles::{Tile, TileMap, TileSheet};

pub const VALLEY_W: f32 = 2880.0;
pub const VALLEY_H: f32 = 5120.0;
pub const VALLEY_SIZE: [f32; 2] = [VALLEY_W, VALLEY_H];

pub const VALLEY_GROUND_Y: f32 = 1360.0;
pub const VALLEY_CAM_Y: f32 = 1040.0;
pub const VALLEY_START_X: f32 = 240.0;
pub const VALLEY_EAST_SPAWN_X: f32 = 2640.0;
pub const VALLEY_EXIT_EAST_X: f32 = 2732.0;

const TILE_WALL: u16 = 9;
const TILE_WALL_VINE: u16 = 5;
const TILE_CURB_TOP: u16 = 10;
const TILE_ROAD: u16 = 11;
const TILE_ROAD_LEAF: u16 = 6;
const TILE_GRAVEL: u16 = 12;
const TILE_CURB_BOT: u16 = 13;
const TILE_RETAIN: u16 = 14;
const TILE_SOIL: u16 = 15;
const TILE_DEEP: u16 = 16;

pub const VALLEY_VIEWPOINTS: [ViewpointSpec; 5] = [
    ViewpointSpec {
        title: "Cypress Ridge",
        note: "Beyond the village edge, a sunlit 2D valley road winds past tall Italian cypresses.",
        pos: [570.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Archway of the Wind",
        note: "Twin travertine arches frame the hillside road where evening breezes carry warm pine.",
        pos: [1180.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Hilltop Terrace",
        note: "From atop the stone ledge, terracotta roofs and golden Chianti hills stretch to the horizon.",
        pos: [1180.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Hilltop Farmhouse",
        note: "A quiet ochre farmhouse perches beside the valley terrace with a cool stone well.",
        pos: [1790.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Belvedere Sea Horizon",
        note: "At the far eastern end of Via della Valle, salt air announces the harbor coast ahead.",
        pos: [2480.0, VALLEY_GROUND_Y],
    },
];

pub const VALLEY_NPCS: [NpcSpec; 2] = [
    NpcSpec {
        name: "Sofia",
        role: "Traveler",
        line: "What a view! Press Space to hop onto the stone ledges, or S+Space to step back down.",
        pos: [860.0, VALLEY_GROUND_Y - 12.0],
    },
    NpcSpec {
        name: "Lorenzo",
        role: "Musician",
        line: "Keep walking east through the stone sea-arch to reach Belvedere Coast harbor!",
        pos: [2140.0, VALLEY_GROUND_Y - 12.0],
    },
];

pub const VALLEY_LAMPS: [([f32; 2], usize); 6] = [
    ([320.0, VALLEY_GROUND_Y - 18.0], 0),
    ([760.0, VALLEY_GROUND_Y - 18.0], 1),
    ([1180.0, VALLEY_GROUND_Y - 18.0], 0),
    ([1620.0, VALLEY_GROUND_Y - 18.0], 1),
    ([2040.0, VALLEY_GROUND_Y - 18.0], 0),
    ([2520.0, VALLEY_GROUND_Y - 18.0], 1),
];

pub const VALLEY_PLATFORMS: [Platform; 4] = [
    Platform { x0: 522.0, x1: 618.0, alt: 44.0 },
    Platform { x0: 1126.0, x1: 1234.0, alt: 58.0 },
    Platform { x0: 1736.0, x1: 1844.0, alt: 52.0 },
    Platform { x0: 2322.0, x1: 2418.0, alt: 44.0 },
];

pub const VALLEY_EXITS: [Exit; 2] = [
    Exit {
        pos: [120.0, VALLEY_GROUND_Y],
        half: [34.0, 60.0],
        label: "<- 2.5D Tuscany",
        to: Zone::Tuscany,
        spawn: EAST_RETURN_POS,
        facing: [-1.0, 0.0],
    },
    Exit {
        pos: [2760.0, VALLEY_GROUND_Y],
        half: [34.0, 60.0],
        label: "Belvedere Coast ->",
        to: Zone::Coast,
        spawn: COAST_START,
        facing: [1.0, 0.0],
    },
];

pub const VALLEY_SIGNS: [SignSpec; 2] = [
    SignSpec {
        pos: [275.0, VALLEY_GROUND_Y - 16.0],
        title: "Via della Valle",
        text: "West: Tuscany Village (2.5D) | East: Belvedere Coast Harbor (2.5D)",
    },
    SignSpec {
        pos: [2620.0, VALLEY_GROUND_Y - 16.0],
        title: "Belvedere Approach",
        text: "Step east beneath the harbor arch to smell the Tyrrhenian Sea.",
    },
];

pub struct BuiltValley {
    pub scene: Scene,
    pub world: World,
    pub lamp_sprites: Vec<usize>,
}

fn fill_rows(map: &mut TileMap, cols: u32, y0: u32, y1: u32, tile: u16) {
    for y in y0..y1 {
        for x in 0..cols {
            map.set(x, y, Tile::new(tile));
        }
    }
}

fn build_valley_tiles(rng: &mut Rng) -> Result<TileMap, String> {
    let sheet = TileSheet::load(Path::new("hello_world/assets/tiles/valley.png"), 16)?;
    let mut map = TileMap::covering(sheet, VALLEY_SIZE);
    let cols = (VALLEY_W / 16.0) as u32; // 180
    let rows = (VALLEY_H / 16.0) as u32; // 135

    // Upper sky/hills stay transparent so Nano Banana `valley-sky` panorama scrolls cleanly behind!
    for y in 76..80 {
        for x in 0..cols {
            let t = if rng.f() < 0.24 { TILE_WALL_VINE } else { TILE_WALL };
            map.set(x, y, Tile::new(t));
        }
    }
    fill_rows(&mut map, cols, 80, 81, TILE_CURB_TOP);
    for y in 81..89 {
        for x in 0..cols {
            let r = rng.f();
            let t = if r < 0.14 {
                TILE_ROAD_LEAF
            } else if r < 0.36 {
                TILE_GRAVEL
            } else {
                TILE_ROAD
            };
            map.set(x, y, Tile::new(t));
        }
    }
    fill_rows(&mut map, cols, 89, 91, TILE_CURB_BOT);
    fill_rows(&mut map, cols, 91, 104, TILE_RETAIN);
    fill_rows(&mut map, cols, 104, 120, TILE_SOIL);
    fill_rows(&mut map, cols, 120, rows, TILE_DEEP);
    Ok(map)
}

pub fn build(assets: &Assets, seed: u64) -> Result<BuiltValley, String> {
    let find_sp = |id: &str| assets.sprites.sheet(id).ok_or_else(|| format!("missing sprite '{id}'"));
    let sp_lamp_off = find_sp("prop-lamp-off")?;
    let sp_arch = find_sp("prop-arch")?;
    let sp_sea_arch = find_sp("prop-sea-arch")?;
    let sp_villa = find_sp("prop-villa-side")?;
    let sp_cypress = find_sp("prop-cypress")?;
    let sp_olive = find_sp("prop-olive")?;
    let sp_vine = find_sp("prop-vine")?;
    let sp_well = find_sp("prop-well")?;
    let sp_bench = find_sp("prop-bench")?;
    let sp_pot = find_sp("prop-pot")?;
    let sp_cart = find_sp("prop-flower-cart")?;
    let sp_cafe = find_sp("prop-cafe-table")?;
    let sp_ledge = find_sp("prop-ledge-stone")?;
    let sp_sign = find_sp("prop-signpost")?;
    let sp_wild = find_sp("prop-wildflowers")?;
    let sp_sofia = find_sp("npc-sofia")?;
    let sp_lorenzo = find_sp("npc-lorenzo")?;

    let mut rng = Rng(seed.max(1));
    let mut sprites: Vec<Sprite> = Vec::new();

    // West return arch (to Tuscany) & East sea-gate arch (to Belvedere Coast)
    sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_arch, 0, [160.0, VALLEY_GROUND_Y - 18.0], 0.0) });
    sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_sea_arch, 0, [2720.0, VALLEY_GROUND_Y - 18.0], 0.0) });

    // Background treeline (upright flat sprites, zero broken voxel poles!)
    for (i, &tx) in [
        380.0, 465.0, 680.0, 940.0, 1020.0, 1340.0, 1490.0, 1955.0, 2230.0, 2450.0,
    ]
    .iter()
    .enumerate()
    {
        let sheet = if i % 3 == 1 { sp_olive } else { sp_cypress };
        let scale = if i % 2 == 0 { 1.05 } else { 0.92 };
        sprites.push(Sprite { scale, ..Sprite::new(sheet, 0, [tx, VALLEY_GROUND_Y - 36.0], 0.0) });
    }

    // Twin Archway of the Wind
    sprites.push(Sprite { scale: 1.0, ..Sprite::new(sp_arch, 0, [1120.0, VALLEY_GROUND_Y - 24.0], 0.0) });
    sprites.push(Sprite { scale: 1.0, ..Sprite::new(sp_arch, 0, [1240.0, VALLEY_GROUND_Y - 24.0], 0.0) });

    // Nano Banana ochre Tuscan villas along the ridge!
    sprites.push(Sprite { scale: 0.98, ..Sprite::new(sp_villa, 0, [1790.0, VALLEY_GROUND_Y - 30.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_well, 0, [1910.0, VALLEY_GROUND_Y - 18.0], 0.0) });
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_villa, 0, [2540.0, VALLEY_GROUND_Y - 32.0], 0.0) });

    // Elevated stone ledges matching VALLEY_PLATFORMS for cozy one-way platforming
    for plat in &VALLEY_PLATFORMS {
        let mid_x = (plat.x0 + plat.x1) * 0.5;
        let width_scale = ((plat.x1 - plat.x0) / 88.0).clamp(0.95, 1.35);
        sprites.push(Sprite { scale: width_scale, alt: plat.alt - 16.0, ..Sprite::new(sp_ledge, 0, [mid_x, VALLEY_GROUND_Y - 12.0], 0.0) });
    }

    // Vineyard trellises, benches, flower carts, cafe tables, and terracotta pots
    for &vx in &[410.0, 1410.0, 1525.0, 2270.0] {
        sprites.push(Sprite { scale: 0.98, ..Sprite::new(sp_vine, 0, [vx, VALLEY_GROUND_Y - 24.0], 0.0) });
    }
    for &bx in &[560.0, 1455.0, 2360.0] {
        sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_bench, 0, [bx, VALLEY_GROUND_Y - 16.0], 0.0) });
    }
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_cart, 0, [675.0, VALLEY_GROUND_Y - 16.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_cafe, 0, [1695.0, VALLEY_GROUND_Y - 16.0], 0.0) });
    for &px in &[210.0, 510.0, 1080.0, 1280.0, 1870.0, 2415.0] {
        sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_pot, 0, [px, VALLEY_GROUND_Y - 14.0], 0.0) });
    }
    for s in &VALLEY_SIGNS {
        sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_sign, 0, s.pos, 0.0) });
    }

    // Soft swaying wildflowers along the upper stone curb
    for i in 0..24 {
        let wx = 190.0 + i as f32 * 108.0 + rng.f() * 20.0;
        sprites.push(Sprite { scale: 0.92, time: rng.f() * 2.0, ..Sprite::new(sp_wild, 0, [wx, VALLEY_GROUND_Y - 22.0], 0.0) });
    }

    // Toggleable wrought-iron lamps (crisp upright flat sprites!)
    let mut lamp_sprites = Vec::new();
    for &(pos, _) in &VALLEY_LAMPS {
        let idx = sprites.len();
        sprites.push(Sprite { scale: 1.0, ..Sprite::new(sp_lamp_off, 0, pos, 0.0) });
        lamp_sprites.push(idx);
    }

    // Friendly Valley NPCs (Sofia, Lorenzo)
    sprites.push(Sprite { scale: 0.95, time: rng.f(), ..Sprite::new(sp_sofia, 0, VALLEY_NPCS[0].pos, 0.0) });
    sprites.push(Sprite { scale: 0.95, time: rng.f(), ..Sprite::new(sp_lorenzo, 0, VALLEY_NPCS[1].pos, 0.0) });

    let mut scene = Scene::new(Vec::<Object>::new(), VALLEY_SIZE, None, Effects::new(&assets.sprites));
    scene.sprites = sprites;
    scene.wind = Wind { dir: [1.0, 0.15], strength: 0.35, gust_len: 380.0, gust_speed: 82.0 };
    scene.tiles = Some(build_valley_tiles(&mut rng)?);
    scene.dither = Dither { pattern: Pattern::Fine, steps: 4.0 };
    scene.shadow_edge = 1.0;
    scene.focus = [VALLEY_START_X, VALLEY_CAM_Y];

    let wall = |pos: [f32; 2], half: [f32; 2]| Collider { pos, shape: Shape::Box { half, rot: [1.0, 0.0] }, z: [0.0, 1000.0], tag: usize::MAX };
    let solid = vec![
        wall([60.0, VALLEY_GROUND_Y], [60.0, 200.0]),
        wall([VALLEY_W - 60.0, VALLEY_GROUND_Y], [60.0, 200.0]),
    ];

    Ok(BuiltValley { scene, world: World::new(solid), lamp_sprites })
}
