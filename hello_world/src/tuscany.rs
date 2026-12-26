//! Builds the 16-bit Tuscany hillside village: cobblestone piazza, Villa del Sole, cypress lane,
//! olive grove, Chianti vineyard, travertine fountain, courtyard well, wrought-iron lamps, and NPCs.

use crate::cellar::{CELLAR_GROUND_Y, CELLAR_START_X};
use crate::valley::{VALLEY_GROUND_Y, VALLEY_START_X};
use crate::world::{Exit, SignSpec, Zone};
use std::f32::consts::TAU;
use std::path::Path;
use susuki::assets::Assets;
use susuki::collide::{Collider, Shape, World};
use susuki::effects::Effects;
use susuki::scene::{vnoise, Dither, Motion, Object, Pattern, Rng, Scene, Sprite, Wind};
use susuki::tiles::{Tile, TileMap, TileSheet};

pub const WORLD: f32 = 1440.0;
pub const WORLD_SIZE: [f32; 2] = [WORLD, WORLD];
/// Inner walkable margin kept inside the surrounding cypress & olive hills.
const BORDER: f32 = 112.0;

/// Center of the cobblestone piazza.
pub const PIAZZA: [f32; 2] = [720.0, 720.0];
/// Where Ren begins his walk: on the sunlit cypress gravel avenue looking north toward the fountain and villa.
pub const START: [f32; 2] = [720.0, 990.0];
/// Eastern map edge of 2.5D Tuscany: walking past this X along the vineyard road transitions
/// into the brand-new 2D side-scrolling scene ("Via della Valle").
pub const EAST_EDGE_TRIGGER_X: f32 = 1312.0;
pub const EAST_ROAD_Y: f32 = 716.0;
pub const EAST_ROAD_HALF_H: f32 = 46.0;
pub const EAST_RETURN_POS: [f32; 2] = [1252.0, EAST_ROAD_Y];

pub const TUSCANY_EXITS: [Exit; 2] = [
    Exit {
        pos: [1318.0, EAST_ROAD_Y],
        half: [22.0, EAST_ROAD_HALF_H],
        label: "Via della Valle (2D) ->",
        to: Zone::Valley,
        spawn: [VALLEY_START_X, VALLEY_GROUND_Y],
        facing: [1.0, 0.0],
    },
    Exit {
        pos: [942.0, 466.0],
        half: [28.0, 18.0],
        label: "^ Old Cellar (2D)",
        to: Zone::Cellar,
        spawn: [CELLAR_START_X, CELLAR_GROUND_Y],
        facing: [1.0, 0.0],
    },
];

pub const TUSCANY_SIGNS: [SignSpec; 2] = [
    SignSpec {
        pos: [876.0, 742.0],
        title: "East Road Sign",
        text: "East: Via della Valle (2D) -> Belvedere Coast (2.5D)",
    },
    SignSpec {
        pos: [882.0, 492.0],
        title: "Cellar Arch Sign",
        text: "North Arch: Old Aqueduct & Wine Cellar (2D shortcut to Coast)",
    },
];

/// Ground tile indices on `hello_world/assets/tiles/ground.png` (16x16 px, 4x5 grid).
const TILE_COBBLE: u16 = 1;
const TILE_COBBLE_WORN: u16 = 2;
const TILE_COBBLE_EDGE: u16 = 3;
const TILE_COBBLE_CORNER: u16 = 4;
const TILE_GRAVEL: u16 = 5;
const TILE_GRAVEL_EDGE: u16 = 6;
const TILE_TERRACOTTA: u16 = 8;
const TILE_FURROW: u16 = 9;
const TILE_PATIO_EDGE: u16 = 10;
const TILE_FLOWERS: u16 = 11;
const TILE_STEPS: u16 = 12;
const TILE_MEDALLION: u16 = 13;
const TILE_MOSS_COBBLE: u16 = 14;
const TILE_DRAIN: u16 = 15;
const TILE_GRASS: u16 = 16;
const TILE_FURROW_EDGE: u16 = 17;
const TILE_FURROW_HORIZ: u16 = 18;
const TILE_LAVENDER: u16 = 19;
const TILE_CELLAR_STAIR: u16 = 20;

