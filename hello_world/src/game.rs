//! Free-roam Tuscany exploration state: walk freely with Ren, switch time of day,
//! discover scenic viewpoints, chat with local villagers, and toggle wrought-iron piazza lamps.

use crate::tuscany::{
    self, dist, EAST_EDGE_TRIGGER_X, EAST_RETURN_POS, EAST_ROAD_HALF_H, EAST_ROAD_Y, LAMPS, NPCS,
    START, VIEWPOINTS, WORLD,
};
use crate::valley::{
    self, VALLEY_CAM_Y, VALLEY_EXIT_WEST_X, VALLEY_GROUND_Y, VALLEY_LAMPS, VALLEY_MAX_X,
    VALLEY_NPCS, VALLEY_START_X, VALLEY_VIEWPOINTS, VALLEY_W,
};
use std::f32::consts::PI;
use susuki::app::Keys;
use susuki::assets::Assets;
use susuki::collide::World;
use susuki::effects::Burst;
use susuki::scene::{facing, screen_to_world, Light, Pusher, Scene, Sprite};

const WALK_SPEED: f32 = 82.0;
const RUN_SPEED: f32 = 124.0;
const SIDE_WALK_SPEED: f32 = 104.0;
const SIDE_RUN_SPEED: f32 = 162.0;
const JUMP_VEL: f32 = 185.0;
const GRAVITY: f32 = 490.0;
const FADE_SPEED: f32 = 3.2;
pub const RADIUS: f32 = 6.0;
pub const BODY: [f32; 2] = [0.0, 28.0];
pub const REACH: f32 = 46.0;
const SIDE_REACH: f32 = 58.0;
const LAMP_SHINE: f32 = 210.0;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ViewMode {
    TopDown,
    SideScroll,
}

impl ViewMode {
    pub fn label(self) -> &'static str {
        match self {
            ViewMode::TopDown => "2.5D TUSCANY",
            ViewMode::SideScroll => "2D VIA DELLA VALLE",
        }
    }
}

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
    Npc(ViewMode, usize),
    Viewpoint(ViewMode, usize),
}

pub struct LampState {
    pub pos: [f32; 2],
    object: usize,
    pub lit: bool,
}

#[derive(Clone, Copy)]
enum Transition {
    FadeOut { to: ViewMode, spawn: [f32; 2] },
    FadeIn,
}

pub struct Game {
    pub tuscany_world: World,
    pub valley_world: World,
    alt_scene: Option<Scene>,
    pub pos: [f32; 2],
    pub cam_pos: [f32; 2],
    pub alt: f32,
    vel_z: f32,
    facing: [f32; 2],
    side_facing_right: bool,
    pub walking: bool,
    pub running: bool,
    pub view_mode: ViewMode,
    pub fade: f32,
    transition: Option<Transition>,
    pub view_toast_timer: f32,
    pub view_switches: usize,
    pub jumps: usize,
    pub time_mode: TimeMode,
    pub clock: f32,
    pub tuscany_lamps: Vec<LampState>,
    pub valley_lamps: Vec<LampState>,
    pub tuscany_visited: Vec<bool>,
    pub valley_visited: Vec<bool>,
    pub tuscany_talked: Vec<bool>,
    pub valley_talked: Vec<bool>,
    pub card: Option<Card>,
    pub day_switches: usize,
    pub lamp_toggles: usize,
    hold_day: Option<f32>,
    tuscany_ren_sprite: usize,
    valley_ren_sprite: usize,
    ren_sheet: usize,
    ren_anims: [usize; 2],      // [idle, walk]
    ren_side_sheet: usize,
    ren_side_anims: [usize; 4], // [idle, walk, run, jump]
    lamp_defs: [usize; 2],
    spark: Option<usize>,
    tuscany_npc_objs: Vec<usize>,
    valley_npc_objs: Vec<usize>,
    prev_day_key: bool,
    prev_act_key: bool,
    prev_jump_key: bool,
}

