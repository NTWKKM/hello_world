//! Warm Tuscan 16-bit HUD: time-of-day badge, viewpoint counter, floating [E] prompts,
//! postcard/dialogue cards, and clean title/pause menus.

use crate::game::{npcs_for, signs_for, vps_for, Card, Game, Nearby};
use susuki::app::Ask;
use susuki::ui::{self, Did, Menu, Ui, UiInput, DIM, GOLD, WHITE};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Screen {
    Title,
    Playing,
    Paused,
}

pub struct Hud {
    pub screen: Screen,
    menu: Menu,
    time: f32,
}

fn menu(screen: Screen) -> Menu {
    match screen {
        Screen::Title => Menu::list("HELLO WORLD", &["Explore Tuscany", "Quit"]),
        Screen::Playing => Menu::list("", &[]),
        Screen::Paused => Menu::list("PAUSED", &["Resume", "Restart", "Quit"]),
    }
}

impl Hud {
    pub fn new(screen: Screen) -> Hud {
        Hud { screen, menu: menu(screen), time: 0.0 }
    }

    fn go(&mut self, screen: Screen) {
        self.screen = screen;
        self.menu = menu(screen);
    }

    pub fn draw(&mut self, ui: &mut Ui, input: &UiInput, game: &Game) -> Ask {
        self.time += input.dt;
        let was = self.screen;
        match self.screen {
            Screen::Playing if input.back => self.go(Screen::Paused),
            Screen::Paused if input.back => self.go(Screen::Playing),
            _ => {}
        }
        if self.screen == Screen::Playing {
            self.playing(ui, game);
            return Ask::Nothing;
        }

        let (w, h) = (ui.size[0], ui.size[1]);
        ui.dim(if self.screen == Screen::Title { 0.28 } else { 0.48 });
        ui.fade([0.0, 0.0, w, (h * 0.35).round()], [24, 18, 14, 255], 0.55, 0.0, true);
        ui.fade([0.0, h - (h * 0.35).round(), w, (h * 0.35).round()], [24, 18, 14, 255], 0.0, 0.65, true);

        let input = if was == self.screen { *input } else { UiInput { dt: input.dt, ..UiInput::default() } };
        let did = self.menu.step(&input, ui.size);
        self.menu.draw(ui);
        if self.screen == Screen::Title {
            ui.centred((h * 0.63).round(), 1.0, WHITE, "Tuscany, Coast & Cellar - 2.5D + 2D Open World");
        }
        self.keys(ui, h - 30.0, false);

        match did {
            Some(Did::Took(n)) => match self.menu.name(n) {
                "Quit" => Ask::Quit,
                "Explore Tuscany" | "Resume" => {
                    self.go(Screen::Playing);
                    Ask::Nothing
                }
                _ => Ask::Restart,
            },
            _ => Ask::Nothing,
        }
    }

    fn keys(&self, ui: &mut Ui, y: f32, side: bool) {
        let top_set: [(&[&str], &str); 5] = [
            (&["W", "A", "S", "D"], "walk"),
            (&["E"], "interact"),
            (&["Q"], "time"),
            (&["C"], "zone"),
            (&["Esc"], "pause"),
        ];
        let side_set: [(&[&str], &str); 5] = [
            (&["A", "D"], "move"),
            (&["Space"], "jump"),
            (&["E"], "interact"),
            (&["C"], "zone"),
            (&["Q"], "time"),
        ];
        let set = if side { &side_set } else { &top_set };
        let wide = |p: &(&[&str], &str)| p.0.iter().map(|k| ui::key_width(k) + 1.0).sum::<f32>() + 3.0 + ui::width(p.1, 1.0);
        let total = set.iter().map(wide).sum::<f32>() + 40.0;
        let mut x = ((ui.size[0] - total) * 0.5).floor();
        ui.rect(x - 6.0, y - 3.0, total + 12.0, 17.0, [24, 18, 14, 185]);
        for part in set {
            let end = x + wide(part);
            for k in part.0 {
                x += ui.key(x, y, k) + 1.0;
            }
            ui.label(x + 3.0, y + 2.0, 1.0, WHITE, part.1);
            x = end + 10.0;
        }
    }

