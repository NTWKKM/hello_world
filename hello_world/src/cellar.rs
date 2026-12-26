//! 2D Side-Scrolling Old Aqueduct & Wine Cellar (`2400×2160` px, `10°` tilt):
//! Atmospheric underground Roman brick vaults with 100% flat pixel-art sprites,
//! Nano Banana vaulted backdrop parallax, shimmering cistern water, glowing wall sconces,
//! and cozy one-way platforming across oak barrels, catwalks, and aqueduct bridges.

use crate::coast::COAST_FROM_CELLAR;
use crate::tuscany::{NpcSpec, ViewpointSpec};
use crate::world::{Exit, Platform, SignSpec, Zone};
use std::path::Path;
use susuki::assets::Assets;
use susuki::collide::{Collider, Shape, World};
use susuki::effects::Effects;
use susuki::scene::{Dither, Motion, Object, Pattern, Rng, Scene, Sprite, Wind};
use susuki::tiles::{Tile, TileMap, TileSheet};

pub const CELLAR_W: f32 = 2400.0;
pub const CELLAR_H: f32 = 5120.0;
pub const CELLAR_SIZE: [f32; 2] = [CELLAR_W, CELLAR_H];
pub const CELLAR_GROUND_Y: f32 = 1360.0;
pub const CELLAR_CAM_Y: f32 = 1040.0;
pub const CELLAR_START_X: f32 = 240.0;
pub const CELLAR_EAST_SPAWN_X: f32 = 2160.0;

const TILE_BRICK: u16 = 1;
const TILE_STONE: u16 = 2;
const TILE_CURB: u16 = 3;
const TILE_CISTERN: u16 = 5;
const TILE_CISTERN_DEEP: u16 = 6;
const TILE_CISTERN_RIM: u16 = 7;
const TILE_RETAIN: u16 = 8;
const TILE_BEDROCK: u16 = 9;
const TILE_TORCH_BRICK: u16 = 13;

pub const CELLAR_VIEWPOINTS: [ViewpointSpec; 4] = [
    ViewpointSpec {
        title: "Barrel Vaults",
        note: "Centuries-old oak Chianti barrels rest silently inside cool Tuscan brick arches.",
        pos: [470.0, CELLAR_GROUND_Y],
    },
    ViewpointSpec {
        title: "Aqueduct Crown",
        note: "Standing atop the Roman stone span, flickering sconces illuminate the vaulted ceiling.",
        pos: [1075.0, CELLAR_GROUND_Y],
    },
    ViewpointSpec {
        title: "Underground Cistern",
        note: "Clear turquoise spring water gathers beneath the aqueduct arches on its way to the harbor.",
        pos: [1475.0, CELLAR_GROUND_Y],
    },
    ViewpointSpec {
        title: "Sea-Gate Tunnel",
        note: "Salt breezes whisper through the iron sea-gate opening directly onto Belvedere Coast.",
        pos: [2040.0, CELLAR_GROUND_Y],
    },
];

pub const CELLAR_NPCS: [NpcSpec; 2] = [
    NpcSpec {
        name: "Elena",
        role: "Cellar Keeper",
        line: "Tap E beside any wall sconce to light the vaults. Try jumping up the barrels onto the aqueduct!",
        pos: [690.0, CELLAR_GROUND_Y - 12.0],
    },
    NpcSpec {
        name: "Gino",
        role: "Archivist",
        line: "Walk east to step out at Belvedere Coast harbor, or west up the stairs to Tuscany Village.",
        pos: [1680.0, CELLAR_GROUND_Y - 12.0],
    },
];

pub const CELLAR_LAMPS: [([f32; 2], usize); 6] = [
    ([320.0, CELLAR_GROUND_Y - 38.0], 0),
    ([640.0, CELLAR_GROUND_Y - 38.0], 0),
    ([980.0, CELLAR_GROUND_Y - 38.0], 0),
    ([1320.0, CELLAR_GROUND_Y - 38.0], 0),
    ([1680.0, CELLAR_GROUND_Y - 38.0], 0),
    ([2020.0, CELLAR_GROUND_Y - 38.0], 0),
];

