//! Realmwalker: 16-bit free-roam Tuscany exploration on the Susuki WebGPU sprite-stack engine.
//!
//!   cargo run --release                          play in a window
//!   cargo run --release -- --bench               stand-in explorer checks viewpoints, NPCs, lamp & time switch
//!   cargo run --release -- --bench --scene night start at night with piazza lamps glowing
//!   cargo test --release                         unit tests for menus, pause, and time-of-day switching

mod game;
mod hud;
mod pilot;
mod sounds;
mod tuscany;

use game::{Game, TimeMode};
use hud::{Hud, Screen};
use pilot::Pilot;
use susuki::app::{self, Args, Ask, Keys, Play, Setup};
use susuki::assets::Assets;
use susuki::scene::Scene;
use susuki::sound::Sound;
use susuki::ui::{Ui, UiInput};

const PACKS: [&str; 2] = ["susuki/assets", "realmwalker/assets"];
#[cfg_attr(target_arch = "wasm32", allow(dead_code))]
const HELP: &str = "\
realmwalker [options]

  (no mode)         open a window: WASD or arrows walk, Shift jogs, E/Space/click interacts, Q switches time of day,
                    Esc pauses, M toggles sound
  --scene NAME      tuscany (default, golden hour), morning, sunset, or night
  --ui NAME         title or pause
";

struct Realmwalker {
    game: Game,
    hud: Hud,
    pilot: Pilot,
    sounds: sounds::Sounds,
}

impl Play for Realmwalker {
    fn update(&mut self, scene: &mut Scene, _assets: &Assets, keys: &Keys, cam_angle: f32, dt: f32) {
        if self.hud.screen != Screen::Title {
            self.game.update(scene, keys, cam_angle, dt);
        }
    }

    fn auto(&mut self, scene: &mut Scene, _assets: &Assets, cam_angle: f32, dt: f32) {
        self.pilot.step(&mut self.game, scene, cam_angle, dt);
    }

    fn done(&self) -> bool {
        self.pilot.done(&self.game)
    }

    fn report(&self, cut: bool) -> bool {
        self.pilot.report(&self.game, &self.hud, cut)
    }

    fn focus(&self) -> [f32; 2] {
        self.game.pos
    }

    fn ui(&mut self, ui: &mut Ui, input: &UiInput) -> Ask {
        self.hud.draw(ui, input, &self.game)
    }

    fn has_menu(&self) -> bool {
        true
    }

    /// Keeps Q and E free for time-of-day cycling and interaction.
    fn fixed_camera(&self) -> bool {
        true
    }

    fn paused(&self) -> bool {
        self.hud.screen == Screen::Paused
    }

    fn has_sound(&self) -> bool {
        true
    }

    fn sound(&mut self, scene: &Scene, sound: &mut Sound, _cam_angle: f32) {
        self.sounds.frame(&self.game, scene, sound);
    }

    fn status(&self) -> String {
        format!("{} · {}/{} views · {}/{} lamps", self.game.time_mode.label(), self.game.visited_count(), tuscany::VIEWPOINTS.len(), self.game.lit_count(), self.game.lamps.len())
    }

    fn stats(&self) -> String {
        format!("{} views, {} lamps lit, {} colliders", self.game.visited_count(), self.game.lit_count(), self.game.world.colliders.len())
    }
}

fn first_screen(args: &Args) -> Screen {
    static PLAYED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    let again = PLAYED.swap(true, std::sync::atomic::Ordering::Relaxed);
    match args.ui.as_deref() {
        _ if again => Screen::Playing,
        Some("title") => Screen::Title,
        Some("pause") => Screen::Paused,
        _ if args.bench || args.script => Screen::Playing,
        _ => Screen::Title,
    }
}

fn play(args: &Args, assets: &Assets) -> Result<(Realmwalker, Scene), String> {
    let start_mode = match args.scene.as_deref().unwrap_or("tuscany") {
        "tuscany" | "golden" => TimeMode::GoldenHour,
        "morning" => TimeMode::Morning,
        "sunset" => TimeMode::Sunset,
        "night" => TimeMode::Night,
        other => return Err(format!("unknown scene '{other}': choose tuscany, morning, sunset, or night")),
    };
    let (game, scene) = Game::new(assets, start_mode, args.day)?;
    let sounds = sounds::Sounds::new(&game);
    Ok((Realmwalker { game, hud: Hud::new(first_screen(args)), pilot: Pilot::new(), sounds }, scene))
}

fn make(args: &Args, assets: &Assets) -> Result<Setup, String> {
    let (play, scene) = play(args, assets)?;
    Ok(Setup { play: Some(Box::new(play)), keep_in: true, scale: 3.0, tilt: 30.0, ..Setup::new(scene) })
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    app::main_with(&PACKS, "Realmwalker — Tuscany", &format!("{HELP}{}", app::OPTIONS), &|_| false, &make);
}

#[cfg(target_arch = "wasm32")]
fn main() {
    app::web_with(&PACKS, "Realmwalker — Tuscany", include_bytes!("../../target/realmwalker-assets.pack"), &make);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    const DT: f32 = 1.0 / 60.0;

    fn start(list: &str) -> (Realmwalker, Scene, Assets) {
        let args = app::parse(list.split_whitespace().map(str::to_string), "").unwrap();
        let assets = susuki::assets::load_packs(&PACKS.map(Path::new), None).unwrap();
        let (play, scene) = play(&args, &assets).unwrap();
        (play, scene, assets)
    }

    fn frame(p: &mut Realmwalker, scene: &mut Scene, assets: &Assets, keys: &Keys, input: UiInput) -> Ask {
        if !p.paused() {
            p.update(scene, assets, keys, 0.0, DT);
        }
        let mut ui = Ui::default();
        ui.clear([533.0, 300.0]);
        p.ui(&mut ui, &UiInput { dt: DT, ..input })
    }

    #[test]
    fn pause_and_resume() {
        let (mut p, mut scene, assets) = start("--bench");
        let back = UiInput { back: true, ..UiInput::default() };
        frame(&mut p, &mut scene, &assets, &Keys::default(), back);
        let at = p.game.clock;
        for _ in 0..20 {
            frame(&mut p, &mut scene, &assets, &Keys::default(), UiInput::default());
        }
        assert!(p.paused() && p.game.clock == at);
        frame(&mut p, &mut scene, &assets, &Keys::default(), back);
        frame(&mut p, &mut scene, &assets, &Keys::default(), UiInput::default());
        assert!(!p.paused() && p.game.clock > at);
    }

    #[test]
    fn cycle_time_mode_with_q() {
        let (mut p, mut scene, assets) = start("--bench");
        assert_eq!(p.game.time_mode, TimeMode::GoldenHour);
        let mut q = Keys::default();
        q.skills[0] = true;
        frame(&mut p, &mut scene, &assets, &q, UiInput::default());
        assert_eq!(p.game.time_mode, TimeMode::Sunset);
        frame(&mut p, &mut scene, &assets, &Keys::default(), UiInput::default());
        frame(&mut p, &mut scene, &assets, &q, UiInput::default());
        assert_eq!(p.game.time_mode, TimeMode::Night);
        assert_eq!(p.game.lit_count(), tuscany::LAMPS.len());
    }
}
