//! Four-zone open-world exploration state for Hello World:
//! 2.5D Tuscany Village <-> 2D Via della Valle <-> 2.5D Belvedere Coast <-> 2D Old Aqueduct & Cellar.
//! Features cohesive Nano Banana flat sprites, smooth parallax 2D backdrops, ambient FX,
//! cozy one-way platforming (zero fall damage), viewpoints, NPCs, signposts, and toggleable lamps.

use crate::cellar::{
    self, CELLAR_CAM_Y, CELLAR_EXITS, CELLAR_GROUND_Y, CELLAR_LAMPS, CELLAR_NPCS,
    CELLAR_PLATFORMS, CELLAR_SIGNS, CELLAR_START_X, CELLAR_VIEWPOINTS, CELLAR_W,
};
use crate::coast::{
    self, COAST_EXITS, COAST_H, COAST_LAMPS, COAST_NPCS, COAST_SIGNS, COAST_START,
    COAST_VIEWPOINTS, COAST_W,
};
use crate::tuscany::{
    self, dist, LAMPS, NPCS, START, TUSCANY_EXITS, TUSCANY_SIGNS, VIEWPOINTS, WORLD,
};
use crate::valley::{
    self, VALLEY_CAM_Y, VALLEY_EXITS, VALLEY_GROUND_Y, VALLEY_LAMPS, VALLEY_NPCS,
    VALLEY_PLATFORMS, VALLEY_SIGNS, VALLEY_START_X, VALLEY_VIEWPOINTS, VALLEY_W,
};
use crate::world::{Exit, Platform, SignSpec, Zone};
use std::f32::consts::PI;
use susuki::app::{Frame, Keys};
use susuki::assets::Assets;
use susuki::collide::World;
use susuki::effects::Burst;
use susuki::render::{SpriteInstance, SPRITE_ADDITIVE, SPRITE_GLOW};
use susuki::scene::{facing, screen_to_world, Light, Pusher, Scene, Sprite};

