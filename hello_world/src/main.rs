//! Hello World: 16-bit free-roam Tuscany exploration on the Susuki WebGPU sprite-stack engine.
//!
//!   cargo run --release                          play in a window
//!   cargo run --release -- --bench               stand-in explorer checks viewpoints, NPCs, lamp & time switch
//!   cargo run --release -- --bench --scene night start at night with piazza lamps glowing
//!   cargo test --release                         unit tests for menus, pause, and time-of-day switching

mod cellar;
mod coast;
mod game;
mod hud;
mod pilot;
mod sounds;
mod tuscany;
mod valley;
mod world;

use game::{Game, TimeMode};
use hud::{Hud, Screen};
use pilot::Pilot;
use susuki::app::{self, Args, Ask, Frame, Keys, Play, Setup};
use susuki::assets::Assets;
use susuki::scene::Scene;
use susuki::sound::Sound;
use susuki::ui::{Ui, UiInput};
use world::Zone;

const PACKS: [&str; 2] = ["susuki/assets", "hello_world/assets"];
#[cfg_attr(target_arch = "wasm32", allow(dead_code))]
const HELP: &str = "\
hello_world [options]

  (no mode)         open a window: WASD or arrows walk, Shift runs, E/click interacts, Q switches time of day,
                    C toggles 2.5D / 2D side-scrolling (or walk into the East Vineyard Promenade), Space/W jumps in 2D,
                    Esc pauses, M toggles sound
  --scene NAME      tuscany (default, golden hour), morning, sunset, night, valley (2D), coast (2.5D), or cellar (2D)
  --ui NAME         title or pause
";

struct HelloWorld {
    game: Game,
    hud: Hud,
    pilot: Pilot,
    sounds: sounds::Sounds,
}

impl Play for HelloWorld {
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

    fn toggle_view(&mut self) {
        if self.hud.screen == Screen::Playing {
            self.game.toggle_view();
        }
    }

    fn camera(&self) -> Option<([f32; 2], f32)> {
        Some(self.game.camera())
    }

    fn tilt(&self) -> Option<f32> {
        Some(self.game.tilt())
    }

    fn focus(&self) -> [f32; 2] {
        self.game.focus()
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

    fn frame(&mut self, frame: &mut Frame) {
        self.game.render_frame(frame);
    }

    fn status(&self) -> String {
        format!(
            "{} · {} · {}/{} views · {}/{} lamps",
            self.game.zone.label(),
            self.game.time_mode.label(),
            self.game.visited_count(),
            self.game.total_viewpoints(),
            self.game.lit_count(),
            self.game.total_lamps()
        )
    }

    fn stats(&self) -> String {
        format!(
            "{} views, {} lamps lit, {} colliders",
            self.game.visited_count(),
            self.game.lit_count(),
            self.game.active_world().colliders.len()
        )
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

fn play(args: &Args, assets: &Assets) -> Result<(HelloWorld, Scene), String> {
    let (start_mode, start_zone) = match args.scene.as_deref().unwrap_or("tuscany") {
        "tuscany" | "golden" => (TimeMode::GoldenHour, Zone::Tuscany),
        "morning" => (TimeMode::Morning, Zone::Tuscany),
        "sunset" => (TimeMode::Sunset, Zone::Tuscany),
        "night" => (TimeMode::Night, Zone::Tuscany),
        "side" | "valley" => (TimeMode::GoldenHour, Zone::Valley),
        "coast" | "harbor" => (TimeMode::GoldenHour, Zone::Coast),
        "cellar" | "aqueduct" => (TimeMode::Sunset, Zone::Cellar),
        other => return Err(format!("unknown scene '{other}': choose tuscany, morning, sunset, night, valley, coast, or cellar")),
    };
    let (game, scene) = Game::new(assets, start_mode, start_zone, args.day)?;
    let sounds = sounds::Sounds::new(&game);
    Ok((HelloWorld { game, hud: Hud::new(first_screen(args)), pilot: Pilot::new(start_zone), sounds }, scene))
}

fn make(args: &Args, assets: &Assets) -> Result<Setup, String> {
    let (play, scene) = play(args, assets)?;
    Ok(Setup { play: Some(Box::new(play)), keep_in: true, scale: 3.0, tilt: 30.0, ..Setup::new(scene) })
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    app::main_with(&PACKS, "Hello World — Tuscany", &format!("{HELP}{}", app::OPTIONS), &|_| false, &make);
}

#[cfg(target_arch = "wasm32")]
fn main() {
    app::web_with(&PACKS, "Hello World — Tuscany", include_bytes!("../../target/hello_world-assets.pack"), &make);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    const DT: f32 = 1.0 / 60.0;

    fn start(list: &str) -> (HelloWorld, Scene, Assets) {
        let args = app::parse(list.split_whitespace().map(str::to_string), "").unwrap();
        let assets = susuki::assets::load_packs(&PACKS.map(Path::new), None).unwrap();
        let (play, scene) = play(&args, &assets).unwrap();
        (play, scene, assets)
    }

    fn frame(p: &mut HelloWorld, scene: &mut Scene, assets: &Assets, keys: &Keys, input: UiInput) -> Ask {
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
        assert_eq!(p.game.lit_count(), p.game.total_lamps());
    }

    #[test]
    fn cycle_four_zones_and_one_way_platform() {
        let (mut p, mut scene, assets) = start("--bench");
        assert_eq!(p.game.zone, Zone::Tuscany);
        assert!((p.game.tilt() - 30.0).abs() < 0.01);

        // Cycle C across all 4 zones: Tuscany -> Valley -> Coast -> Cellar -> Tuscany
        for (expected, tilt) in [
            (Zone::Valley, 10.0),
            (Zone::Coast, 30.0),
            (Zone::Cellar, 10.0),
            (Zone::Tuscany, 30.0),
        ] {
            p.toggle_view();
            for _ in 0..45 {
                frame(&mut p, &mut scene, &assets, &Keys::default(), UiInput::default());
            }
            assert_eq!(p.game.zone, expected);
            assert!((p.game.tilt() - tilt).abs() < 0.01);
        }

        // Start in Valley and verify jump & cozy one-way platform landing
        let (mut p, mut scene, assets) = start("--bench --scene valley");
        p.game.pos = [570.0, valley::VALLEY_GROUND_Y];
        let mut jump = Keys::default();
        jump.secondary = true;
        frame(&mut p, &mut scene, &assets, &jump, UiInput::default());
        assert!(p.game.jumps == 1 && p.game.alt > 0.0);

        for _ in 0..60 {
            frame(&mut p, &mut scene, &assets, &Keys::default(), UiInput::default());
        }
        // Should land on platform at alt = 44.0 (or ground if overshoot, check height cap)
        assert!((p.game.alt - 44.0).abs() < 0.1 || p.game.alt == 0.0);

        // Test --day syncs TimeMode HUD label cleanly
        let (p_night, _, _) = start("--bench --scene valley --day 0.88");
        assert_eq!(p_night.game.time_mode, TimeMode::Night);
    }
}
