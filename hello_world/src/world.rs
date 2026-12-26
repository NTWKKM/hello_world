//! Shared multi-zone open-world types for Hello World:
//! Four interconnected zones combining 2.5D top-down village/harbor plazas with 2D side-scrolling
//! panoramic roads and vaulted cellars (cozy one-way platforming, zero fall damage).


/// All four interconnected open-world zones.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash)]
pub enum Zone {
    Tuscany = 0,
    Valley = 1,
    Coast = 2,
    Cellar = 3,
}

impl Zone {
    pub fn idx(self) -> usize {
        self as usize
    }

    pub fn next(self) -> Zone {
        match self {
            Zone::Tuscany => Zone::Valley,
            Zone::Valley => Zone::Coast,
            Zone::Coast => Zone::Cellar,
            Zone::Cellar => Zone::Tuscany,
        }
    }

    pub fn is_side_scroll(self) -> bool {
        matches!(self, Zone::Valley | Zone::Cellar)
    }

    pub fn label(self) -> &'static str {
        match self {
            Zone::Tuscany => "2.5D TUSCANY",
            Zone::Valley => "2D VALLEY",
            Zone::Coast => "2.5D COAST",
            Zone::Cellar => "2D CELLAR",
        }
    }

    pub fn banner(self) -> &'static str {
        match self {
            Zone::Tuscany => "TUSCANY VILLAGE (2.5D) | E: INTERACT | Q: TIME | C: NEXT ZONE",
            Zone::Valley => "VIA DELLA VALLE (2D) | A/D: MOVE | SPACE: JUMP | S+SPACE: DROP",
            Zone::Coast => "BELVEDERE COAST (2.5D) | HARBOR PLAZA & LIGHTHOUSE",
            Zone::Cellar => "OLD AQUEDUCT & CELLAR (2D) | JUMP ACROSS ARCHES & BARRELS",
        }
    }

    pub fn tilt(self) -> f32 {
        if self.is_side_scroll() {
            10.0
        } else {
            30.0
        }
    }
}

/// Cozy one-way platform used in 2D side-scrolling scenes (`Valley`, `Cellar`).
/// `alt` is height in px above the walkable road ground plane (`alt == 0`).
#[derive(Clone, Copy, Debug)]
pub struct Platform {
    pub x0: f32,
    pub x1: f32,
    pub alt: f32,
}

/// Physical doorway or archway linking two zones in the open world.
#[derive(Clone, Copy, Debug)]
pub struct Exit {
    /// Center position in the current zone.
    pub pos: [f32; 2],
    /// Trigger half-extents `[hx, hy]` around `pos`.
    pub half: [f32; 2],
    /// Label shown floating above the archway when Ren approaches.
    pub label: &'static str,
    /// Destination zone.
    pub to: Zone,
    /// Spawn position `[x, y]` in the destination zone.
    pub spawn: [f32; 2],
    /// Facing direction in the destination zone (`[dx, dy]`).
    pub facing: [f32; 2],
}

impl Exit {
    pub fn contains(&self, p: [f32; 2]) -> bool {
        (p[0] - self.pos[0]).abs() <= self.half[0] && (p[1] - self.pos[1]).abs() <= self.half[1]
    }
}

/// A diegetic wooden or stone signpost guiding explorers between zones.
#[derive(Clone, Copy, Debug)]
pub struct SignSpec {
    pub pos: [f32; 2],
    pub title: &'static str,
    pub text: &'static str,
}
