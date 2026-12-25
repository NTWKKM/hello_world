//! Warm Tuscan 16-bit HUD: time-of-day badge, viewpoint counter, floating [E] prompts,
//! postcard/dialogue cards, and clean title/pause menus.

use crate::game::{Card, Game, Nearby};
use crate::tuscany::{NPCS, VIEWPOINTS};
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
            ui.centred((h * 0.63).round(), 1.0, WHITE, "Tuscany, Italy — Free-Roam Exploration");
        }
        self.keys(ui, h - 30.0);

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

    fn keys(&self, ui: &mut Ui, y: f32) {
        let set: [(&[&str], &str); 4] = [
            (&["W", "A", "S", "D"], "walk"),
            (&["E"], "interact"),
            (&["Q"], "time"),
            (&["Esc"], "pause"),
        ];
        let wide = |p: &(&[&str], &str)| p.0.iter().map(|k| ui::key_width(k) + 1.0).sum::<f32>() + 3.0 + ui::width(p.1, 1.0);
        let total = set.iter().map(wide).sum::<f32>() + 30.0;
        let mut x = ((ui.size[0] - total) * 0.5).floor();
        ui.rect(x - 6.0, y - 3.0, total + 12.0, 17.0, [24, 18, 14, 185]);
        for part in &set {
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

        // Top-left: Time of day badge & Q hint
        let time_text = game.time_mode.label();
        let tw = ui::width(time_text, 1.0);
        let kw = ui::key_width("Q");
        ui.rect(6.0, 6.0, tw + kw + 16.0, 15.0, [28, 22, 18, 175]);
        ui.label(10.0, 10.0, 1.0, GOLD, time_text);
        ui.key(14.0 + tw, 8.0, "Q");

        // Top-right: Viewpoint discovery counter
        let vtext = format!("{}/{} VIEWS", game.visited_count(), VIEWPOINTS.len());
        let vw = ui::width(&vtext, 1.0);
        ui.rect(w - vw - 14.0, 6.0, vw + 8.0, 15.0, [28, 22, 18, 175]);
        ui.label(w - vw - 10.0, 10.0, 1.0, WHITE, &vtext);

        // Active postcard or NPC dialogue card
        if let Some(card) = game.card {
            let (title, body) = match card {
                Card::Npc(i) => (format!("{} — {}", NPCS[i].name, NPCS[i].role), NPCS[i].line),
                Card::Viewpoint(i) => (VIEWPOINTS[i].title.to_string(), VIEWPOINTS[i].note),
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
            return;
        }

        // Contextual floating [E] prompt over nearby NPC, Viewpoint, or Lamp
        if let Some(near) = game.nearby() {
            let (pos, lift, label) = match near {
                Nearby::Npc(i) => (NPCS[i].pos, 46.0, NPCS[i].name),
                Nearby::Viewpoint(i) => (VIEWPOINTS[i].pos, 26.0, VIEWPOINTS[i].title),
                Nearby::Lamp(i) => (game.lamps[i].pos, 48.0, if game.lamps[i].lit { "extinguish" } else { "light lamp" }),
            };
            let p = ui.over(pos, lift);
            let total = ui::key_width("E") + 4.0 + ui::width(label, 1.0);
            let x = (p[0] - total * 0.5).floor().clamp(8.0, (w - total - 8.0).max(8.0));
            let y = p[1].clamp(26.0, (h - 24.0).max(26.0));
            ui.rect(x - 3.0, y - 2.0, total + 6.0, 15.0, [24, 18, 14, 185]);
            let cap = ui.key(x, y, "E");
            ui.label(x + cap + 4.0, y + 2.0, 1.0, WHITE, label);
        }

        if game.clock < 8.0 {
            self.keys(ui, h - 22.0);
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