pub struct ViewpointSpec {
    pub title: &'static str,
    pub note: &'static str,
    pub pos: [f32; 2],
}

pub const VIEWPOINTS: [ViewpointSpec; 6] = [
    ViewpointSpec {
        title: "Piazza della Fonte",
        note: "Warm travertine stones circle the singing fountain. Morning bread drifts from the villa north.",
        pos: [720.0, 780.0],
    },
    ViewpointSpec {
        title: "Villa del Sole",
        note: "Ochre stucco glows under terracotta barrel tiles, sage shutters thrown open to the valley breeze.",
        pos: [720.0, 498.0],
    },
    ViewpointSpec {
        title: "Cypress Avenue",
        note: "Slender Italian cypresses frame the dusty limestone lane and cast long golden shadows.",
        pos: [720.0, 1080.0],
    },
    ViewpointSpec {
        title: "Olive Grove",
        note: "Ancient silver-green olive boughs rustle quietly over patches of poppies and warm grass.",
        pos: [370.0, 690.0],
    },
    ViewpointSpec {
        title: "Chianti Vineyard",
        note: "Rows of wooden trellises sag with deep purple grapes ripening on sunlit sienna soil.",
        pos: [1085.0, 716.0],
    },
    ViewpointSpec {
        title: "Old Courtyard Well",
        note: "Cool well water sits beside the stone arch stair descending into the Old Aqueduct & Wine Cellar.",
        pos: [1004.0, 520.0],
    },
];

pub struct NpcSpec {
    pub name: &'static str,
    pub role: &'static str,
    pub line: &'static str,
    pub pos: [f32; 2],
}

pub const NPCS: [NpcSpec; 3] = [
    NpcSpec {
        name: "Marco",
        role: "Painter",
        line: "Wait until golden hour hits the terracotta roof - press Q to shift the sky and watch the shadows.",
        pos: [615.0, 745.0],
    },
    NpcSpec {
        name: "Lucia",
        role: "Baker",
        line: "Buongiorno, Ren! The piazza lamps wake at dusk, or tap E beside any iron post to light it yourself.",
        pos: [668.0, 505.0],
    },
    NpcSpec {
        name: "Matteo",
        role: "Vintner",
        line: "Walk east to reach Via della Valle (2D), or head north by the well to explore the Old Wine Cellar!",
        pos: [1035.0, 704.0],
    },
];

/// Eight wrought-iron piazza & lane lamps (position, metal paint: 0 iron, 1 bronze).
pub const LAMPS: [([f32; 2], usize); 8] = [
    ([632.0, 628.0], 0),
    ([808.0, 628.0], 0),
    ([632.0, 812.0], 0),
    ([808.0, 812.0], 0),
    ([668.0, 960.0], 1),
    ([772.0, 960.0], 1),
    ([622.0, 488.0], 1),
    ([818.0, 488.0], 1),
];

pub fn dist(a: [f32; 2], b: [f32; 2]) -> f32 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt()
}

fn fill_rect(map: &mut TileMap, x0: u32, y0: u32, x1: u32, y1: u32, tile: Tile) {
    for y in y0..=y1 {
        for x in x0..=x1 {
            map.set(x, y, tile);
        }
    }
}

