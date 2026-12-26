//! Stand-in explorer for `--bench`: traverses all four open-world zones
//! (`Tuscany -> Valley -> Coast -> Cellar -> Tuscany`), tests jumping, viewpoints, NPCs, lamps, and Q time switch.

use crate::game::{npcs_for, vps_for, Game, TimeMode, BODY, RADIUS, REACH};
use crate::hud::Hud;
use crate::tuscany::{dist, EAST_EDGE_TRIGGER_X, EAST_ROAD_Y};
use crate::valley::{VALLEY_EXIT_EAST_X, VALLEY_GROUND_Y};
use crate::world::Zone;
use susuki::app::Keys;
use susuki::scene::Scene;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Goal {
    Viewpoint(Zone, usize),
    Npc(Zone, usize),
    Lamp(usize),
    ToValley,
    ToCoast,
    ToCellar,
    Done,
}

pub struct Pilot {
    frame: usize,
    goals: Vec<Goal>,
    step: usize,
    deepest: f32,
    switched_day: bool,
    jumped_in_side: bool,
    zones_seen: [bool; 4],
    wait: usize,
}

impl Pilot {
    pub fn new(start_zone: Zone) -> Pilot {
        let mut zones_seen = [false; 4];
        zones_seen[start_zone.idx()] = true;
        let goals = match start_zone {
            Zone::Tuscany => vec![
                Goal::Viewpoint(Zone::Tuscany, 0),
                Goal::Npc(Zone::Tuscany, 0),
                Goal::Lamp(2),
                Goal::ToValley,
                Goal::Viewpoint(Zone::Valley, 0),
                Goal::ToCoast,
                Goal::Viewpoint(Zone::Coast, 0),
                Goal::ToCellar,
                Goal::Done,
            ],
            Zone::Valley => vec![Goal::Viewpoint(Zone::Valley, 0), Goal::Npc(Zone::Valley, 0), Goal::Done],
            Zone::Coast => vec![Goal::Viewpoint(Zone::Coast, 0), Goal::Npc(Zone::Coast, 0), Goal::Done],
            Zone::Cellar => vec![Goal::Viewpoint(Zone::Cellar, 0), Goal::Npc(Zone::Cellar, 0), Goal::Done],
        };
        Pilot { frame: 0, goals, step: 0, deepest: 0.0, switched_day: false, jumped_in_side: false, zones_seen, wait: 0 }
    }

    fn target_pos(game: &Game, goal: Goal) -> Option<[f32; 2]> {
        match goal {
            Goal::Viewpoint(z, i) => Some(vps_for(z)[i].pos),
            Goal::Npc(z, i) => Some(npcs_for(z)[i].pos),
            Goal::Lamp(i) => game.lamps[Zone::Tuscany.idx()].get(i).map(|l| l.pos),
            Goal::ToValley => Some([EAST_EDGE_TRIGGER_X + 20.0, EAST_ROAD_Y]),
            Goal::ToCoast => Some([VALLEY_EXIT_EAST_X + 20.0, VALLEY_GROUND_Y]),
            Goal::ToCellar => Some([720.0, 340.0]),
            Goal::Done => None,
        }
    }

    pub fn step(&mut self, game: &mut Game, scene: &mut Scene, cam_angle: f32, dt: f32) {
        self.frame += 1;
        self.zones_seen[game.zone.idx()] = true;
        let mut keys = Keys::default();

        if self.step >= 2 && !self.switched_day && self.frame % 4 == 0 {
            keys.skills[0] = true;
            self.switched_day = true;
        }

        if game.zone.is_side_scroll() {
            keys.sprint = true;
            if !self.jumped_in_side && game.fade <= 0.05 {
                keys.secondary = true;
                keys.sprint = false;
                self.jumped_in_side = true;
            }
        }

        if let Some(goal) = self.goals.get(self.step).copied() {
            let reached_zone = (goal == Goal::ToValley && game.zone == Zone::Valley)
                || (goal == Goal::ToCoast && game.zone == Zone::Coast)
                || (goal == Goal::ToCellar && game.zone == Zone::Cellar);
            if reached_zone {
                self.step += 1;
            } else if let Some(at) = Self::target_pos(game, goal) {
                let d = if game.zone.is_side_scroll() {
                    (at[0] - game.pos[0]).abs()
                } else {
                    dist(at, game.pos)
                };
                let is_exit = matches!(goal, Goal::ToValley | Goal::ToCoast | Goal::ToCellar);
                if d < REACH - 10.0 && !is_exit {
                    if self.wait == 0 {
                        keys.skills[1] = true;
                    }
                    self.wait += 1;
                    if self.wait > 40 {
                        if game.card.is_some() {
                            keys.skills[1] = true;
                        }
                        self.wait = 0;
                        self.step += 1;
                    }
                } else if game.zone.is_side_scroll() {
                    keys.mv = [if at[0] >= game.pos[0] { 1.0 } else { -1.0 }, 0.0];
                } else {
                    keys.mv = [(at[0] - game.pos[0]) / d.max(0.01), (at[1] - game.pos[1]) / d.max(0.01)];
                }
            }
        }

        game.update(scene, &keys, cam_angle, dt);
        self.deepest = self.deepest.max(game.active_world().depth(game.pos, RADIUS, BODY));
    }

    pub fn done(&self, _game: &Game) -> bool {
        self.step + 1 >= self.goals.len()
    }

    pub fn report(&self, game: &Game, _hud: &Hud, cut: bool) -> bool {
        let mut ok = true;
        let mut check = |name: &str, pass: bool, detail: String| {
            println!("{}  {name}: {detail}", if pass { "PASS" } else { "FAIL" });
            ok &= pass;
        };
        check("Ren is never inside anything solid", self.deepest < 0.05, format!("deepest {:.4} px", self.deepest));
        check(
            "four zones hold 20 views, 9 NPCs, and 26 lamps/sconces",
            game.total_viewpoints() == 20 && game.talked.iter().map(Vec::len).sum::<usize>() == 9 && game.total_lamps() == 26,
            format!("{} views, {} NPCs, {} lamps", game.total_viewpoints(), game.talked.iter().map(Vec::len).sum::<usize>(), game.total_lamps()),
        );
        if !cut {
            check("visited viewpoints across open world", game.visited_count() >= 2, format!("{} of {}", game.visited_count(), game.total_viewpoints()));
            check("time-of-day switch works", game.day_switches >= 1 && game.time_mode != TimeMode::Morning, format!("switches={}, mode={:?}", game.day_switches, game.time_mode));
            check("traversed all 4 zones & jumped in 2D", self.zones_seen.iter().all(|&s| s) && game.jumps >= 1, format!("zones={:?}, jumps={}", self.zones_seen, game.jumps));
        }
        ok
    }
}