pub const CELLAR_PLATFORMS: [Platform; 5] = [
    Platform { x0: 425.0, x1: 520.0, alt: 36.0 },
    Platform { x0: 635.0, x1: 755.0, alt: 62.0 },
    Platform { x0: 1010.0, x1: 1140.0, alt: 78.0 },
    Platform { x0: 1410.0, x1: 1530.0, alt: 62.0 },
    Platform { x0: 1755.0, x1: 1850.0, alt: 36.0 },
];

pub const CELLAR_EXITS: [Exit; 2] = [
    Exit {
        pos: [120.0, CELLAR_GROUND_Y],
        half: [34.0, 60.0],
        label: "<- Tuscany Well (2.5D)",
        to: Zone::Tuscany,
        spawn: [942.0, 506.0],
        facing: [0.0, 1.0],
    },
    Exit {
        pos: [2280.0, CELLAR_GROUND_Y],
        half: [34.0, 60.0],
        label: "Belvedere Coast (2.5D) ->",
        to: Zone::Coast,
        spawn: COAST_FROM_CELLAR,
        facing: [0.0, 1.0],
    },
];

pub const CELLAR_SIGNS: [SignSpec; 2] = [
    SignSpec {
        pos: [265.0, CELLAR_GROUND_Y - 18.0],
        title: "Cellar Vaults",
        text: "West Stairs: Tuscany Village | East Sea-Gate: Belvedere Coast Harbor",
    },
    SignSpec {
        pos: [2095.0, CELLAR_GROUND_Y - 18.0],
        title: "Sea-Gate Arch",
        text: "Step east past the iron arch to emerge above Belvedere Coast.",
    },
];