impl Game {
    pub fn new(assets: &Assets, start_mode: TimeMode, start_view: ViewMode, hold_day: Option<f32>) -> Result<(Game, Scene), String> {
        let built_tuscany = tuscany::build(assets, 27)?;
        let built_valley = valley::build(assets, 91)?;
        let mut t_scene = built_tuscany.scene;
        let mut v_scene = built_valley.scene;

        let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}' in hello_world/assets"));
        let ren_sheet = assets.sprites.sheet("ren").ok_or("missing flat sprite sheet 'ren' in hello_world/assets/sprites")?;
        let ren_idle = assets.sprites.sheets[ren_sheet].anim("idle").ok_or("missing 'idle' anim on ren sprite")?;
        let ren_walk = assets.sprites.sheets[ren_sheet].anim("walk").ok_or("missing 'walk' anim on ren sprite")?;
        let ren_side_sheet = assets.sprites.sheet("ren-side").ok_or("missing flat sprite sheet 'ren-side' in hello_world/assets/sprites")?;
        let side_idle = assets.sprites.sheets[ren_side_sheet].anim("idle").ok_or("missing 'idle' anim on ren-side sprite")?;
        let side_walk = assets.sprites.sheets[ren_side_sheet].anim("walk").ok_or("missing 'walk' anim on ren-side sprite")?;
        let side_run = assets.sprites.sheets[ren_side_sheet].anim("run").ok_or("missing 'run' anim on ren-side sprite")?;
        let side_jump = assets.sprites.sheets[ren_side_sheet].anim("jump").ok_or("missing 'jump' anim on ren-side sprite")?;
        let lamp_defs = [find("tuscany-lamp")?, find("tuscany-lamp-lit")?];

        let t_pos = built_tuscany.world.push_out(START, RADIUS, BODY);
        let v_pos = [VALLEY_START_X, VALLEY_GROUND_Y];

        let tuscany_ren_sprite = t_scene.sprites.len();
        t_scene.sprites.push(Sprite {
            scale: 0.68,
            ..Sprite::new(ren_sheet, ren_idle, t_pos, facing([0.0, -1.0]))
        });

        let valley_ren_sprite = v_scene.sprites.len();
        v_scene.sprites.push(Sprite {
            scale: 0.88,
            ..Sprite::new(ren_side_sheet, side_idle, v_pos, 0.0)
        });

        let auto_lit = start_mode.auto_lamps();
        let tuscany_lamps = LAMPS
            .iter()
            .zip(built_tuscany.lamps)
            .map(|(l, object)| LampState { pos: l.0, object, lit: auto_lit })
            .collect();
        let valley_lamps = VALLEY_LAMPS
            .iter()
            .zip(built_valley.lamps)
            .map(|(l, object)| LampState { pos: l.0, object, lit: auto_lit })
            .collect();

        let (mut active_scene, alt_scene, pos, cam_pos) = match start_view {
            ViewMode::TopDown => (t_scene, v_scene, t_pos, clamp_tuscany_cam(t_pos)),
            ViewMode::SideScroll => (v_scene, t_scene, v_pos, clamp_valley_cam(v_pos[0])),
        };
        active_scene.focus = cam_pos;

