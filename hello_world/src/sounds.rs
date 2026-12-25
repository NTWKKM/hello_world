//! Quiet Tuscan ambience: gentle stone footsteps, soft chime on discovering a viewpoint or toggling a lamp.

use crate::game::Game;
use crate::tuscany::dist;
use std::f32::consts::TAU;
use susuki::scene::Scene;
use susuki::sound::{Clip, Filter, Noise, Sound, RATE};

const STRIDE: f32 = 24.0;

fn make(secs: f32, mut f: impl FnMut(f32) -> f32) -> Clip {
    let n = (secs * RATE as f32) as usize;
    (0..n).map(|i| (f(i as f32 / RATE as f32) * (i as f32 / 60.0).min((n - i) as f32 / 400.0).min(1.0)).clamp(-1.0, 1.0)).collect()
}

fn chime(secs: f32, notes: &[(f32, f32)]) -> Clip {
    let one = |t: f32, hz: f32| ((t * hz * TAU).sin() + 0.25 * (t * hz * 2.5 * TAU).sin() * (-t * 7.0).exp()) * 0.2 * (-t * 2.8).exp();
    make(secs, |t| notes.iter().filter(|n| t >= n.0).map(|n| one(t - n.0, n.1)).sum())
}

pub struct Sounds {
    step: Clip,
    chime: Clip,
    lamp: Clip,
    jump: Clip,
    shift: Clip,
    was: [f32; 2],
    walked: f32,
    visited: usize,
    toggles: usize,
    jumps: usize,
    view_switches: usize,
    noise: Noise,
}

impl Sounds {
    pub fn new(game: &Game) -> Sounds {
        let (mut noise, mut f) = (Noise(29), Filter::default());
        Sounds {
            step: make(0.11, |t| f.step(noise.next(), 1500.0, 1.2)[1] * (t / 0.025).min(1.0) * (-t * 36.0).exp() * 0.45),
            chime: chime(1.4, &[(0.0, 523.0), (0.12, 659.0), (0.24, 784.0)]),
            lamp: chime(0.9, &[(0.0, 440.0), (0.08, 659.0)]),
            jump: make(0.16, |t| ((t * (280.0 + 420.0 * t) * TAU).sin()) * 0.18 * (-t * 14.0).exp()),
            shift: chime(0.7, &[(0.0, 392.0), (0.09, 587.0)]),
            was: game.pos,
            walked: STRIDE * 0.5,
            visited: 0,
            toggles: 0,
            jumps: 0,
            view_switches: 0,
            noise: Noise(81),
        }
    }

    pub fn frame(&mut self, game: &Game, scene: &Scene, sound: &mut Sound) {
        sound.weather(scene, game.pos, 0.5);
        if game.walking && game.alt <= 1.0 {
            self.walked += dist(game.pos, self.was);
            if self.walked > STRIDE {
                self.walked = 0.0;
                sound.play(&self.step, 0.32, 0.0, 1.0 + 0.08 * self.noise.next());
            }
        }
        self.was = game.pos;
        if game.visited_count() > self.visited {
            self.visited = game.visited_count();
            sound.play(&self.chime, 0.45, 0.0, 1.0);
        }
        if game.lamp_toggles > self.toggles {
            self.toggles = game.lamp_toggles;
            sound.play(&self.lamp, 0.4, 0.0, 1.0);
        }
        if game.jumps > self.jumps {
            self.jumps = game.jumps;
            sound.play(&self.jump, 0.36, 0.0, 1.0);
        }
        if game.view_switches > self.view_switches {
            self.view_switches = game.view_switches;
            sound.play(&self.shift, 0.35, 0.0, 1.0);
        }
    }
}
