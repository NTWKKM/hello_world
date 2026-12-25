//! Free-roam Tuscany exploration state: walk freely with Ren, switch time of day,
//! discover scenic viewpoints, chat with local villagers, and toggle wrought-iron piazza lamps.

use crate::tuscany::{self, dist, LAMPS, NPCS, START, VIEWPOINTS};
use susuki::app::Keys;
use susuki::assets::Assets;
use susuki::collide::World;
use susuki::effects::Burst;
use susuki::scene::{facing, screen_to_world, Light, Pusher, Scene, Sprite};

const WALK_SPEED: f32 = 82.0;
const RUN_SPEED: f32 = 124.0;
pub const RADIUS: f32 = 6.0;
pub const BODY: [f32; 2] = [0.0, 28.0];
pub const REACH: f32 = 46.0;
const LAMP_SHINE: f32 = 210.0;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TimeMode {
    Morning,
    GoldenHour,
    Sunset,
    Night,
}

impl TimeMode {
    pub fn next(self) -> TimeMode {
        match self {
            TimeMode::Morning => TimeMode::GoldenHour,
            TimeMode::GoldenHour => TimeMode::Sunset,
            TimeMode::Sunset => TimeMode::Night,
            TimeMode::Night => TimeMode::Morning,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            TimeMode::Morning => "MORNING",
            TimeMode::GoldenHour => "GOLDEN HOUR",
            TimeMode::Sunset => "SUNSET",
            TimeMode::Night => "NIGHT",
        }
    }

    pub fn day(self) -> f32 {
        match self {
            TimeMode::Morning => 0.34,
            TimeMode::GoldenHour => 0.68,
            TimeMode::Sunset => 0.76,
            TimeMode::Night => 0.88,
        }
    }