    fn playing(&self, ui: &mut Ui, game: &Game) {
        let (w, h) = (ui.size[0], ui.size[1]);

        // Top-left: Time of day badge & Q hint + Area/View mode badge & C hint
        let time_text = game.time_mode.label();
        let tw = ui::width(time_text, 1.0);
        let kw = ui::key_width("Q");
        let time_box_w = tw + kw + 16.0;
        ui.rect(6.0, 6.0, time_box_w, 15.0, [28, 22, 18, 175]);
        ui.label(10.0, 10.0, 1.0, GOLD, time_text);
        ui.key(14.0 + tw, 8.0, "Q");

        let mode_text = game.zone.label();
        let mw = ui::width(mode_text, 1.0);
        let ckw = ui::key_width("C");
        let mx = 6.0 + time_box_w + 5.0;
        ui.rect(mx, 6.0, mw + ckw + 16.0, 15.0, [28, 22, 18, 175]);
        ui.label(mx + 4.0, 10.0, 1.0, if game.zone.is_side_scroll() { GOLD } else { WHITE }, mode_text);
        ui.key(mx + 8.0 + mw, 8.0, "C");

        // Top-right: Viewpoint counter per current zone + grand total across all 4 zones (ASCII only for bitmap font)
        let vtext = format!(
            "{}/{} | {}/{} VIEWS",
            game.zone_visited_count(game.zone),
            game.zone_total_viewpoints(game.zone),
            game.visited_count(),
            game.total_viewpoints()
        );
        let vw = ui::width(&vtext, 1.0);
        ui.rect(w - vw - 14.0, 6.0, vw + 8.0, 15.0, [28, 22, 18, 175]);
        ui.label(w - vw - 10.0, 10.0, 1.0, WHITE, &vtext);

        // Brief centered banner when arriving in a new zone
        if game.view_toast_timer > 0.0 && game.card.is_none() && game.fade < 0.25 {
            let banner = game.zone.banner();
            let bw = ui::width(banner, 1.0) + 16.0;
            let bx = ((w - bw) * 0.5).floor();
            let alpha = ((game.view_toast_timer / 0.5).min(1.0) * 195.0) as u8;
            ui.rect(bx, 26.0, bw, 15.0, [24, 18, 14, alpha]);
            ui.label(bx + 8.0, 30.0, 1.0, GOLD, banner);
        }

        // Active postcard, NPC dialogue, or signpost card
        if let Some(card) = game.card {
            let (title, body) = match card {
                Card::Npc(z, i) => {
                    let n = &npcs_for(z)[i];
                    (format!("{} - {}", n.name, n.role), n.line)
                }
                Card::Viewpoint(z, i) => {
                    let v = &vps_for(z)[i];
                    (v.title.to_string(), v.note)
                }
                Card::Sign(z, i) => {
                    let s = &signs_for(z)[i];
                    (s.title.to_string(), s.text)
                }
            };
            let box_w = (w - 36.0).min(420.0);
            let box_h = 44.0;
            let bx = ((w - box_w) * 0.5).floor();
            let by = h - box_h - 14.0;
            ui.rect(bx - 1.0, by - 1.0, box_w + 2.0, box_h + 2.0, [202, 158, 96, 220]);
            ui.rect(bx, by, box_w, box_h, [28, 22, 18, 225]);
            ui.label(bx + 10.0, by + 7.0, 1.0, GOLD, &title);
            let (l1, l2) = wrap_two_lines(body, box_w - 20.0);
            ui.label(bx + 10.0, by + 19.0, 1.0, WHITE, &l1);
            if !l2.is_empty() {
                ui.label(bx + 10.0, by + 29.0, 1.0, DIM, &l2);
            }
            let close_w = ui::key_width("E");
            ui.key(bx + box_w - close_w - 8.0, by + 6.0, "E");
            if game.fade > 0.01 {
                ui.rect(0.0, 0.0, w, h, [14, 12, 10, (game.fade * 255.0) as u8]);
            }
            return;
        }

        // Contextual floating [E] prompt over nearby NPC, Viewpoint, Lamp, or Signpost
        if let Some(near) = game.nearby() {
            let npcs = game.active_npcs();
            let vps = game.active_viewpoints();
            let lamps = game.active_lamps();
            let signs = game.active_signs();
            let (pos, lift, label) = match near {
                Nearby::Npc(i) => (npcs[i].pos, 48.0, npcs[i].name),
                Nearby::Viewpoint(i) => (vps[i].pos, 26.0 + game.alt, vps[i].title),
                Nearby::Lamp(i) => (lamps[i].pos, 52.0, if lamps[i].lit { "extinguish" } else { "light lamp" }),
                Nearby::Sign(i) => (signs[i].pos, 42.0, signs[i].title),
            };
            let p = ui.over(pos, lift);
            let total = ui::key_width("E") + 4.0 + ui::width(label, 1.0);
            let x = (p[0] - total * 0.5).floor().clamp(8.0, (w - total - 8.0).max(8.0));
            let y = p[1].clamp(26.0, (h - 24.0).max(26.0));
            ui.rect(x - 3.0, y - 2.0, total + 6.0, 15.0, [24, 18, 14, 185]);
            let cap = ui.key(x, y, "E");
            ui.label(x + cap + 4.0, y + 2.0, 1.0, WHITE, label);
        } else {
            // Diegetic directional arrow label over nearby zone exit archways
            for ex in game.active_exits() {
                let d = ((ex.pos[0] - game.pos[0]).powi(2) + (ex.pos[1] - game.pos[1]).powi(2)).sqrt();
                let show_exit = if game.zone.is_side_scroll() {
                    (ex.pos[0] - game.pos[0]).abs() < 220.0
                } else {
                    d < 170.0
                };
                if show_exit {
                    let p = ui.over(ex.pos, if game.zone.is_side_scroll() { 58.0 } else { 42.0 });
                    let total = ui::width(ex.label, 1.0);
                    let x = (p[0] - total * 0.5).floor().clamp(8.0, (w - total - 8.0).max(8.0));
                    let y = p[1].clamp(26.0, (h - 24.0).max(26.0));
                    ui.rect(x - 4.0, y - 2.0, total + 8.0, 15.0, [24, 18, 14, 195]);
                    ui.label(x, y + 2.0, 1.0, GOLD, ex.label);
                    break;
                }
            }
        }

        if game.clock < 8.0 || game.view_toast_timer > 0.0 {
            self.keys(ui, h - 22.0, game.zone.is_side_scroll());
        }

        // Smooth fade-to-black screen transition between 2.5D Tuscany and 2D Via della Valle
        if game.fade > 0.01 {
            ui.rect(0.0, 0.0, w, h, [14, 12, 10, (game.fade * 255.0) as u8]);
        }
    }
}

fn wrap_two_lines(text: &str, max_w: f32) -> (String, String) {
    let mut l1 = String::new();
    let mut l2 = String::new();
    let mut on_second = false;
    for word in text.split_whitespace() {
        let target = if on_second { &mut l2 } else { &mut l1 };
        let cand = if target.is_empty() { word.to_string() } else { format!("{target} {word}") };
        if !on_second && ui::width(&cand, 1.0) > max_w {
            on_second = true;
            l2.push_str(word);
        } else {
            *target = cand;
        }
    }
    (l1, l2)
}