pub struct BuiltCellar {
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

fn build_tiles(rng: &mut Rng) -> Result<TileMap, String> {
    let sheet = TileSheet::load(Path::new("hello_world/assets/tiles/cellar.png"), 16)?;
    let mut map = TileMap::covering(sheet, CELLAR_SIZE);
    let cols = (CELLAR_W / 16.0) as u32; // 150
    let rows = (CELLAR_H / 16.0) as u32; // 135

    // Upper region stays transparent so Nano Banana `cellar-bg` brick vaults scroll seamlessly!
    fill_rows(&mut map, cols, 80, 81, TILE_CURB);
    for y in 81..89 {
        for x in 0..cols {
            let r = rng.f();
            let t = if r < 0.25 {
                TILE_TORCH_BRICK
            } else if r < 0.52 {
                TILE_STONE
            } else {
                TILE_BRICK
            };
            map.set(x, y, Tile::new(t));
        }
    }
    fill_rows(&mut map, cols, 89, 91, TILE_CISTERN_RIM);
    fill_rows(&mut map, cols, 91, 98, TILE_CISTERN);
    fill_rows(&mut map, cols, 98, 105, TILE_CISTERN_DEEP);
    fill_rows(&mut map, cols, 105, 118, TILE_RETAIN);
    fill_rows(&mut map, cols, 118, rows, TILE_BEDROCK);
    Ok(map)
}

pub fn build(assets: &Assets, seed: u64) -> Result<BuiltCellar, String> {
    let find_sp = |id: &str| assets.sprites.sheet(id).ok_or_else(|| format!("missing sprite '{id}'"));
    let sp_sconce_off = find_sp("prop-sconce-off")?;
    let sp_arch = find_sp("prop-arch")?;
    let sp_sea_arch = find_sp("prop-sea-arch")?;
    let sp_aqueduct = find_sp("prop-aqueduct-arch")?;
    let sp_barrels = find_sp("prop-barrel-stack")?;
    let sp_catwalk = find_sp("prop-catwalk")?;
    let sp_sign = find_sp("prop-signpost")?;
    let sp_elena = find_sp("npc-elena")?;
    let sp_gino = find_sp("npc-gino")?;

    let mut rng = Rng(seed.max(1));
    let mut sprites: Vec<Sprite> = Vec::new();

    // West stair arch back to Tuscany, East sea-gate arch to Belvedere Coast
    sprites.push(Sprite { scale: 1.08, ..Sprite::new(sp_arch, 0, [160.0, CELLAR_GROUND_Y - 18.0], 0.0) });
    sprites.push(Sprite { scale: 1.08, ..Sprite::new(sp_sea_arch, 0, [2240.0, CELLAR_GROUND_Y - 18.0], 0.0) });

    // Grand Roman Aqueduct arch piers framing the underground hall (center one supports platform 2!)
    for &ax in &[840.0, 1075.0, 1310.0, 1910.0] {
        sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_aqueduct, 0, [ax, CELLAR_GROUND_Y - 18.0], 0.0) });
    }

    // Elevated oak catwalks matching CELLAR_PLATFORMS visual heights
    sprites.push(Sprite { scale: 1.25, alt: 62.0 - 16.0, ..Sprite::new(sp_catwalk, 0, [695.0, CELLAR_GROUND_Y - 10.0], 0.0) });
    sprites.push(Sprite { scale: 1.25, alt: 62.0 - 16.0, ..Sprite::new(sp_catwalk, 0, [1470.0, CELLAR_GROUND_Y - 10.0], 0.0) });

    // Chianti oak barrel stacks (including the two low platforming steps!)
    for &bx in &[472.0, 1802.0, 390.0, 560.0, 920.0, 1210.0, 1600.0, 1980.0] {
        sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_barrels, 0, [bx, CELLAR_GROUND_Y - 12.0], 0.0) });
    }

    for s in &CELLAR_SIGNS {
        sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_sign, 0, s.pos, 0.0) });
    }

    // Wall sconces (toggleable sprite defs!)
    let mut lamp_sprites = Vec::new();
    for &(pos, _) in &CELLAR_LAMPS {
        let idx = sprites.len();
        sprites.push(Sprite { scale: 1.05, ..Sprite::new(sp_sconce_off, 0, pos, 0.0) });
        lamp_sprites.push(idx);
    }

    // NPCs (Elena & Gino)
    sprites.push(Sprite { scale: 0.95, time: rng.f(), ..Sprite::new(sp_elena, 0, CELLAR_NPCS[0].pos, 0.0) });
    sprites.push(Sprite { scale: 0.95, time: rng.f(), ..Sprite::new(sp_gino, 0, CELLAR_NPCS[1].pos, 0.0) });

    let mut scene = Scene::new(Vec::<Object>::new(), CELLAR_SIZE, None, Effects::new(&assets.sprites));
    scene.sprites = sprites;
    scene.wind = Wind { dir: [1.0, 0.0], strength: 0.12, gust_len: 300.0, gust_speed: 38.0 };
    scene.tiles = Some(build_tiles(&mut rng)?);
    scene.dither = Dither { pattern: Pattern::Fine, steps: 4.0 };
    scene.shadow_edge = 1.0;
    scene.focus = [CELLAR_START_X, CELLAR_CAM_Y];

    // Keep zero unused imports warning
    let _ = Motion::Still;

    let wall = |pos: [f32; 2], half: [f32; 2]| Collider { pos, shape: Shape::Box { half, rot: [1.0, 0.0] }, z: [0.0, 1000.0], tag: usize::MAX };
    let solid = vec![
        wall([60.0, CELLAR_GROUND_Y], [60.0, 200.0]),
        wall([CELLAR_W - 60.0, CELLAR_GROUND_Y], [60.0, 200.0]),
    ];

    Ok(BuiltCellar { scene, world: World::new(solid), lamp_sprites })
}
