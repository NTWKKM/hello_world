//! Stand-in explorer for `--bench`: walks the cypress avenue into Piazza della Fonte,
//! inspects viewpoints, talks to Marco, toggles a wrought-iron lamp, cycles time of day, and checks invariants.

use crate::game::{Game, TimeMode, ViewMode, BODY, RADIUS, REACH};
use crate::hud::Hud;
use crate::tuscany::{dist, EAST_EDGE_TRIGGER_X, EAST_ROAD_Y, NPCS, VIEWPOINTS};
use crate::valley::{VALLEY_NPCS, VALLEY_VIEWPOINTS};
use susuki::app::Keys;
use susuki::scene::Scene;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Goal {
    Viewpoint(ViewMode, usize),
    Npc(ViewMode, usize),
    Lamp(usize),
    EastMapEdge,
    Done,
}

pub struct Pilot {
    frame: usize,
    goals: Vec<Goal>,
    step: usize,
    deepest: f32,
    switched_day: bool,
    jumped_in_side: bool,
    saw_side_mode: bool,
    wait: usize,
}

impl Pilot {
    pub fn new(start_view: ViewMode) -> Pilot {
        let goals = match start_view {
            ViewMode::TopDown => vec![
                Goal::Viewpoint(ViewMode::TopDown, 0),    // Piazza della Fonte
                Goal::Npc(ViewMode::TopDown, 0),          // Marco the Painter
                Goal::Lamp(2),                            // Toggle SW piazza lamp
                Goal::EastMapEdge,                        // Walk to eastern map edge -> fade to 2D Via della Valle
                Goal::Viewpoint(ViewMode::SideScroll, 0), // Cypress Ridge (in new 2D Valley scene!)
                Goal::Done,
            ],
            ViewMode::SideScroll => vec![
                Goal::Viewpoint(ViewMode::SideScroll, 0), // Cypress Ridge
                Goal::Npc(ViewMode::SideScroll, 0),       // Sofia the Traveler
                Goal::Viewpoint(ViewMode::SideScroll, 1), // Archway of the Wind
                Goal::Done,
            ],
        };
        Pilot {
            frame: 0,
            goals,
            step: 0,
            deepest: 0.0,
            switched_day: false,
            jumped_in_side: false,
            saw_side_mode: start_view == ViewMode::SideScroll,
            wait: 0,
        }
    }

    fn target_pos(game: &Game, goal: Goal) -> Option<[f32; 2]> {
        match goal {
            Goal::Viewpoint(ViewMode::TopDown, i) => Some(VIEWPOINTS[i].pos),
            Goal::Viewpoint(ViewMode::SideScroll, i) => Some(VALLEY_VIEWPOINTS[i].pos),
            Goal::Npc(ViewMode::TopDown, i) => Some(NPCS[i].pos),
            Goal::Npc(ViewMode::SideScroll, i) => Some(VALLEY_NPCS[i].pos),
            Goal::Lamp(i) => game.tuscany_lamps.get(i).map(|l| l.pos),
            Goal::EastMapEdge => Some([EAST_EDGE_TRIGGER_X + 20.0, EAST_ROAD_Y]),
            Goal::Done => None,
        }
    }

    pub fn step(&mut self, game: &mut Game, scene: &mut Scene, cam_angle: f32, dt: f32) {
        self.frame += 1;
        let mut keys = Keys::default();

        // Test Q time-of-day switch once after Piazza
        if self.step >= 2 && !self.switched_day && self.frame % 4 == 0 {
            keys.skills[0] = true;
            self.switched_day = true;
        }

        // Once inside the brand-new 2D Via della Valle scene, run and test a jump!
        if game.view_mode == ViewMode::SideScroll {
            self.saw_side_mode = true;
            keys.sprint = true;
            if !self.jumped_in_side && game.fade <= 0.05 {
                keys.secondary = true;
                keys.sprint = false;
                self.jumped_in_side = true;
            }
        }

        if let Some(goal) = self.goals.get(self.step).copied() {
            if goal == Goal::EastMapEdge && game.view_mode == ViewMode::SideScroll {
                self.step += 1;
            } else if let Some(at) = Self::target_pos(game, goal) {
                let d = if game.view_mode == ViewMode::SideScroll {
                    (at[0] - game.pos[0]).abs()
                } else {
                    dist(at, game.pos)
                };
                if d < REACH - 10.0 && goal != Goal::EastMapEdge {
                    if self.wait == 0 {
                        keys.skills[1] = true;
                    }
                    self.wait += 1;
                    if self.wait > 45 {
                        if game.card.is_some() {
                            keys.skills[1] = true;
                        }
                        self.wait = 0;
                        self.step += 1;
                    }
                } else {
                    if game.view_mode == ViewMode::SideScroll {
                        keys.mv = [if at[0] >= game.pos[0] { 1.0 } else { -1.0 }, 0.0];
                    } else {
                        keys.mv = [(at[0] - game.pos[0]) / d.max(0.01), (at[1] - game.pos[1]) / d.max(0.01)];
                    }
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
            "scenes hold lamps and NPCs across both worlds",
            game.total_lamps() == 14 && game.tuscany_talked.len() == 3 && game.valley_talked.len() == 2,
            format!("{} lamps, {}+{} NPCs", game.total_lamps(), game.tuscany_talked.len(), game.valley_talked.len()),
        );
        if !cut {
            check("visited viewpoints across expanded map", game.visited_count() >= 2, format!("{} of {}", game.visited_count(), game.total_viewpoints()));
            check("talked to a Tuscan NPC", game.tuscany_talked.iter().any(|&t| t), format!("{:?}", game.tuscany_talked));
            check("time-of-day switch works", game.day_switches >= 1 && game.time_mode != TimeMode::Morning, format!("switches={}, mode={:?}", game.day_switches, game.time_mode));
            check("map-edge transition to 2D Via della Valle & jump", self.saw_side_mode && game.jumps >= 1, format!("valley={}, jumps={}", self.saw_side_mode, game.jumps));
        }
        ok
    }
}