fn build_tiles(rng: &mut Rng) -> Result<TileMap, String> {
    let sheet = TileSheet::load(Path::new("hello_world/assets/tiles/ground.png"), 16)?;
    let mut map = TileMap::covering(sheet, WORLD_SIZE);
    let cells = (WORLD / 16.0) as u32; // 90 x 90

    // Base sunlit Tuscan sage-olive meadow grass across the entire hillside (zero dark void!)
    for y in 0..cells {
        for x in 0..cells {
            let pick = rng.f();
            let t = if pick < 0.12 {
                TILE_FLOWERS
            } else if pick < 0.20 {
                TILE_LAVENDER
            } else {
                TILE_GRASS
            };
            map.set(x, y, Tile::new(t).turned(rng.below(4) as u8));
        }
    }

    // Cypress gravel lane (x = 43..47, y = 55..82)
    fill_rect(&mut map, 43, 55, 47, 82, Tile::new(TILE_GRAVEL));
    for y in 55..=82 {
        map.set(42, y, Tile::new(TILE_GRAVEL_EDGE).turned(3));
        map.set(48, y, Tile::new(TILE_GRAVEL_EDGE).turned(1));
    }

    // West olive grove stepping stone path
    for (x, y) in [(34, 44), (32, 44), (30, 44), (28, 43), (26, 43), (24, 43), (22, 43)] {
        map.set(x, y, Tile::new(TILE_STEPS).turned(rng.below(4) as u8));
    }

    // East vineyard tilled soil & gravel walkways with soft blended edge tiles (continuous road through center)
    fill_rect(&mut map, 60, 34, 80, 56, Tile::new(TILE_FURROW));
    fill_rect(&mut map, 55, 43, 59, 46, Tile::new(TILE_GRAVEL));
    fill_rect(&mut map, 60, 44, 89, 45, Tile::new(TILE_GRAVEL));
    map.set(60, 43, Tile::new(TILE_FURROW_EDGE));
    map.set(60, 46, Tile::new(TILE_FURROW_EDGE));
    for x in 61..=80 {
        map.set(x, 43, Tile::new(TILE_FURROW_HORIZ));
        map.set(x, 46, Tile::new(TILE_FURROW_HORIZ).turned(2));
    }

    // Main cobblestone piazza (x = 35..55, y = 35..55 => px 560..880)
    for y in 36..=54 {
        for x in 36..=54 {
            let pick = rng.f();
            let t = if pick < 0.14 {
                TILE_COBBLE_WORN
            } else if pick < 0.22 {
                TILE_MOSS_COBBLE
            } else {
                TILE_COBBLE
            };
            map.set(x, y, Tile::new(t));
        }
    }
    // Rounded curb border around piazza
    for x in 36..=54 {
        map.set(x, 35, Tile::new(TILE_COBBLE_EDGE));
        if x < 43 || x > 47 {
            map.set(x, 55, Tile::new(TILE_COBBLE_EDGE).turned(2));
        }
    }
    for y in 36..=54 {
        map.set(35, y, Tile::new(TILE_COBBLE_EDGE).turned(3));
        if y < 43 || y > 46 {
            map.set(55, y, Tile::new(TILE_COBBLE_EDGE).turned(1));
        }
    }
    map.set(35, 35, Tile::new(TILE_COBBLE_CORNER));
    map.set(55, 35, Tile::new(TILE_COBBLE_CORNER).turned(1));
    map.set(55, 55, Tile::new(TILE_COBBLE_CORNER).turned(2));
    map.set(35, 55, Tile::new(TILE_COBBLE_CORNER).turned(3));

    // Terracotta inlaid compass ring around the central fountain (45, 45)
    for (x, y) in [(43, 45), (47, 45), (45, 43), (45, 47)] {
        map.set(x, y, Tile::new(TILE_MEDALLION));
    }
    map.set(42, 48, Tile::new(TILE_DRAIN));
    map.set(48, 42, Tile::new(TILE_DRAIN));

    // Terracotta villa patio north of piazza (x = 38..52, y = 26..34)
    fill_rect(&mut map, 38, 27, 52, 34, Tile::new(TILE_TERRACOTTA));
    for x in 38..=52 {
        map.set(x, 26, Tile::new(TILE_PATIO_EDGE));
    }
    // Connecting cobble walkway to well terrace & cellar stair entrance
    fill_rect(&mut map, 53, 30, 62, 34, Tile::new(TILE_COBBLE));
    fill_rect(&mut map, 58, 28, 60, 29, Tile::new(TILE_CELLAR_STAIR));
    map.set(61, 32, Tile::new(TILE_MEDALLION));

    Ok(map)
}