const WALK_SPEED: f32 = 82.0;
const RUN_SPEED: f32 = 124.0;
const SIDE_WALK_SPEED: f32 = 104.0;
const SIDE_RUN_SPEED: f32 = 162.0;
const JUMP_VEL: f32 = 215.0;
const GRAVITY: f32 = 490.0;
const FADE_SPEED: f32 = 3.2;
pub const RADIUS: f32 = 6.0;
pub const BODY: [f32; 2] = [0.0, 28.0];
pub const REACH: f32 = 46.0;
const SIDE_REACH: f32 = 60.0;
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

    pub fn from_day(day: f32) -> TimeMode {
        let d = day.rem_euclid(1.0);
        if !(0.20..0.80).contains(&d) {
            TimeMode::Night
        } else if d < 0.52 {
            TimeMode::Morning
        } else if d < 0.72 {
            TimeMode::GoldenHour
        } else {
            TimeMode::Sunset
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

    fn backdrop_tint(self) -> [u8; 4] {
        match self {
            TimeMode::Morning => [238, 248, 255, 255],
            TimeMode::GoldenHour => [255, 242, 224, 255],
            TimeMode::Sunset => [255, 200, 168, 255],
            TimeMode::Night => [112, 128, 178, 255],
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Nearby {
    Npc(usize),
    Viewpoint(usize),
    Lamp(usize),
    Sign(usize),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Card {
    Npc(Zone, usize),
    Viewpoint(Zone, usize),
    Sign(Zone, usize),
}

#[derive(Clone, Copy)]
enum LampRef {
    Obj(usize),
    Sprite(usize),
}

pub struct LampState {
    pub pos: [f32; 2],
    target: LampRef,
    pub lit: bool,
}

#[derive(Clone, Copy)]
enum Transition {
    FadeOut { to: Zone, spawn: [f32; 2], facing: [f32; 2] },
    FadeIn,
}

pub struct Game {
    worlds: [World; 4],
    alt_scenes: [Option<Scene>; 4],
    pub pos: [f32; 2],
    pub cam_pos: [f32; 2],
    pub alt: f32,
    vel_z: f32,
    pub grounded: bool,
    drop_timer: f32,
    facing: [f32; 2],
    side_facing_right: bool,
    pub walking: bool,
    pub running: bool,
    pub zone: Zone,
    pub fade: f32,
    transition: Option<Transition>,
    pub view_toast_timer: f32,
    pub view_switches: usize,
    pub jumps: usize,
    pub time_mode: TimeMode,
    pub clock: f32,
    pub lamps: [Vec<LampState>; 4],
    pub visited: [Vec<bool>; 4],
    pub talked: [Vec<bool>; 4],
    pub card: Option<Card>,
    pub day_switches: usize,
    pub lamp_toggles: usize,
    hold_day: Option<f32>,
    ren_sprites: [usize; 4],
    ren_sheet: usize,
    ren_anims: [usize; 2],      // [idle, walk]
    ren_side_sheet: usize,
    ren_side_anims: [usize; 4], // [idle, walk, run, jump]
    lamp_defs: [usize; 2],
    lamp_sheets: [usize; 2],
    sconce_sheets: [usize; 2],
    bg_sheets: [Option<usize>; 4],
    fx_halo: Option<usize>,
    fx_firefly: Option<usize>,
    fx_leaf: Option<usize>,
    fx_gull: Option<usize>,
    fx_ripple: Option<usize>,
    spark: Option<usize>,
    boat_sprites: Vec<(usize, [f32; 2])>,
    prev_day_key: bool,
    prev_act_key: bool,
    prev_jump_key: bool,
}

impl Game {
    pub fn new(assets: &Assets, start_mode: TimeMode, start_zone: Zone, hold_day: Option<f32>) -> Result<(Game, Scene), String> {
        let mut built_t = tuscany::build(assets, 27)?;
        let mut built_v = valley::build(assets, 91)?;
        let mut built_b = coast::build(assets, 53)?;
        let mut built_c = cellar::build(assets, 77)?;

        let find = |id: &str| assets.def(id).ok_or_else(|| format!("missing object '{id}'"));
        let find_sp = |id: &str| assets.sprites.sheet(id).ok_or_else(|| format!("missing sprite '{id}'"));

        let ren_sheet = find_sp("ren")?;
        let ren_idle = assets.sprites.sheets[ren_sheet].anim("idle").ok_or("missing 'idle' on ren")?;
        let ren_walk = assets.sprites.sheets[ren_sheet].anim("walk").ok_or("missing 'walk' on ren")?;
        let ren_side_sheet = find_sp("ren-side")?;
        let side_idle = assets.sprites.sheets[ren_side_sheet].anim("idle").ok_or("missing 'idle' on ren-side")?;
        let side_walk = assets.sprites.sheets[ren_side_sheet].anim("walk").ok_or("missing 'walk' on ren-side")?;
        let side_run = assets.sprites.sheets[ren_side_sheet].anim("run").ok_or("missing 'run' on ren-side")?;
        let side_jump = assets.sprites.sheets[ren_side_sheet].anim("jump").ok_or("missing 'jump' on ren-side")?;

        let lamp_defs = [find("tuscany-lamp")?, find("tuscany-lamp-lit")?];
        let lamp_sheets = [find_sp("prop-lamp-off")?, find_sp("prop-lamp-lit")?];
        let sconce_sheets = [find_sp("prop-sconce-off")?, find_sp("prop-sconce-lit")?];

        let t_pos = built_t.world.push_out(START, RADIUS, BODY);
        let v_pos = [VALLEY_START_X, VALLEY_GROUND_Y];
        let b_pos = built_b.world.push_out(COAST_START, RADIUS, BODY);
        let c_pos = [CELLAR_START_X, CELLAR_GROUND_Y];

        let push_ren = |scene: &mut Scene, top_down: bool, pos: [f32; 2], face: [f32; 2]| {
            let idx = scene.sprites.len();
            if top_down {
                scene.sprites.push(Sprite { scale: 0.68, ..Sprite::new(ren_sheet, ren_idle, pos, facing(face)) });
            } else {
                scene.sprites.push(Sprite { scale: 0.88, ..Sprite::new(ren_side_sheet, side_idle, pos, 0.0) });
            }
            idx
        };

        let r_t = push_ren(&mut built_t.scene, true, t_pos, [0.0, -1.0]);
        let r_v = push_ren(&mut built_v.scene, false, v_pos, [1.0, 0.0]);
        let r_b = push_ren(&mut built_b.scene, true, b_pos, [1.0, 0.0]);
        let r_c = push_ren(&mut built_c.scene, false, c_pos, [1.0, 0.0]);

        let effective_mode = hold_day.map(TimeMode::from_day).unwrap_or(start_mode);
        let auto_lit = effective_mode.auto_lamps();

        let lamps = [
            LAMPS.iter().zip(built_t.lamps).map(|(l, obj)| LampState { pos: l.0, target: LampRef::Obj(obj), lit: auto_lit }).collect(),
            VALLEY_LAMPS.iter().zip(built_v.lamp_sprites).map(|(l, sp)| LampState { pos: l.0, target: LampRef::Sprite(sp), lit: auto_lit }).collect(),
            COAST_LAMPS.iter().zip(built_b.lamps).map(|(l, obj)| LampState { pos: l.0, target: LampRef::Obj(obj), lit: auto_lit }).collect(),
            CELLAR_LAMPS.iter().zip(built_c.lamp_sprites).map(|(l, sp)| LampState { pos: l.0, target: LampRef::Sprite(sp), lit: true }).collect(),
        ];

        let mut alt_scenes: [Option<Scene>; 4] = [
            Some(built_t.scene),
            Some(built_v.scene),
            Some(built_b.scene),
            Some(built_c.scene),
        ];
        let mut active_scene = alt_scenes[start_zone.idx()].take().unwrap();
        let pos = match start_zone {
            Zone::Tuscany => t_pos,
            Zone::Valley => v_pos,
            Zone::Coast => b_pos,
            Zone::Cellar => c_pos,
        };
        let cam_pos = clamp_cam(start_zone, pos);
        active_scene.focus = cam_pos;

        let game = Game {
            worlds: [built_t.world, built_v.world, built_b.world, built_c.world],
            alt_scenes,
            pos,
            cam_pos,
            alt: 0.0,
            vel_z: 0.0,
            grounded: true,
            drop_timer: 0.0,
            facing: if start_zone.is_side_scroll() { [1.0, 0.0] } else { [0.0, -1.0] },
            side_facing_right: true,
            walking: false,
            running: false,
            zone: start_zone,
            fade: 0.0,
            transition: None,
            view_toast_timer: 0.0,
            view_switches: 0,
            jumps: 0,
            time_mode: effective_mode,
            clock: 0.0,
            lamps,
            visited: [
                vec![false; VIEWPOINTS.len()],
                vec![false; VALLEY_VIEWPOINTS.len()],
                vec![false; COAST_VIEWPOINTS.len()],
                vec![false; CELLAR_VIEWPOINTS.len()],
            ],
            talked: [
                vec![false; NPCS.len()],
                vec![false; VALLEY_NPCS.len()],
                vec![false; COAST_NPCS.len()],
                vec![false; CELLAR_NPCS.len()],
            ],
            card: None,
            day_switches: 0,
            lamp_toggles: 0,
            hold_day,
            ren_sprites: [r_t, r_v, r_b, r_c],
            ren_sheet,
            ren_anims: [ren_idle, ren_walk],
            ren_side_sheet,
            ren_side_anims: [side_idle, side_walk, side_run, side_jump],
            lamp_defs,
            lamp_sheets,
            sconce_sheets,
            bg_sheets: [
                None,
                assets.sprites.sheet("valley-sky"),
                None,
                assets.sprites.sheet("cellar-bg"),
            ],
            fx_halo: assets.sprites.sheet("fx-halo"),
            fx_firefly: assets.sprites.sheet("fx-firefly"),
            fx_leaf: assets.sprites.sheet("fx-leaf"),
            fx_gull: assets.sprites.sheet("fx-gull"),
            fx_ripple: assets.sprites.sheet("fx-ripple"),
            spark: assets.sprites.sheet("spark"),
            boat_sprites: built_b.boat_sprites,
            prev_day_key: false,
            prev_act_key: false,
            prev_jump_key: false,
        };
        game.show(&mut active_scene);
        active_scene.update(0.0);
        Ok((game, active_scene))
    }

    pub fn active_world(&self) -> &World {
        &self.worlds[self.zone.idx()]
    }

    pub fn active_lamps(&self) -> &[LampState] {
        &self.lamps[self.zone.idx()]
    }

    pub fn active_npcs(&self) -> &'static [tuscany::NpcSpec] {
        npcs_for(self.zone)
    }

    pub fn active_viewpoints(&self) -> &'static [tuscany::ViewpointSpec] {
        vps_for(self.zone)
    }

    pub fn active_exits(&self) -> &'static [Exit] {
        match self.zone {
            Zone::Tuscany => &TUSCANY_EXITS,
            Zone::Valley => &VALLEY_EXITS,
            Zone::Coast => &COAST_EXITS,
            Zone::Cellar => &CELLAR_EXITS,
        }
    }

    pub fn active_signs(&self) -> &'static [SignSpec] {
        signs_for(self.zone)
    }

    pub fn active_platforms(&self) -> &'static [Platform] {
        match self.zone {
            Zone::Tuscany | Zone::Coast => &[],
            Zone::Valley => &VALLEY_PLATFORMS,
            Zone::Cellar => &CELLAR_PLATFORMS,
        }
    }

    pub fn zone_visited_count(&self, z: Zone) -> usize {
        self.visited[z.idx()].iter().filter(|&&v| v).count()
    }

    pub fn zone_total_viewpoints(&self, z: Zone) -> usize {
        self.visited[z.idx()].len()
    }

    pub fn visited_count(&self) -> usize {
        self.visited.iter().flatten().filter(|&&v| v).count()
    }

    pub fn total_viewpoints(&self) -> usize {
        self.visited.iter().map(Vec::len).sum()
    }

    pub fn tilt(&self) -> f32 {
        self.zone.tilt()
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
        let next = self.zone.next();
        let (spawn, face) = match next {
            Zone::Tuscany => (START, [0.0, -1.0]),
            Zone::Valley => ([VALLEY_START_X, VALLEY_GROUND_Y], [1.0, 0.0]),
            Zone::Coast => (COAST_START, [1.0, 0.0]),
            Zone::Cellar => ([CELLAR_START_X, CELLAR_GROUND_Y], [1.0, 0.0]),
        };
        self.start_transition(next, spawn, face);
    }

    fn start_transition(&mut self, to: Zone, spawn: [f32; 2], face: [f32; 2]) {
        if self.zone == to || self.transition.is_some() {
            return;
        }
        self.card = None;
        self.transition = Some(Transition::FadeOut { to, spawn, facing: face });
    }

    pub fn total_lamps(&self) -> usize {
        self.lamps.iter().map(Vec::len).sum()
    }

    pub fn lit_count(&self) -> usize {
        self.lamps.iter().flatten().filter(|l| l.lit).count()
    }

    pub fn nearby(&self) -> Option<Nearby> {
        let reach = if self.zone.is_side_scroll() { SIDE_REACH } else { REACH };
        let mut best: Option<(f32, Nearby)> = None;
        let mut offer = |pos: [f32; 2], item: Nearby| {
            let d = if self.zone.is_side_scroll() {
                (pos[0] - self.pos[0]).abs()
            } else {
                dist(pos, self.pos)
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
        for (i, sign) in self.active_signs().iter().enumerate() {
            offer(sign.pos, Nearby::Sign(i));
        }
        best.map(|(_, item)| item)
    }

    pub fn cycle_time(&mut self) {
        self.time_mode = self.time_mode.next();
        self.hold_day = None;
        self.day_switches += 1;
        if self.time_mode.auto_lamps() {
            for group in &mut self.lamps {
                for l in group {
                    l.lit = true;
                }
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
        if self.drop_timer > 0.0 {
            self.drop_timer = (self.drop_timer - dt).max(0.0);
        }

        let day_key = keys.skills[0];
        if day_key && !self.prev_day_key {
            self.cycle_time();
        }
        self.prev_day_key = day_key;

        if let Some(tr) = self.transition {
            match tr {
                Transition::FadeOut { to, spawn, facing: face } => {
                    self.fade = (self.fade + FADE_SPEED * dt).min(1.0);
                    if self.fade >= 1.0 {
                        if let Some(next_scene) = self.alt_scenes[to.idx()].take() {
                            let old_zone = self.zone;
                            let old_scene = std::mem::replace(scene, next_scene);
                            self.alt_scenes[old_zone.idx()] = Some(old_scene);
                        }
                        self.zone = to;
                        self.pos = if to.is_side_scroll() {
                            [spawn[0], ground_y(to)]
                        } else {
                            self.worlds[to.idx()].push_out(spawn, RADIUS, BODY)
                        };
                        self.alt = 0.0;
                        self.vel_z = 0.0;
                        self.grounded = true;
                        self.drop_timer = 0.0;
                        self.facing = face;
                        self.side_facing_right = face[0] >= 0.0;
                        self.cam_pos = clamp_cam(to, self.pos);
                        scene.focus = self.cam_pos;
                        self.view_switches += 1;
                        self.view_toast_timer = 3.0;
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

        if self.zone.is_side_scroll() {
            let gy = ground_y(self.zone);
            let dx_in = keys.mv[0];
            if dx_in.abs() > 0.1 {
                let speed = if keys.sprint { SIDE_RUN_SPEED } else { SIDE_WALK_SPEED };
                let dx = dx_in.clamp(-1.0, 1.0) * speed * dt;
                self.pos = self.worlds[self.zone.idx()].move_circle(self.pos, [dx, 0.0], RADIUS, BODY).pos;
                self.pos[1] = gy;
                self.side_facing_right = dx_in > 0.0;
                self.facing = [if self.side_facing_right { 1.0 } else { -1.0 }, 0.0];
                self.walking = true;
                self.running = keys.sprint;
            }

            let holding_down = keys.mv[1] > 0.5;
            let jump_key = (keys.secondary && !keys.sprint) || keys.mv[1] < -0.5;
            if jump_key && !self.prev_jump_key && self.grounded {
                if holding_down && self.alt > 0.5 {
                    self.drop_timer = 0.28;
                    self.grounded = false;
                    self.vel_z = -24.0;
                } else {
                    self.vel_z = JUMP_VEL;
                    self.grounded = false;
                    self.jumps += 1;
                }
            }
            self.prev_jump_key = jump_key;

            let support = self.platform_below(self.pos[0], self.alt);
            if self.grounded && self.alt > 0.5 && support.map_or(true, |p| (p - self.alt).abs() > 2.0) {
                self.grounded = false;
            }

            if !self.grounded || self.alt > 0.0 || self.vel_z > 0.0 {
                let prev_alt = self.alt;
                self.vel_z -= GRAVITY * dt;
                let next_alt = (prev_alt + self.vel_z * dt).max(0.0);

                let mut landed_alt: Option<f32> = None;
                if self.vel_z <= 0.0 && self.drop_timer <= 0.0 {
                    for plat in self.active_platforms() {
                        if self.pos[0] >= plat.x0 && self.pos[0] <= plat.x1 && prev_alt >= plat.alt - 2.0 && next_alt <= plat.alt {
                            landed_alt = Some(landed_alt.map_or(plat.alt, |a| a.max(plat.alt)));
                        }
                    }
                }
                if let Some(la) = landed_alt {
                    self.alt = la;
                    self.vel_z = 0.0;
                    self.grounded = true;
                } else if next_alt <= 0.0 {
                    self.alt = 0.0;
                    self.vel_z = 0.0;
                    self.grounded = true;
                } else {
                    self.alt = next_alt;
                }
            }

            let target_cam = clamp_cam(self.zone, self.pos);
            let k = (9.0 * dt).min(1.0);
            self.cam_pos[0] += (target_cam[0] - self.cam_pos[0]) * k;
            self.cam_pos[1] = target_cam[1];
        } else {
            let long = (keys.mv[0].powi(2) + keys.mv[1].powi(2)).sqrt();
            if long > 0.1 {
                let d = screen_to_world([keys.mv[0] / long, keys.mv[1] / long], cam_angle);
                let speed = if keys.sprint { RUN_SPEED } else { WALK_SPEED };
                let step = speed * long.min(1.0) * dt;
                self.pos = self.worlds[self.zone.idx()].move_circle(self.pos, [d[0] * step, d[1] * step], RADIUS, BODY).pos;
                self.facing = d;
                self.walking = true;
                self.running = keys.sprint;
            }
            let target_cam = clamp_cam(self.zone, self.pos);
            let k = (8.0 * dt).min(1.0);
            self.cam_pos[0] += (target_cam[0] - self.cam_pos[0]) * k;
            self.cam_pos[1] += (target_cam[1] - self.cam_pos[1]) * k;
        }

        for ex in self.active_exits() {
            if ex.contains(self.pos) {
                self.start_transition(ex.to, ex.spawn, ex.facing);
                break;
            }
        }

        if let Some(card) = self.card {
            let anchor = match card {
                Card::Npc(z, i) => npcs_for(z)[i].pos,
                Card::Viewpoint(z, i) => vps_for(z)[i].pos,
                Card::Sign(z, i) => signs_for(z)[i].pos,
            };
            let away = if self.zone.is_side_scroll() {
                (anchor[0] - self.pos[0]).abs() > SIDE_REACH + 36.0
            } else {
                dist(anchor, self.pos) > REACH + 28.0
            };
            if away {
                self.card = None;
            }
        }

        let act_key = keys.skills[1] || keys.primary || keys.skills[2] || (!self.zone.is_side_scroll() && keys.secondary);
        if act_key && !self.prev_act_key {
            self.interact(scene);
        }
        self.prev_act_key = act_key;

        self.show(scene);
    }

    fn platform_below(&self, x: f32, alt: f32) -> Option<f32> {
        self.active_platforms()
            .iter()
            .filter(|p| x >= p.x0 && x <= p.x1 && p.alt <= alt + 2.0)
            .map(|p| p.alt)
            .reduce(f32::max)
    }

    fn interact(&mut self, scene: &mut Scene) {
        if self.card.is_some() {
            self.card = None;
            return;
        }
        let Some(item) = self.nearby() else { return };
        let z = self.zone;
        match item {
            Nearby::Npc(i) => {
                let target = self.active_npcs()[i].pos;
                self.talked[z.idx()][i] = true;
                self.card = Some(Card::Npc(z, i));
                self.face_toward(target);
            }
            Nearby::Viewpoint(i) => {
                let target = self.active_viewpoints()[i].pos;
                self.visited[z.idx()][i] = true;
                self.card = Some(Card::Viewpoint(z, i));
                self.face_toward(target);
                if let Some(spark) = self.spark {
                    let shape = Burst { speed: [4.0, 20.0], up: [14.0, 38.0], gravity: 10.0, life: [0.5, 1.1], scatter: 6.0, ..scene.effects.preset(spark) };
                    scene.effects.burst_with(spark, target, 20.0 + self.alt, 10, &shape);
                }
            }
            Nearby::Sign(i) => {
                let target = self.active_signs()[i].pos;
                self.card = Some(Card::Sign(z, i));
                self.face_toward(target);
            }
            Nearby::Lamp(i) => {
                let l = &mut self.lamps[z.idx()][i];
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
        if self.zone.is_side_scroll() {
            if (target[0] - self.pos[0]).abs() > 2.0 {
                self.side_facing_right = target[0] >= self.pos[0];
            }
            return;
        }
        let d = dist(target, self.pos).max(0.01);
        self.facing = [(target[0] - self.pos[0]) / d, (target[1] - self.pos[1]) / d];
    }

    fn show(&self, scene: &mut Scene) {
        let base_day = self.hold_day.unwrap_or(self.time_mode.day());
        scene.day = Some(if self.zone == Zone::Cellar { base_day.max(0.76) } else { base_day });
        scene.day_secs = 0.0;
        let dark = scene.sky().map_or(0.3, |s| s.dark).max(0.18);

        let ren_idx = self.ren_sprites[self.zone.idx()];
        if self.zone.is_side_scroll() {
            let sp = &mut scene.sprites[ren_idx];
            let next_anim = if !self.grounded && self.alt > 1.5 {
                self.ren_side_anims[3]
            } else if self.walking && self.running {
                self.ren_side_anims[2]
            } else if self.walking {
                self.ren_side_anims[1]
            } else {
                self.ren_side_anims[0]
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
        } else {
            let sp = &mut scene.sprites[ren_idx];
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

        if self.zone == Zone::Coast {
            for (i, &(sp_idx, base)) in self.boat_sprites.iter().enumerate() {
                if let Some(sp) = scene.sprites.get_mut(sp_idx) {
                    sp.pos = [base[0], base[1] + (self.clock * 1.4 + i as f32 * 1.9).sin() * 2.5];
                }
            }
        }

        scene.pushers.clear();
        scene.pushers.push(Pusher { pos: self.pos, radius: 24.0, strength: 1.0 });

        scene.lights.clear();
        scene.lights.push(Light { pos: self.pos, radius: 52.0, colour: [1.0, 0.88, 0.72], strength: 0.45 });
        for (i, l) in self.active_lamps().iter().enumerate() {
            match l.target {
                LampRef::Obj(obj_idx) => scene.objects[obj_idx].def = self.lamp_defs[l.lit as usize],
                LampRef::Sprite(sp_idx) => {
                    let sheets = if self.zone == Zone::Cellar { self.sconce_sheets } else { self.lamp_sheets };
                    scene.sprites[sp_idx].sheet = sheets[l.lit as usize];
                }
            }
            if l.lit {
                let flicker = 1.0 + 0.025 * (scene.time * 6.0 + i as f32 * 1.9).sin();
                let rad = if self.zone == Zone::Cellar { 235.0 } else { LAMP_SHINE };
                scene.lights.push(Light { pos: l.pos, radius: rad * flicker, colour: [1.35, 1.02, 0.62], strength: (0.98 / dark).min(1.65) });
            }
        }
    }

    pub fn render_frame(&self, frame: &mut Frame) {
        let cam = frame.cam;
        let sprites_set = &frame.assets.sprites;
        let t = self.clock;

        if let Some(bg_id) = self.bg_sheets[self.zone.idx()] {
            let sheet = &sprites_set.sheets[bg_id];
            let wall_world_y = match self.zone {
                Zone::Valley => VALLEY_GROUND_Y - 134.0,
                Zone::Cellar => CELLAR_GROUND_Y - 80.0,
                _ => cam.center[1],
            };
            let wall_screen_y = (wall_world_y - cam.center[1]) * cam.squash + cam.view[1] * 0.5;
            let scale = (wall_screen_y / sheet.frame[1] as f32).max(0.85);
            let draw_w = sheet.frame[0] as f32 * scale;
            let parallax = if self.zone == Zone::Cellar { 0.35 } else { 0.22 };
            let scroll = (cam.center[0] * parallax).rem_euclid(draw_w);
            let top_world_y = cam.center[1] - (cam.view[1] * 0.5) / cam.squash;
            let tint = if self.zone == Zone::Cellar { [214, 186, 162, 255] } else { self.time_mode.backdrop_tint() };
            let cell = sheet.cell(0, 0, 0);
            for k in -1..=2 {
                let ax = cam.center[0] - scroll + k as f32 * draw_w;
                frame.sprites.push(SpriteInstance {
                    anchor: [ax, top_world_y],
                    lss: [0.0, scale, 0.0, -0.8],
                    rect: cell,
                    misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 180, 0],
                    tint,
                    extra: [0; 4],
                });
            }
        }

        if self.zone.is_side_scroll() {
            if let Some(halo_id) = self.fx_halo {
                let sheet = &sprites_set.sheets[halo_id];
                let cell = sheet.cell(0, 0, 0);
                let halo_alt = if self.zone == Zone::Cellar { 22.0 } else { 49.0 };
                let halo_scale = if self.zone == Zone::Cellar { 1.45 } else { 1.25 };
                let alpha = if self.zone == Zone::Cellar || self.time_mode.auto_lamps() { 155 } else { 85 };
                for (i, l) in self.active_lamps().iter().enumerate() {
                    if !l.lit {
                        continue;
                    }
                    let pulse = 1.0 + 0.05 * (t * 4.5 + i as f32 * 1.7).sin();
                    frame.effects.push(SpriteInstance {
                        anchor: l.pos,
                        lss: [halo_alt, halo_scale * pulse, 0.0, 4.0],
                        rect: cell,
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 1, SPRITE_ADDITIVE | SPRITE_GLOW],
                        tint: [255, 206, 118, alpha],
                        extra: [0; 4],
                    });
                }
            }
        }

        if let Some(ff_id) = self.fx_firefly {
            if self.zone == Zone::Cellar || self.time_mode.auto_lamps() {
                let sheet = &sprites_set.sheets[ff_id];
                let cell = sheet.cell(0, 0, 0);
                for i in 0..14 {
                    let seed = i as f32;
                    let wx = cam.center[0] + ((seed * 97.0 + t * (6.0 + (i % 3) as f32 * 3.0)).sin() * cam.view[0] * 0.48);
                    let wy = if self.zone.is_side_scroll() { ground_y(self.zone) - 10.0 } else { cam.center[1] + ((seed * 53.0 + t * 4.0).cos() * cam.view[1] * 0.42) };
                    let alt = if self.zone.is_side_scroll() { 22.0 + (seed * 19.0 + t * 0.9).sin().abs() * 88.0 } else { 16.0 + (seed * 13.0 + t * 1.3).sin().abs() * 28.0 };
                    let blink = (0.35 + 0.65 * (t * 2.2 + seed * 1.7).sin().max(0.0)) * 220.0;
                    frame.effects.push(SpriteInstance {
                        anchor: [wx, wy],
                        lss: [alt, 0.95, 0.0, 6.0],
                        rect: cell,
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 1, SPRITE_ADDITIVE | SPRITE_GLOW],
                        tint: [255, 236, 128, blink as u8],
                        extra: [0; 4],
                    });
                }
            }
        }

        if let Some(leaf_id) = self.fx_leaf {
            if matches!(self.zone, Zone::Tuscany | Zone::Valley) && !self.time_mode.auto_lamps() {
                let sheet = &sprites_set.sheets[leaf_id];
                for i in 0..8 {
                    let seed = i as f32;
                    let sx = ((seed * 131.0 + t * 24.0) % (cam.view[0] + 60.0)) - cam.view[0] * 0.5 - 30.0;
                    let wx = cam.center[0] + sx;
                    let wy = if self.zone == Zone::Valley { VALLEY_GROUND_Y - 10.0 } else { cam.center[1] + ((seed * 67.0).sin() * 140.0) };
                    let alt = if self.zone == Zone::Valley { 120.0 - ((t * 14.0 + seed * 29.0) % 115.0) } else { 44.0 - ((t * 10.0 + seed * 21.0) % 40.0) };
                    let fr = ((t * 2.5 + seed) as u32) % sheet.anims[0].frames;
                    frame.effects.push(SpriteInstance {
                        anchor: [wx, wy],
                        lss: [alt, 0.9, (t * 2.0 + seed).sin() * 0.4, 3.0],
                        rect: sheet.cell(0, 0, fr),
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 1, 0],
                        tint: [255, 248, 224, 210],
                        extra: [0; 4],
                    });
                }
            }
        }

        if self.zone == Zone::Coast {
            if let Some(gull_id) = self.fx_gull {
                let sheet = &sprites_set.sheets[gull_id];
                for i in 0..4 {
                    let seed = i as f32;
                    let wx = ((seed * 240.0 + t * (26.0 + i as f32 * 4.0)) % (COAST_W + 120.0)) - 60.0;
                    let wy = 560.0 + (seed * 1.9 + t * 0.5).sin() * 180.0;
                    let fr = ((t * 3.4 + seed) as u32) % sheet.anims[0].frames;
                    frame.sprites.push(SpriteInstance {
                        anchor: [wx, wy],
                        lss: [110.0 + seed * 12.0, 0.95, 0.0, 8.0],
                        rect: sheet.cell(0, 0, fr),
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 120, 0],
                        tint: [255, 255, 255, 255],
                        extra: [0; 4],
                    });
                }
            }
            if let Some(rip_id) = self.fx_ripple {
                let sheet = &sprites_set.sheets[rip_id];
                let cell = sheet.cell(0, 0, 0);
                for i in 0..14 {
                    let seed = i as f32;
                    let wx = 120.0 + ((seed * 113.0 + t * 9.0) % (COAST_W - 240.0));
                    let wy = 830.0 + ((i % 5) as f32) * 58.0;
                    let alpha = (80.0 + 95.0 * (t * 2.1 + seed * 1.3).sin().max(0.0)) as u8;
                    frame.effects.push(SpriteInstance {
                        anchor: [wx, wy],
                        lss: [0.0, 1.0, 0.0, 2.0],
                        rect: cell,
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 1, SPRITE_ADDITIVE],
                        tint: [216, 248, 255, alpha],
                        extra: [0; 4],
                    });
                }
            }
        } else if self.zone == Zone::Cellar {
            if let Some(rip_id) = self.fx_ripple {
                let sheet = &sprites_set.sheets[rip_id];
                let cell = sheet.cell(0, 0, 0);
                for i in 0..10 {
                    let seed = i as f32;
                    let wx = 180.0 + ((seed * 211.0 + t * 7.0) % (CELLAR_W - 360.0));
                    let wy = CELLAR_GROUND_Y + 130.0 + (i % 3) as f32 * 38.0;
                    let alpha = (70.0 + 85.0 * (t * 1.9 + seed * 2.1).sin().max(0.0)) as u8;
                    frame.effects.push(SpriteInstance {
                        anchor: [wx, wy],
                        lss: [0.0, 1.1, 0.0, 2.0],
                        rect: cell,
                        misc: [sheet.pivot[0] as i16, sheet.pivot[1] as i16, 1, SPRITE_ADDITIVE],
                        tint: [142, 224, 232, alpha],
                        extra: [0; 4],
                    });
                }
            }
        }
    }
}

pub fn npcs_for(z: Zone) -> &'static [tuscany::NpcSpec] {
    match z {
        Zone::Tuscany => &NPCS,
        Zone::Valley => &VALLEY_NPCS,
        Zone::Coast => &COAST_NPCS,
        Zone::Cellar => &CELLAR_NPCS,
    }
}

pub fn vps_for(z: Zone) -> &'static [tuscany::ViewpointSpec] {
    match z {
        Zone::Tuscany => &VIEWPOINTS,
        Zone::Valley => &VALLEY_VIEWPOINTS,
        Zone::Coast => &COAST_VIEWPOINTS,
        Zone::Cellar => &CELLAR_VIEWPOINTS,
    }
}

pub fn signs_for(z: Zone) -> &'static [SignSpec] {
    match z {
        Zone::Tuscany => &TUSCANY_SIGNS,
        Zone::Valley => &VALLEY_SIGNS,
        Zone::Coast => &COAST_SIGNS,
        Zone::Cellar => &CELLAR_SIGNS,
    }
}

pub fn ground_y(z: Zone) -> f32 {
    match z {
        Zone::Valley => VALLEY_GROUND_Y,
        Zone::Cellar => CELLAR_GROUND_Y,
        _ => 0.0,
    }
}

fn clamp_cam(z: Zone, pos: [f32; 2]) -> [f32; 2] {
    match z {
        Zone::Tuscany => [pos[0].clamp(320.0, WORLD - 320.0), pos[1].clamp(360.0, WORLD - 360.0)],
        Zone::Valley => [pos[0].clamp(320.0, VALLEY_W - 320.0), VALLEY_CAM_Y],
        Zone::Coast => [pos[0].clamp(320.0, COAST_W - 320.0), pos[1].clamp(340.0, COAST_H - 280.0)],
        Zone::Cellar => [pos[0].clamp(320.0, CELLAR_W - 320.0), CELLAR_CAM_Y],
    }
}
