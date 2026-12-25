//! Dedicated 2D Side-Scrolling expansion scene ("Via della Valle"):
//! A 2880 px wide Tuscan hillside road reached by walking past the eastern edge of 2.5D Tuscany.
//! Features painted 2D sky, clouds, rolling hills, stone wall backdrop, cobblestone road,
//! retaining wall cross-section, 4 new scenic viewpoints, 2 NPCs, and 6 toggleable lamps.

use crate::tuscany::{NpcSpec, ViewpointSpec};
use std::f32::consts::TAU;
use std::path::Path;
use susuki::assets::Assets;
use susuki::collide::{Collider, Shape, World};
use susuki::effects::Effects;
use susuki::scene::{Dither, Motion, Object, Pattern, Rng, Scene, Wind};
use susuki::tiles::{Tile, TileMap, TileSheet};

pub const VALLEY_W: f32 = 2880.0;
pub const VALLEY_H: f32 = 2160.0;
pub const VALLEY_SIZE: [f32; 2] = [VALLEY_W, VALLEY_H];

/// Walkable 2D side-scrolling road plane (lower third of the 10-degree side view).
pub const VALLEY_GROUND_Y: f32 = 1360.0;
/// Fixed vertical camera center that frames sky (top) through stone embankment (bottom) with zero void.
pub const VALLEY_CAM_Y: f32 = 1040.0;
/// Spawn point when entering Via della Valle from the eastern edge of 2.5D Tuscany.
pub const VALLEY_START_X: f32 = 250.0;
/// Walking west past this X smoothly transitions back to the eastern edge of 2.5D Tuscany.
pub const VALLEY_EXIT_WEST_X: f32 = 148.0;
/// Eastern scenic boundary of the 2D valley road.
pub const VALLEY_MAX_X: f32 = 2720.0;

const TILE_SKY_TOP: u16 = 1;
const TILE_SKY_MID: u16 = 2;
const TILE_SKY_HORIZON: u16 = 3;
const TILE_CLOUD: u16 = 4;
const TILE_FAR_HILL: u16 = 5;
const TILE_MID_HILL: u16 = 6;
const TILE_MEADOW: u16 = 7;
const TILE_FLOWERS: u16 = 8;
const TILE_WALL: u16 = 9;
const TILE_CURB_TOP: u16 = 10;
const TILE_ROAD: u16 = 11;
const TILE_GRAVEL: u16 = 12;
const TILE_CURB_BOT: u16 = 13;
const TILE_RETAIN: u16 = 14;
const TILE_SOIL: u16 = 15;
const TILE_DEEP: u16 = 16;