pub struct BuiltWorld {
    pub scene: Scene,
    pub world: World,
    pub lamps: Vec<usize>,
}

pub fn build(assets: &Assets, seed: u64) -> Result<BuiltWorld, String> {
    let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}' in hello_world/assets (re-run export.js)"));
    let find_sp = |id: &str| assets.sprites.sheet(id).ok_or_else(|| format!("missing sprite '{id}' in hello_world/assets/sprites"));
    let villa = find("villa")?;
    let arch = find("arch-wall")?;
    let cypress = find("cypress")?;
    let olive = find("olive")?;
    let vine = find("vine")?;
    let fountain = find("fountain")?;
    let lamp_off = find("tuscany-lamp")?;
    let pot = find("pot")?;
    let bench = find("bench")?;
    let well = find("well")?;

    let sp_cafe = find_sp("prop-cafe-table")?;
    let sp_cart = find_sp("prop-flower-cart")?;
    let sp_barrels = find_sp("prop-barrel-stack")?;
    let sp_sign = find_sp("prop-signpost")?;
    let sp_wild = find_sp("prop-wildflowers")?;
    let sp_marco = find_sp("npc-marco")?;
    let sp_lucia = find_sp("npc-lucia")?;
    let sp_matteo = find_sp("npc-matteo")?;

    let mut rng = Rng(seed.max(1));
    let mut objects: Vec<Object> = Vec::new();
    let mut sprites: Vec<Sprite> = Vec::new();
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
            scale: 1.0,
            ..Object::default()
        });
        idx
    };

    // Lamps first so game.rs has stable indices to swap lit/unlit defs cleanly.
    let lamps: Vec<usize> = LAMPS.iter().map(|&(pos, paint)| put(&mut objects, lamp_off, paint, pos, 0.0, 1.0, None)).collect();

    // Central piazza fountain
    put(&mut objects, fountain, 0, PIAZZA, 0.0, 1.0, None);

    // Main Villa del Sole (north of piazza) & secondary cream-rose Tuscan farmhouse (northwest)
    put(&mut objects, villa, 0, [720.0, 412.0], 0.0, 1.0, None);
    put(&mut objects, villa, 1, [430.0, 400.0], 0.0, 1.0, None);

    // Courtyard arch wall (entrance to Old Aqueduct Cellar) & rustic stone well on the NE terrace
    put(&mut objects, arch, 0, [942.0, 445.0], 0.0, 1.0, None);
    put(&mut objects, well, 0, [1004.0, 502.0], 0.0, 1.0, None);

    // Southern entrance arch framing the cypress avenue
    put(&mut objects, arch, 0, [676.0, 1185.0], 0.0, 1.0, None);
    put(&mut objects, arch, 0, [764.0, 1185.0], 0.0, 1.0, None);

    // Eastern map-edge archway marking the road out to 2D Via della Valle
    put(&mut objects, arch, 0, [1306.0, 672.0], 0.0, 1.0, None);
    put(&mut objects, pot, 0, [1274.0, 686.0], 0.0, 1.0, None);
    put(&mut objects, pot, 1, [1274.0, 748.0], 0.0, 1.0, None);

    // Piazza stone benches & terracotta flower pots
    for &(pos, turn) in &[([615.0, 680.0], 0.0), ([825.0, 680.0], 0.0), ([720.0, 622.0], 0.0)] {
        put(&mut objects, bench, 0, pos, turn, 1.0, None);
    }
    for (i, &pos) in [
        [682.0, 466.0],
        [758.0, 466.0],
        [600.0, 560.0],
        [840.0, 560.0],
        [668.0, 868.0],
        [772.0, 868.0],
        [392.0, 456.0],
        [468.0, 456.0],
        [924.0, 470.0],
        [976.0, 470.0],
    ]
    .iter()
    .enumerate()
    {
        put(&mut objects, pot, i % 2, pos, 0.0, 1.0, None);
    }

    // Iconic Cypress Avenue framing the south gravel lane (wide enough to showcase piazza & fountain!)
    for row in 0..6 {
        let y = 928.0 + row as f32 * 56.0;
        let paint = row % 2;
        put(&mut objects, cypress, paint, [618.0, y], rng.f() * TAU, 1.3, Some(0.06));
        put(&mut objects, cypress, (paint + 1) % 2, [822.0, y], rng.f() * TAU, 1.3, Some(0.06));
    }

    // Chianti Vineyard trellis rows on the east hillside
    for row in 0..3 {
        let y = 590.0 + row as f32 * 64.0;
        for col in 0..4 {
            let x = 1005.0 + col as f32 * 70.0;
            put(&mut objects, vine, (row + col) % 2, [x, y], 0.0, 1.0, Some(0.04));
        }
    }
    for row in 0..2 {
        let y = 838.0 + row as f32 * 64.0;
        for col in 0..4 {
            let x = 1005.0 + col as f32 * 70.0;
            put(&mut objects, vine, (row + col + 1) % 2, [x, y], 0.0, 1.0, Some(0.04));
        }
    }

    // Silvery-green Olive Grove on the west terrace
    let olive_spots = [
        [240.0, 560.0],
        [340.0, 540.0],
        [455.0, 580.0],
        [210.0, 680.0],
        [315.0, 660.0],
        [430.0, 705.0],
        [245.0, 815.0],
        [365.0, 800.0],
        [475.0, 845.0],
        [310.0, 930.0],
        [435.0, 965.0],
    ];
    for (i, &pos) in olive_spots.iter().enumerate() {
        put(&mut objects, olive, i % 2, pos, rng.f() * TAU, if i % 3 == 0 { 1.3 } else { 1.0 }, Some(0.07));
    }

    // Scenic cypress & olive border framing the hilltop edge
    for k in 0..24 {
        let along = 85.0 + k as f32 * 56.0;
        let pick_top = k % 3 == 0;
        put(&mut objects, if pick_top { olive } else { cypress }, k % 2, [along, 90.0 + (rng.f() - 0.5) * 32.0], rng.f() * TAU, 1.3, Some(0.06));
        put(&mut objects, if k % 4 == 0 { olive } else { cypress }, (k + 1) % 2, [along, WORLD - 90.0 + (rng.f() - 0.5) * 28.0], rng.f() * TAU, 1.3, Some(0.06));
        put(&mut objects, if k % 3 == 1 { olive } else { cypress }, k % 2, [82.0 + (rng.f() - 0.5) * 28.0, along], rng.f() * TAU, 1.3, Some(0.06));
        // Leave an open road gateway along the eastern edge (y = 660..772) into 2D Via della Valle
        if (along - EAST_ROAD_Y).abs() > 58.0 {
            put(&mut objects, if k % 3 == 2 { olive } else { cypress }, (k + 1) % 2, [WORLD - 82.0 + (rng.f() - 0.5) * 28.0, along], rng.f() * TAU, 1.3, Some(0.06));
        }
    }

    // Friendly Tuscan flat pixel-art NPCs (Marco, Lucia, Matteo) matching Ren's style!
    sprites.push(Sprite { scale: 0.90, time: rng.f(), ..Sprite::new(sp_marco, 0, NPCS[0].pos, 0.0) });
    sprites.push(Sprite { scale: 0.90, time: rng.f(), ..Sprite::new(sp_lucia, 0, NPCS[1].pos, 0.0) });
    sprites.push(Sprite { scale: 0.90, time: rng.f(), ..Sprite::new(sp_matteo, 0, NPCS[2].pos, 0.0) });

    // Cohesive Nano Banana flat props enriching Piazza della Fonte & vineyard (clear of cypresses!)
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_cafe, 0, [602.0, 622.0], 0.0) });
    sprites.push(Sprite { scale: 0.92, ..Sprite::new(sp_cafe, 0, [836.0, 622.0], 0.0) });
    sprites.push(Sprite { scale: 0.90, ..Sprite::new(sp_cart, 0, [586.0, 818.0], 0.0) });
    sprites.push(Sprite { scale: 0.90, ..Sprite::new(sp_cart, 0, [854.0, 818.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_barrels, 0, [1055.0, 668.0], 0.0) });
    sprites.push(Sprite { scale: 0.95, ..Sprite::new(sp_barrels, 0, [1195.0, 668.0], 0.0) });
    for s in &TUSCANY_SIGNS {
        sprites.push(Sprite { scale: 0.90, ..Sprite::new(sp_sign, 0, s.pos, 0.0) });
    }

    // Soft swaying meadow wildflowers replacing spiky shared grass tufts!
    let cells = (WORLD / 24.0) as usize;
    for j in 5..cells - 5 {
        for i in 5..cells - 5 {
            let pos = [(i as f32 + rng.f()) * 24.0, (j as f32 + rng.f()) * 24.0];
            let in_piazza = pos[0] > 540.0 && pos[0] < 900.0 && pos[1] > 400.0 && pos[1] < 900.0;
            let in_lane = pos[0] > 655.0 && pos[0] < 785.0 && pos[1] > 860.0 && pos[1] < 1330.0;
            let in_vine = pos[0] > 940.0 && pos[0] < 1310.0 && pos[1] > 520.0 && pos[1] < 920.0;
            let in_well = pos[0] > 850.0 && pos[0] < 1040.0 && pos[1] > 440.0 && pos[1] < 570.0;
            if in_piazza || in_lane || in_vine || in_well {
                continue;
            }
            let drift = vnoise([pos[0] + 51.0, pos[1] + 99.0], 140.0);
            if drift > 0.44 && rng.f() < 0.28 {
                sprites.push(Sprite { scale: 0.95, time: rng.f() * 2.0, ..Sprite::new(sp_wild, 0, pos, 0.0) });
            }
        }
    }

    let mut scene = Scene::new(objects, WORLD_SIZE, None, Effects::new(&assets.sprites));
    scene.sprites = sprites;
    scene.wind = Wind { dir: [1.0, 0.3], strength: 0.35, gust_len: 360.0, gust_speed: 75.0 };
    scene.tiles = Some(build_tiles(&mut rng)?);
    scene.dither = Dither { pattern: Pattern::Fine, steps: 4.0 };
    scene.shadow_edge = 1.0;
    scene.focus = START;

    // Solid footprints for villas, fountain, well, courtyard arch pillars, and perimeter bounds
    let mut solid = World::from_scene(assets, &scene, 1.0).colliders;
    let wall = |pos: [f32; 2], half: [f32; 2]| Collider { pos, shape: Shape::Box { half, rot: [1.0, 0.0] }, z: [0.0, 1000.0], tag: usize::MAX };
    let round = |pos: [f32; 2], r: f32| Collider { pos, shape: Shape::Circle { r }, z: [0.0, 1000.0], tag: usize::MAX };
    solid.push(wall([720.0, 412.0], [26.0, 17.0])); // Villa del Sole
    solid.push(wall([430.0, 400.0], [26.0, 17.0])); // Farmhouse NW
    solid.push(round(PIAZZA, 16.0)); // Piazza fountain
    solid.push(round([1004.0, 502.0], 9.0)); // Courtyard well
    solid.push(wall([942.0, 445.0], [18.0, 5.0])); // Cellar arch wall
    let h = WORLD * 0.5;
    solid.push(wall([h, BORDER - 100.0], [h + 200.0, 100.0]));
    solid.push(wall([h, WORLD - BORDER + 100.0], [h + 200.0, 100.0]));
    solid.push(wall([BORDER - 100.0, h], [100.0, h]));
    // Split eastern perimeter wall to leave an open road exit (y = 668..764) to 2D Via della Valle
    solid.push(wall([WORLD - BORDER + 100.0, 334.0], [100.0, 334.0]));
    solid.push(wall([WORLD - BORDER + 100.0, 1102.0], [100.0, 338.0]));

    Ok(BuiltWorld { scene, world: World::new(solid), lamps })
}
