//! Stand-in explorer for `--bench`: walks the cypress avenue into Piazza della Fonte,
//! inspects viewpoints, talks to Marco, toggles a wrought-iron lamp, cycles time of day, and checks invariants.

use crate::game::{Game, TimeMode, BODY, RADIUS, REACH};
use crate::hud::Hud;
use crate::tuscany::{dist, NPCS, VIEWPOINTS};
use susuki::app::Keys;
use susuki::scene::Scene;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Goal {
    Viewpoint(usize),
    Npc(usize),
    Lamp(usize),
    Done,
}

pub struct Pilot {
    frame: usize,
    goals: Vec<Goal>,
    step: usize,
    deepest: f32,
    switched_day: bool,
    wait: usize,
}

impl Pilot {
    pub fn new() -> Pilot {
        Pilot {
            frame: 0,
            goals: vec![
                Goal::Viewpoint(0), // Piazza della Fonte
                Goal::Npc(0),       // Marco the Painter
                Goal::Lamp(2),      // Toggle SW piazza lamp
                Goal::Viewpoint(1), // Villa del Sole
                Goal::Done,
            ],
            step: 0,
            deepest: 0.0,
            switched_day: false,
            wait: 0,
        }
    }

    fn target_pos(game: &Game, goal: Goal) -> Option<[f32; 2]> {
        match goal {
            Goal::Viewpoint(i) => Some(VIEWPOINTS[i].pos),
            Goal::Npc(i) => Some(NPCS[i].pos),
            Goal::Lamp(i) => game.lamps.get(i).map(|l| l.pos),
            Goal::Done => None,
        }
    }

    pub fn step(&mut self, game: &mut Game, scene: &mut Scene, cam_angle: f32, dt: f32) {
        self.frame += 1;
        let mut keys = Keys::default();

        // Test Q time-of-day switch once after reaching the villa (past early screenshots)
        if self.step >= 2 && !self.switched_day && self.frame % 4 == 0 {
            keys.skills[0] = true;
            self.switched_day = true;
        }

        if let Some(goal) = self.goals.get(self.step).copied() {
            if let Some(at) = Self::target_pos(game, goal) {
                let d = dist(at, game.pos);
                if d < REACH - 10.0 {
                    if self.wait == 0 {
                        keys.skills[1] = true;
                    }
                    self.wait += 1;
                    if self.wait > 45 {
                        // Dismiss open card and advance
                        if game.card.is_some() {
                            keys.skills[1] = true;
                        }
                        self.wait = 0;
                        self.step += 1;
                    }
                } else {
                    keys.mv = [(at[0] - game.pos[0]) / d, (at[1] - game.pos[1]) / d];
                }
            }
        }

        game.update(scene, &keys, cam_angle, dt);
        self.deepest = self.deepest.max(game.world.depth(game.pos, RADIUS, BODY));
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
        check("scene holds piazza lamps and NPCs", game.lamps.len() == 8 && game.talked.len() == 3, format!("{} lamps, {} NPCs", game.lamps.len(), game.talked.len()));
        if !cut {
            check("visited at least one Tuscan viewpoint", game.visited_count() >= 1, format!("{} of {}", game.visited_count(), VIEWPOINTS.len()));
            check("talked to a Tuscan NPC", game.talked.iter().any(|&t| t), format!("{:?}", game.talked));
            check("time-of-day switch works", game.day_switches >= 1 && game.time_mode != TimeMode::Morning, format!("switches={}, mode={:?}", game.day_switches, game.time_mode));
        }
        ok
    }
}