    /// Lamps turn on warmly by default once the sun dips into sunset/night.
    pub fn auto_lamps(self) -> bool {
        matches!(self, TimeMode::Sunset | TimeMode::Night)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Nearby {
    Npc(usize),
    Viewpoint(usize),
    Lamp(usize),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Card {
    Npc(usize),
    Viewpoint(usize),
}

pub struct LampState {
    pub pos: [f32; 2],
    object: usize,
    pub lit: bool,
}

pub struct Game {
    pub world: World,
    pub pos: [f32; 2],
    facing: [f32; 2],
    pub walking: bool,
    pub time_mode: TimeMode,
    pub clock: f32,
    pub lamps: Vec<LampState>,
    pub visited: Vec<bool>,
    pub talked: Vec<bool>,
    pub card: Option<Card>,
    pub day_switches: usize,
    pub lamp_toggles: usize,
    hold_day: Option<f32>,
    ren_sprite: usize,
    ren_sheet: usize,
    ren_anims: [usize; 2], // [idle, walk]
    lamp_defs: [usize; 2],
    spark: Option<usize>,
    npc_objs: Vec<usize>,
    prev_day_key: bool,
    prev_act_key: bool,
}

impl Game {
    pub fn new(assets: &Assets, start_mode: TimeMode, hold_day: Option<f32>) -> Result<(Game, Scene), String> {
        let built = tuscany::build(assets, 27)?;
        let mut scene = built.scene;
        let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}' in hello_world/assets"));
        let ren_sheet = assets.sprites.sheet("ren").ok_or("missing flat sprite sheet 'ren' in hello_world/assets/sprites")?;
        let ren_idle = assets.sprites.sheets[ren_sheet].anim("idle").ok_or("missing 'idle' anim on ren sprite")?;
        let ren_walk = assets.sprites.sheets[ren_sheet].anim("walk").ok_or("missing 'walk' anim on ren sprite")?;
        let lamp_defs = [find("tuscany-lamp")?, find("tuscany-lamp-lit")?];
        let pos = built.world.push_out(START, RADIUS, BODY);
        let ren_sprite = scene.sprites.len();
        scene.sprites.push(Sprite {
            scale: 0.68,
            ..Sprite::new(ren_sheet, ren_idle, pos, facing([0.0, -1.0]))
        });

        let auto_lit = start_mode.auto_lamps();
        let lamps = LAMPS
            .iter()
            .zip(built.lamps)
            .map(|(l, object)| LampState { pos: l.0, object, lit: auto_lit })
            .collect();

        let spark = assets.sprites.sheet("spark");
        let game = Game {
            world: built.world,
            pos,
            facing: [0.0, -1.0],
            walking: false,
            time_mode: start_mode,
            clock: 0.0,
            lamps,
            visited: vec![false; VIEWPOINTS.len()],
            talked: vec![false; NPCS.len()],
            card: None,
            day_switches: 0,
            lamp_toggles: 0,
            hold_day,
            ren_sprite,
            ren_sheet,
            ren_anims: [ren_idle, ren_walk],
            lamp_defs,
            spark,
            npc_objs: built.npcs,
            prev_day_key: false,
            prev_act_key: false,
        };
        game.show(&mut scene);
        scene.update(0.0);
        Ok((game, scene))
    }

    pub fn visited_count(&self) -> usize {
        self.visited.iter().filter(|&&v| v).count()
    }

    pub fn lit_count(&self) -> usize {
        self.lamps.iter().filter(|l| l.lit).count()
    }

    pub fn nearby(&self) -> Option<Nearby> {
        let mut best: Option<(f32, Nearby)> = None;
        let mut offer = |pos: [f32; 2], item: Nearby| {
            let d = dist(pos, self.pos);
            if d <= REACH && best.map_or(true, |(b, _)| d < b) {
                best = Some((d, item));
            }
        };
        for (i, npc) in NPCS.iter().enumerate() {
            offer(npc.pos, Nearby::Npc(i));
        }
        for (i, vp) in VIEWPOINTS.iter().enumerate() {
            offer(vp.pos, Nearby::Viewpoint(i));
        }
        for (i, lamp) in self.lamps.iter().enumerate() {
            offer(lamp.pos, Nearby::Lamp(i));
        }
        best.map(|(_, item)| item)
    }

    pub fn cycle_time(&mut self) {
        self.time_mode = self.time_mode.next();
        self.hold_day = None;
        self.day_switches += 1;
        if self.time_mode.auto_lamps() {
            for l in &mut self.lamps {
                l.lit = true;
            }
        }
    }

    pub fn update(&mut self, scene: &mut Scene, keys: &Keys, cam_angle: f32, dt: f32) {
        self.clock += dt;
        self.walking = false;

        // Edge-triggered Q cycles time of day (Morning -> Golden Hour -> Sunset -> Night)
        let day_key = keys.skills[0];
        if day_key && !self.prev_day_key {
            self.cycle_time();
        }
        self.prev_day_key = day_key;

        // Movement (WASD / arrows, Shift to jog faster)
        let long = (keys.mv[0].powi(2) + keys.mv[1].powi(2)).sqrt();
        if long > 0.1 {
            let d = screen_to_world([keys.mv[0] / long, keys.mv[1] / long], cam_angle);
            let speed = if keys.sprint { RUN_SPEED } else { WALK_SPEED };
            let step = speed * long.min(1.0) * dt;
            self.pos = self.world.move_circle(self.pos, [d[0] * step, d[1] * step], RADIUS, BODY).pos;
            self.facing = d;
            self.walking = true;
        }

        // Auto-dismiss postcard / dialogue when walking far away
        if let Some(card) = self.card {
            let anchor = match card {
                Card::Npc(i) => NPCS[i].pos,
                Card::Viewpoint(i) => VIEWPOINTS[i].pos,
            };
            if dist(anchor, self.pos) > REACH + 28.0 {
                self.card = None;
            }
        }

        // Edge-triggered interact (E / J / Space / F / mouse click)
        let act_key = keys.skills[1] || keys.primary || keys.skills[2] || keys.secondary;
        if act_key && !self.prev_act_key {
            self.interact(scene);
        }
        self.prev_act_key = act_key;

        self.show(scene);
    }

    fn interact(&mut self, scene: &mut Scene) {
        if self.card.is_some() {
            self.card = None;
            return;
        }
        let Some(item) = self.nearby() else { return };
        match item {
            Nearby::Npc(i) => {
                self.talked[i] = true;
                self.card = Some(Card::Npc(i));
                self.face_toward(NPCS[i].pos);
            }
            Nearby::Viewpoint(i) => {
                self.visited[i] = true;
                self.card = Some(Card::Viewpoint(i));
                self.face_toward(VIEWPOINTS[i].pos);
                if let Some(spark) = self.spark {
                    let shape = Burst { speed: [4.0, 20.0], up: [14.0, 38.0], gravity: 10.0, life: [0.5, 1.1], scatter: 6.0, ..scene.effects.preset(spark) };
                    scene.effects.burst_with(spark, VIEWPOINTS[i].pos, 20.0, 10, &shape);
                }
            }
            Nearby::Lamp(i) => {
                let l = &mut self.lamps[i];
                l.lit = !l.lit;
                let pos = l.pos;
                let lit = l.lit;
                self.lamp_toggles += 1;
                self.face_toward(pos);
                if lit {
                    if let Some(spark) = self.spark {
                        let shape = Burst { speed: [4.0, 18.0], up: [14.0, 42.0], gravity: 12.0, life: [0.5, 1.2], scatter: 4.0, ..scene.effects.preset(spark) };
                        scene.effects.burst_with(spark, pos, 28.0, 12, &shape);
                    }
                }
            }
        }
    }

    fn face_toward(&mut self, target: [f32; 2]) {
        let d = dist(target, self.pos).max(0.01);
        self.facing = [(target[0] - self.pos[0]) / d, (target[1] - self.pos[1]) / d];
    }

    fn show(&self, scene: &mut Scene) {
        scene.day = Some(self.hold_day.unwrap_or(self.time_mode.day()));
        scene.day_secs = 0.0;
        let dark = scene.sky().map_or(0.3, |s| s.dark).max(0.18);

        let _ = self.ren_sheet;
        let sp = &mut scene.sprites[self.ren_sprite];
        let next_anim = self.ren_anims[self.walking as usize];
        if sp.anim != next_anim {
            sp.anim = next_anim;
            sp.time = 0.0;
        }
        sp.pos = self.pos;
        sp.turn = facing(self.facing);

        // NPCs subtly turn toward Ren when he stands nearby
        for (i, &obj_idx) in self.npc_objs.iter().enumerate() {
            let np = NPCS[i].pos;
            let d = dist(np, self.pos);
            let look = if d < 96.0 {
                facing([(self.pos[0] - np[0]) / d.max(0.01), (self.pos[1] - np[1]) / d.max(0.01)])
            } else {
                0.0
            };
            scene.objects[obj_idx].turn = look;
        }

        scene.pushers.clear();
        scene.pushers.push(Pusher { pos: self.pos, radius: 24.0, strength: 1.0 });

        // Warm lights for lit wrought-iron Tuscan lamps + gentle halo around Ren at night
        scene.lights.clear();
        scene.lights.push(Light { pos: self.pos, radius: 48.0, colour: [1.0, 0.88, 0.72], strength: 0.45 });
        for (i, l) in self.lamps.iter().enumerate() {
            scene.objects[l.object].def = self.lamp_defs[l.lit as usize];
            if l.lit {
                let flicker = 1.0 + 0.02 * (scene.time * 6.0 + i as f32 * 1.9).sin();
                scene.lights.push(Light { pos: l.pos, radius: LAMP_SHINE * flicker, colour: [1.35, 1.02, 0.62], strength: (0.95 / dark).min(1.6) });
            }
        }
    }
}
