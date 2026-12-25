# ARCHITECTURE.md — Realmwalker (Tuscany, Susuki)

Structural diary covering module seams, responsibilities, data flow, and build/deploy boundaries.

## Module Map

```mermaid
flowchart LR
  subgraph Assets["Asset Pipeline (Node, zero deps)"]
    RenArt["realmwalker/art/ren.html"] --> Export["susuki/tools/export.js"]
    TuscArt["realmwalker/art/tuscany.html"] --> Export
    Export --> PackDir["realmwalker/assets/ (objects.json, sheets/, ref/)"]
    TileGen["realmwalker/make-tiles.js"] --> GroundPng["realmwalker/assets/tiles/ground.png"]
  end

  subgraph Engine["Susuki Submodule (WebGPU / wgpu)"]
    SusukiCore["susuki/src/ (app, scene, tiles, collide, ui, sound, files)"]
    SharedPack["susuki/assets/"]
  end

  subgraph Game["Realmwalker Binary Crate (realmwalker/src/)"]
    Main["main.rs (Play trait + entry points)"] --> GameMod["game.rs (free-roam state & TimeMode)"]
    Main --> HudMod["hud.rs (16-bit UI & cards)"]
    Main --> PilotMod["pilot.rs (--bench explorer)"]
    Main --> SoundMod["sounds.rs (procedural audio)"]
    GameMod --> TuscanyMod["tuscany.rs (world builder & TileMap)"]
  end

  SharedPack --> SusukiCore
  PackDir --> SusukiCore
  GroundPng --> TuscanyMod
  SusukiCore --> Main
```

## Module Responsibilities & Boundaries

| Path | Responsibility | Boundary Notes |
| --- | --- | --- |
| `realmwalker/src/main.rs` | Wires `susuki::app::main_with` (native) and `app::web_with` (WASM); implements `Play` trait (`fixed_camera() == true` to keep `Q`/`E` for game actions) | Holds unit tests (`pause_and_resume`, `cycle_time_mode_with_q`); loads packs in order `["susuki/assets", "realmwalker/assets"]` |
| `realmwalker/src/tuscany.rs` | Deterministic world builder (`1440×1440` px): `TileMap` ground, piazza, Villa del Sole, NW farmhouse, cypress avenue, olive grove, Chianti vineyard, well, lamps, NPCs, colliders | Reads `realmwalker/assets/tiles/ground.png` via `TileSheet::load` (works on disk and in WASM pack via `susuki::files`) |
| `realmwalker/src/game.rs` | Pure exploration rules: walking/jogging, collision sliding, `TimeMode` cycling (`Q`), viewpoint discovery, NPC dialogue cards, lamp toggling, lighting updates | No timer or fail state; owns `Game` mutations and updates `Scene::objects`, `lights`, `pushers`, `day` |
| `realmwalker/src/hud.rs` | Minimal 16-bit overlay: time badge, viewpoint counter, floating `[E]` prompt, wrapped 2-line postcard/dialogue card, Title & Pause menus | Draws solely via `susuki::ui::Ui`; no game-rule mutation beyond screen transitions and returning `Ask` |
| `realmwalker/src/pilot.rs` | Automated `--bench` explorer walking from Cypress Avenue to Piazza della Fonte, Marco, lamp, and Villa del Sole | Emits `PASS`/`FAIL` invariants without opening a window |
| `realmwalker/src/sounds.rs` | Procedural audio clips (stone footsteps, viewpoint chime, lamp click) using `susuki::sound` | Triggered by state deltas (`walking`, `visited_count`, `lamp_toggles`) |

## Build & Deployment Seams

- **Native asset pack**: `cargo run --release -- --pack target/realmwalker-assets.pack` recursively bundles `susuki/assets/` and `realmwalker/assets/` (including `tiles/ground.png`) for WASM via `include_bytes!`.
- **Browser bundle**: `node realmwalker/build-web.js` runs `--pack`, builds `wasm32-unknown-unknown` release, and runs `wasm-bindgen 0.2.130` into `realmwalker/web/pkg/` (git-ignored).
- **GitHub Pages CI**: `.github/workflows/pages.yml` checks out `susuki` with sparse checkout (`!examples/viraj/**`), builds WASM, and copies `realmwalker/web/*`, `.nojekyll`, and `CREDITS.md` straight to `_site/` (served at `https://ntwkkm.github.io/hello_world/`).
- **Legacy boundary**: Root `index.html`, `src/`, `assets/`, `sw.js`, `server.js`, `package.json`, `bun.lock`, `qa/`, `tools/` were removed in `e646f1d`; only Ren's original reference sprites remain under `realmwalker/art/reference/`.

## Key Runtime Contracts

- `susuki/assets` and `realmwalker/assets` must never share duplicate object IDs unless exported with `--replace`.
- `realmwalker/art/*.html` helper functions used by `OBJECTS` must stay inside `//CORE-START` .. `//CORE-END` because `susuki/tools/export.js` evaluates only that block plus `OBJECTS`.
- Browser builds must never touch `std::fs`; all asset and tile reads go through `susuki::files`.
- `TimeMode::auto_lamps()` turns all piazza lamps on automatically when switching into `Sunset` or `Night`.