        let spark = assets.sprites.sheet("spark");
        let game = Game {
            tuscany_world: built_tuscany.world,
            valley_world: built_valley.world,
            alt_scene: Some(alt_scene),
            pos,
            cam_pos,
            alt: 0.0,
            vel_z: 0.0,
            facing: if start_view == ViewMode::SideScroll { [1.0, 0.0] } else { [0.0, -1.0] },
            side_facing_right: true,
            walking: false,
            running: false,
            view_mode: start_view,
            fade: 0.0,
            transition: None,
            view_toast_timer: 0.0,
            view_switches: 0,
            jumps: 0,
            time_mode: start_mode,
            clock: 0.0,
            tuscany_lamps,
            valley_lamps,
            tuscany_visited: vec![false; VIEWPOINTS.len()],
            valley_visited: vec![false; VALLEY_VIEWPOINTS.len()],
            tuscany_talked: vec![false; NPCS.len()],
            valley_talked: vec![false; VALLEY_NPCS.len()],
            card: None,
            day_switches: 0,
            lamp_toggles: 0,
            hold_day,
            tuscany_ren_sprite,
            valley_ren_sprite,
            ren_sheet,
            ren_anims: [ren_idle, ren_walk],
            ren_side_sheet,
            ren_side_anims: [side_idle, side_walk, side_run, side_jump],
            lamp_defs,
            spark,
            tuscany_npc_objs: built_tuscany.npcs,
            valley_npc_objs: built_valley.npcs,
            prev_day_key: false,
            prev_act_key: false,
            prev_jump_key: false,
        };
        game.show(&mut active_scene);
        active_scene.update(0.0);
        Ok((game, active_scene))
    }

    pub fn active_world(&self) -> &World {
        match self.view_mode {
            ViewMode::TopDown => &self.tuscany_world,
            ViewMode::SideScroll => &self.valley_world,
        }
    }

    pub fn active_lamps(&self) -> &[LampState] {
        match self.view_mode {
            ViewMode::TopDown => &self.tuscany_lamps,
            ViewMode::SideScroll => &self.valley_lamps,
        }
    }

    pub fn active_npcs(&self) -> &'static [tuscany::NpcSpec] {
        match self.view_mode {
            ViewMode::TopDown => &NPCS,
            ViewMode::SideScroll => &VALLEY_NPCS,
        }
    }

    pub fn active_viewpoints(&self) -> &'static [tuscany::ViewpointSpec] {
        match self.view_mode {
            ViewMode::TopDown => &VIEWPOINTS,
            ViewMode::SideScroll => &VALLEY_VIEWPOINTS,
        }
    }

    pub fn total_viewpoints(&self) -> usize {
        VIEWPOINTS.len() + VALLEY_VIEWPOINTS.len()
    }

    pub fn tilt(&self) -> f32 {
        match self.view_mode {
            ViewMode::TopDown => 30.0,
            ViewMode::SideScroll => 10.0,
        }
    }

    pub fn camera(&self) -> ([f32; 2], f32) {
        (self.cam_pos, 0.0)
    }

    pub fn focus(&self) -> [f32; 2] {
        self.cam_pos
    }

    pub fn toggle_view(&mut self) {
        if self.transition.is_some() {
            return;
        }
        match self.view_mode {
            ViewMode::TopDown => self.start_transition(ViewMode::SideScroll, [VALLEY_START_X, VALLEY_GROUND_Y]),
            ViewMode::SideScroll => self.start_transition(ViewMode::TopDown, EAST_RETURN_POS),
        }
    }

    fn start_transition(&mut self, to: ViewMode, spawn: [f32; 2]) {
        if self.view_mode == to || self.transition.is_some() {
            return;
        }
        self.card = None;
        self.transition = Some(Transition::FadeOut { to, spawn });
    }

    pub fn visited_count(&self) -> usize {
        self.tuscany_visited.iter().chain(self.valley_visited.iter()).filter(|&&v| v).count()
    }

    pub fn total_lamps(&self) -> usize {
        self.tuscany_lamps.len() + self.valley_lamps.len()
    }

    pub fn lit_count(&self) -> usize {
        self.tuscany_lamps.iter().chain(self.valley_lamps.iter()).filter(|l| l.lit).count()
    }

    pub fn nearby(&self) -> Option<Nearby> {
        let reach = match self.view_mode {
            ViewMode::TopDown => REACH,
            ViewMode::SideScroll => SIDE_REACH,
        };
        let mut best: Option<(f32, Nearby)> = None;
        let mut offer = |pos: [f32; 2], item: Nearby| {
            let d = match self.view_mode {
                ViewMode::TopDown => dist(pos, self.pos),
                ViewMode::SideScroll => (pos[0] - self.pos[0]).abs(),
            };
            if d <= reach && best.map_or(true, |(b, _)| d < b) {
                best = Some((d, item));
            }
        };
        for (i, npc) in self.active_npcs().iter().enumerate() {
            offer(npc.pos, Nearby::Npc(i));
        }
        for (i, vp) in self.active_viewpoints().iter().enumerate() {
            offer(vp.pos, Nearby::Viewpoint(i));
        }
        for (i, lamp) in self.active_lamps().iter().enumerate() {
            offer(lamp.pos, Nearby::Lamp(i));
        }
        best.map(|(_, item)| item)
    }

    pub fn cycle_time(&mut self) {
        self.time_mode = self.time_mode.next();
        self.hold_day = None;
        self.day_switches += 1;
        if self.time_mode.auto_lamps() {
            for l in self.tuscany_lamps.iter_mut().chain(self.valley_lamps.iter_mut()) {
                l.lit = true;
            }
        }
    }

    pub fn update(&mut self, scene: &mut Scene, keys: &Keys, cam_angle: f32, dt: f32) {
        self.clock += dt;
        self.walking = false;
        self.running = false;
        if self.view_toast_timer > 0.0 {
            self.view_toast_timer = (self.view_toast_timer - dt).max(0.0);
        }

        // Edge-triggered Q cycles time of day (Morning -> Golden Hour -> Sunset -> Night)
        let day_key = keys.skills[0];
        if day_key && !self.prev_day_key {
            self.cycle_time();
        }
        self.prev_day_key = day_key;

        // Handle fade-to-black scene swap transition between 2.5D Tuscany and 2D Via della Valle
        if let Some(tr) = self.transition {
            match tr {
                Transition::FadeOut { to, spawn } => {
                    self.fade = (self.fade + FADE_SPEED * dt).min(1.0);
                    if self.fade >= 1.0 {
                        if let Some(alt) = self.alt_scene.as_mut() {
                            std::mem::swap(scene, alt);
                        }
                        self.view_mode = to;
                        self.pos = match to {
                            ViewMode::TopDown => self.tuscany_world.push_out(spawn, RADIUS, BODY),
                            ViewMode::SideScroll => [spawn[0].clamp(VALLEY_EXIT_WEST_X + 20.0, VALLEY_MAX_X), VALLEY_GROUND_Y],
                        };
                        self.alt = 0.0;
                        self.vel_z = 0.0;
                        self.facing = match to {
                            ViewMode::TopDown => [-1.0, 0.0],
                            ViewMode::SideScroll => [1.0, 0.0],
                        };
                        self.side_facing_right = true;
                        self.cam_pos = match to {
                            ViewMode::TopDown => clamp_tuscany_cam(self.pos),
                            ViewMode::SideScroll => clamp_valley_cam(self.pos[0]),
                        };
                        scene.focus = self.cam_pos;
                        self.view_switches += 1;
                        self.view_toast_timer = 2.8;
                        self.transition = Some(Transition::FadeIn);
                    }
                    self.show(scene);
                    return;
                }
                Transition::FadeIn => {
                    self.fade = (self.fade - FADE_SPEED * dt).max(0.0);
                    if self.fade <= 0.0 {
                        self.transition = None;
                    }
                }
            }
        }

        match self.view_mode {
            ViewMode::TopDown => {
                let long = (keys.mv[0].powi(2) + keys.mv[1].powi(2)).sqrt();
                if long > 0.1 {
                    let d = screen_to_world([keys.mv[0] / long, keys.mv[1] / long], cam_angle);
                    let speed = if keys.sprint { RUN_SPEED } else { WALK_SPEED };
                    let step = speed * long.min(1.0) * dt;
                    self.pos = self.tuscany_world.move_circle(self.pos, [d[0] * step, d[1] * step], RADIUS, BODY).pos;
                    self.facing = d;
                    self.walking = true;
                    self.running = keys.sprint;
                }
                let target_cam = clamp_tuscany_cam(self.pos);
                let k = (8.0 * dt).min(1.0);
                self.cam_pos[0] += (target_cam[0] - self.cam_pos[0]) * k;
                self.cam_pos[1] += (target_cam[1] - self.cam_pos[1]) * k;

                // Walk to the eastern map edge archway -> enter brand-new 2D Via della Valle!
                if self.pos[0] >= EAST_EDGE_TRIGGER_X && (self.pos[1] - EAST_ROAD_Y).abs() <= EAST_ROAD_HALF_H {
                    self.start_transition(ViewMode::SideScroll, [VALLEY_START_X, VALLEY_GROUND_Y]);
                }
            }
            ViewMode::SideScroll => {
                let dx_in = keys.mv[0];
                if dx_in.abs() > 0.1 {
                    let speed = if keys.sprint { SIDE_RUN_SPEED } else { SIDE_WALK_SPEED };
                    let dx = dx_in.clamp(-1.0, 1.0) * speed * dt;
                    self.pos = self.valley_world.move_circle(self.pos, [dx, 0.0], RADIUS, BODY).pos;
                    self.pos[1] = VALLEY_GROUND_Y;
                    self.side_facing_right = dx_in > 0.0;
                    self.facing = [if self.side_facing_right { 1.0 } else { -1.0 }, 0.0];
                    self.walking = true;
                    self.running = keys.sprint;
                }

                // Jump (Space without Shift, or W / Up)
                let jump_key = (keys.secondary && !keys.sprint) || keys.mv[1] < -0.5;
                if jump_key && !self.prev_jump_key && self.alt <= 0.5 {
                    self.vel_z = JUMP_VEL;
                    self.jumps += 1;
                }
                self.prev_jump_key = jump_key;

                if self.alt > 0.0 || self.vel_z > 0.0 {
                    self.vel_z -= GRAVITY * dt;
                    self.alt = (self.alt + self.vel_z * dt).max(0.0);
                    if self.alt == 0.0 {
                        self.vel_z = 0.0;
                    }
                }

                let target_cam = clamp_valley_cam(self.pos[0]);
                let k = (9.0 * dt).min(1.0);
                self.cam_pos[0] += (target_cam[0] - self.cam_pos[0]) * k;
                self.cam_pos[1] = VALLEY_CAM_Y;

                // Walk west past the return archway -> return to 2.5D Tuscany!
                if self.pos[0] <= VALLEY_EXIT_WEST_X {
                    self.start_transition(ViewMode::TopDown, EAST_RETURN_POS);
                }
            }
        }

        // Auto-dismiss postcard / dialogue when walking far away
        if let Some(card) = self.card {
            let anchor = match card {
                Card::Npc(ViewMode::TopDown, i) => NPCS[i].pos,
                Card::Npc(ViewMode::SideScroll, i) => VALLEY_NPCS[i].pos,
                Card::Viewpoint(ViewMode::TopDown, i) => VIEWPOINTS[i].pos,
                Card::Viewpoint(ViewMode::SideScroll, i) => VALLEY_VIEWPOINTS[i].pos,
            };
            let away = match self.view_mode {
                ViewMode::TopDown => dist(anchor, self.pos) > REACH + 28.0,
                ViewMode::SideScroll => (anchor[0] - self.pos[0]).abs() > SIDE_REACH + 36.0,
            };
            if away {
                self.card = None;
            }
        }

        // Edge-triggered interact (E / J / F / Click; Space also interacts in 2.5D, reserved for Jump in 2D)
        let act_key = keys.skills[1] || keys.primary || keys.skills[2] || (self.view_mode == ViewMode::TopDown && keys.secondary);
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
        let mode = self.view_mode;
        match item {
            Nearby::Npc(i) => {
                let target = self.active_npcs()[i].pos;
                match mode {
                    ViewMode::TopDown => self.tuscany_talked[i] = true,
                    ViewMode::SideScroll => self.valley_talked[i] = true,
                }
                self.card = Some(Card::Npc(mode, i));
                self.face_toward(target);
            }
            Nearby::Viewpoint(i) => {
                let target = self.active_viewpoints()[i].pos;
                match mode {
                    ViewMode::TopDown => self.tuscany_visited[i] = true,
                    ViewMode::SideScroll => self.valley_visited[i] = true,
                }
                self.card = Some(Card::Viewpoint(mode, i));
                self.face_toward(target);
                if let Some(spark) = self.spark {
                    let shape = Burst { speed: [4.0, 20.0], up: [14.0, 38.0], gravity: 10.0, life: [0.5, 1.1], scatter: 6.0, ..scene.effects.preset(spark) };
                    scene.effects.burst_with(spark, target, 20.0, 10, &shape);
                }
            }
            Nearby::Lamp(i) => {
                let l = match mode {
                    ViewMode::TopDown => &mut self.tuscany_lamps[i],
                    ViewMode::SideScroll => &mut self.valley_lamps[i],
                };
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
        if self.view_mode == ViewMode::SideScroll {
            if (target[0] - self.pos[0]).abs() > 2.0 {
                self.side_facing_right = target[0] >= self.pos[0];
            }
            return;
        }
        let d = dist(target, self.pos).max(0.01);
        self.facing = [(target[0] - self.pos[0]) / d, (target[1] - self.pos[1]) / d];
    }

    fn show(&self, scene: &mut Scene) {
        scene.day = Some(self.hold_day.unwrap_or(self.time_mode.day()));
        scene.day_secs = 0.0;
        let dark = scene.sky().map_or(0.3, |s| s.dark).max(0.18);

        match self.view_mode {
            ViewMode::TopDown => {
                let sp = &mut scene.sprites[self.tuscany_ren_sprite];
                let next_anim = self.ren_anims[self.walking as usize];
                if sp.sheet != self.ren_sheet || sp.anim != next_anim {
                    sp.sheet = self.ren_sheet;
                    sp.anim = next_anim;
                    sp.time = 0.0;
                }
                sp.scale = 0.68;
                sp.pos = self.pos;
                sp.alt = 0.0;
                sp.turn = facing(self.facing);
            }
            ViewMode::SideScroll => {
                let sp = &mut scene.sprites[self.valley_ren_sprite];
                let next_anim = if self.alt > 1.5 {
                    self.ren_side_anims[3] // jump
                } else if self.walking && self.running {
                    self.ren_side_anims[2] // run
                } else if self.walking {
                    self.ren_side_anims[1] // walk
                } else {
                    self.ren_side_anims[0] // idle
                };
                if sp.sheet != self.ren_side_sheet || sp.anim != next_anim {
                    sp.sheet = self.ren_side_sheet;
                    sp.anim = next_anim;
                    sp.time = 0.0;
                }
                sp.scale = 0.88;
                sp.pos = self.pos;
                sp.alt = self.alt;
                sp.turn = if self.side_facing_right { 0.0 } else { PI };
            }
        }

        // NPCs subtly turn toward Ren when he stands nearby
        let (npc_specs, npc_objs) = match self.view_mode {
            ViewMode::TopDown => (&NPCS[..], &self.tuscany_npc_objs),
            ViewMode::SideScroll => (&VALLEY_NPCS[..], &self.valley_npc_objs),
        };
        for (i, &obj_idx) in npc_objs.iter().enumerate() {
            let np = npc_specs[i].pos;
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

        // Warm lights for lit wrought-iron lamps + gentle halo around Ren
        scene.lights.clear();
        scene.lights.push(Light { pos: self.pos, radius: 52.0, colour: [1.0, 0.88, 0.72], strength: 0.45 });
        for (i, l) in self.active_lamps().iter().enumerate() {
            scene.objects[l.object].def = self.lamp_defs[l.lit as usize];
            if l.lit {
                let flicker = 1.0 + 0.02 * (scene.time * 6.0 + i as f32 * 1.9).sin();
                scene.lights.push(Light { pos: l.pos, radius: LAMP_SHINE * flicker, colour: [1.35, 1.02, 0.62], strength: (0.95 / dark).min(1.6) });
            }
        }
    }
}

fn clamp_tuscany_cam(pos: [f32; 2]) -> [f32; 2] {
    [pos[0].clamp(320.0, WORLD - 320.0), pos[1].clamp(360.0, WORLD - 360.0)]
}

fn clamp_valley_cam(x: f32) -> [f32; 2] {
    [x.clamp(320.0, VALLEY_W - 320.0), VALLEY_CAM_Y]
}