pub const VALLEY_VIEWPOINTS: [ViewpointSpec; 4] = [
    ViewpointSpec {
        title: "Cypress Ridge",
        note: "Beyond the village edge, a sunlit 2D valley road winds past tall Italian cypresses.",
        pos: [580.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Archway of the Wind",
        note: "Twin travertine arches frame the hillside road where evening breezes carry warm pine.",
        pos: [1180.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Hilltop Farmhouse",
        note: "A quiet ochre farmhouse perches beside the valley terrace with a cool stone well.",
        pos: [1820.0, VALLEY_GROUND_Y],
    },
    ViewpointSpec {
        title: "Belvedere Sea Horizon",
        note: "At the far eastern end of Via della Valle, golden Tuscan hills roll toward the sea.",
        pos: [2480.0, VALLEY_GROUND_Y],
    },
];

pub const VALLEY_NPCS: [NpcSpec; 2] = [
    NpcSpec {
        name: "Sofia",
        role: "Traveler",
        line: "What a view from Via della Valle! Hold Shift to sprint and press Space to leap across the breeze.",
        pos: [880.0, VALLEY_GROUND_Y - 34.0],
        paint: 1,
    },
    NpcSpec {
        name: "Lorenzo",
        role: "Musician",
        line: "Walk back west through the stone arch anytime to return to 2.5D Tuscany, or tap C to switch.",
        pos: [2140.0, VALLEY_GROUND_Y - 34.0],
        paint: 0,
    },
];

pub const VALLEY_LAMPS: [([f32; 2], usize); 6] = [
    ([320.0, VALLEY_GROUND_Y - 46.0], 0),
    ([760.0, VALLEY_GROUND_Y - 46.0], 1),
    ([1180.0, VALLEY_GROUND_Y - 46.0], 0),
    ([1620.0, VALLEY_GROUND_Y - 46.0], 1),
    ([2040.0, VALLEY_GROUND_Y - 46.0], 0),
    ([2520.0, VALLEY_GROUND_Y - 46.0], 1),
];

pub struct BuiltValley {
    pub scene: Scene,
    pub world: World,
    pub lamps: Vec<usize>,
    pub npcs: Vec<usize>,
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

    fill_rows(&mut map, cols, 0, 18, TILE_SKY_TOP);
    fill_rows(&mut map, cols, 18, 36, TILE_SKY_MID);
    // Scatter crisp pixel-art cloud clusters across mid sky
    for c in (4..cols - 4).step_by(13) {
        let cy = 21 + (c * 7) % 10;
        map.set(c, cy, Tile::new(TILE_CLOUD));
        map.set(c + 1, cy, Tile::new(TILE_CLOUD));
        if c % 2 == 0 {
            map.set(c + 2, cy, Tile::new(TILE_CLOUD));
        }
    }
    fill_rows(&mut map, cols, 36, 56, TILE_SKY_HORIZON);
    // Organic rolling mountain & hill silhouettes (no flat horizontal stripes)
    for x in 0..cols {
        let xf = x as f32;
        let far_top = (47.0 + (xf * 0.14).sin() * 2.6 + (xf * 0.05).cos() * 1.8).round() as u32;
        let mid_top = (54.0 + (xf * 0.19 + 1.2).sin() * 2.4 + (xf * 0.08).cos() * 1.6).round() as u32;
        for y in far_top..mid_top {
            map.set(x, y, Tile::new(TILE_FAR_HILL));
        }
        for y in mid_top..62 {
            map.set(x, y, Tile::new(TILE_MID_HILL));
        }
    }

    // Sunlit terraced hillside meadow with wildflowers
    for y in 62..76 {
        for x in 0..cols {
            let t = if rng.f() < 0.16 { TILE_FLOWERS } else { TILE_MEADOW };
            map.set(x, y, Tile::new(t));
        }
    }

    // Low Tuscan stone backdrop wall + 2D side-scrolling cobblestone road
    fill_rows(&mut map, cols, 76, 80, TILE_WALL);
    fill_rows(&mut map, cols, 80, 81, TILE_CURB_TOP);
    for y in 81..89 {
        for x in 0..cols {
            let t = if rng.f() < 0.28 { TILE_GRAVEL } else { TILE_ROAD };
            map.set(x, y, Tile::new(t));
        }
    }
    fill_rows(&mut map, cols, 89, 91, TILE_CURB_BOT);

    // Classic 2D side-scroller retaining wall & terracotta hillside cross-section below road
    fill_rows(&mut map, cols, 91, 104, TILE_RETAIN);
    fill_rows(&mut map, cols, 104, 120, TILE_SOIL);
    fill_rows(&mut map, cols, 120, rows, TILE_DEEP);

    Ok(map)
}

pub fn build(assets: &Assets, seed: u64) -> Result<BuiltValley, String> {
    let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}' in hello_world/assets"));
    let villa = find("villa")?;
    let arch = find("arch-wall")?;
    let cypress = find("cypress")?;
    let olive = find("olive")?;
    let vine = find("vine")?;
    let lamp_off = find("tuscany-lamp")?;
    let pot = find("pot")?;
    let bench = find("bench")?;
    let well = find("well")?;
    let villager = find("villager-idle")?;
    let grass = find("grass")?;

    let mut rng = Rng(seed.max(1));
    let mut objects: Vec<Object> = Vec::new();
    let put = |list: &mut Vec<Object>, def: usize, paint: usize, pos: [f32; 2], turn: f32, size: f32, sway: Option<f32>| {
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
            scale: 1.15,
            ..Object::default()
        });
        idx
    };

    // Lamps first for stable toggle indices
    let lamps: Vec<usize> = VALLEY_LAMPS
        .iter()
        .map(|&(pos, paint)| put(&mut objects, lamp_off, paint, pos, 0.0, 1.0, None))
        .collect();

    // West return archway to 2.5D Tuscany
    put(&mut objects, arch, 0, [160.0, VALLEY_GROUND_Y - 70.0], 0.0, 1.0, None);
    put(&mut objects, pot, 0, [215.0, VALLEY_GROUND_Y - 56.0], 0.0, 1.0, None);

    // Mid-road Twin Archway of the Wind
    put(&mut objects, arch, 0, [1130.0, VALLEY_GROUND_Y - 76.0], 0.0, 1.0, None);
    put(&mut objects, arch, 0, [1230.0, VALLEY_GROUND_Y - 76.0], 0.0, 1.0, None);

    // Hilltop Tuscan farmhouse & courtyard well in the mid-background
    put(&mut objects, villa, 1, [1790.0, VALLEY_GROUND_Y - 115.0], 0.0, 1.0, None);
    put(&mut objects, well, 0, [1915.0, VALLEY_GROUND_Y - 68.0], 0.0, 1.0, None);
    put(&mut objects, villa, 0, [2590.0, VALLEY_GROUND_Y - 120.0], 0.0, 1.0, None);

    // Scenic benches and terracotta flower pots along the backdrop stone wall
    for &(x, p) in &[(560.0, 0), (1440.0, 1), (2280.0, 0), (2470.0, 1)] {
        put(&mut objects, bench, 0, [x, VALLEY_GROUND_Y - 60.0], 0.0, 1.0, None);
        put(&mut objects, pot, p, [x - 42.0, VALLEY_GROUND_Y - 56.0], 0.0, 1.0, None);
        put(&mut objects, pot, (p + 1) % 2, [x + 42.0, VALLEY_GROUND_Y - 56.0], 0.0, 1.0, None);
    }

    // Vineyard trellises along the hillside behind the stone wall
    for &x in &[420.0, 495.0, 1340.0, 1415.0, 1490.0, 2220.0, 2295.0] {
        put(&mut objects, vine, (x as usize) % 2, [x, VALLEY_GROUND_Y - 135.0], 0.0, 1.0, Some(0.04));
    }

    // Iconic cypress & olive treeline silhouetted against the 2D Tuscan hillside & sky
    let mut x = 110.0;
    let mut k = 0usize;
    while x < VALLEY_W - 80.0 {
        let is_villa_zone = (x - 1790.0).abs() < 85.0 || (x - 2590.0).abs() < 85.0;
        if !is_villa_zone {
            let back_y = VALLEY_GROUND_Y - 105.0 - (k % 3) as f32 * 45.0;
            let tree = if k % 3 == 1 { olive } else { cypress };
            let size = if k % 2 == 0 { 1.3 } else { 1.0 };
            put(&mut objects, tree, k % 2, [x, back_y], rng.f() * TAU, size, Some(0.06));
        }
        // Distant ridge silhouettes higher up on the terraced meadow
        if k % 2 == 0 {
            let far_tree = if k % 4 == 0 { olive } else { cypress };
            put(&mut objects, far_tree, (k + 1) % 2, [x + 45.0, 1085.0 + (k % 3) as f32 * 22.0], rng.f() * TAU, 0.9, Some(0.05));
        }
        x += 128.0;
        k += 1;
    }

    // Friendly Valley NPCs (Sofia, Lorenzo)
    let npcs: Vec<usize> = VALLEY_NPCS
        .iter()
        .map(|n| {
            let idx = objects.len();
            objects.push(Object {
                def: villager,
                paint: n.paint,
                pos: n.pos,
                turn: 0.0,
                alt: 0.0,
                phase: rng.f() * 2.0,
                motion: Motion::Free,
                sway: None,
                flash: 0.0,
                solid: None,
                scale: 1.15,
                ..Object::default()
            });
            idx
        })
        .collect();

    // Subtle grass tufts along the upper verge (never obstructing Ren on the road!)
    for i in 0..42 {
        let gx = 140.0 + i as f32 * 64.0 + rng.f() * 20.0;
        put(&mut objects, grass, i % 2, [gx, VALLEY_GROUND_Y - 68.0], rng.f() * TAU, 0.9, None);
    }

    let mut scene = Scene::new(objects, VALLEY_SIZE, None, Effects::new(&assets.sprites));
    scene.wind = Wind { dir: [1.0, 0.15], strength: 0.35, gust_len: 380.0, gust_speed: 82.0 };
    scene.tiles = Some(build_valley_tiles(&mut rng)?);
    scene.dither = Dither { pattern: Pattern::Fine, steps: 4.0 };
    scene.shadow_edge = 1.0;
    scene.focus = [VALLEY_START_X, VALLEY_CAM_Y];

    // Keep Ren cleanly on the 2D road horizontally (east wall at VALLEY_MAX_X)
    let wall = |pos: [f32; 2], half: [f32; 2]| Collider { pos, shape: Shape::Box { half, rot: [1.0, 0.0] }, z: [0.0, 1000.0], tag: usize::MAX };
    let solid = vec![
        wall([VALLEY_MAX_X + 100.0, VALLEY_GROUND_Y], [100.0, 200.0]),
        wall([40.0, VALLEY_GROUND_Y], [60.0, 200.0]),
    ];

    Ok(BuiltValley { scene, world: World::new(solid), lamps, npcs })
}
