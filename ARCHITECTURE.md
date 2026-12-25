# ARCHITECTURE.md — Hello World (Tuscany, Susuki)

Structural diary covering module seams, responsibilities, data flow, and build/deploy boundaries.

## Module Map

```mermaid
flowchart LR
  subgraph Assets["Asset Pipeline (Node, zero deps)"]
    BitStudio["bit.studio/ (chibi.png, game_side_scrolling.mp4)"] --> FlatSprites["hello_world/assets/sprites/ (ren.png, ren-side.png, sprites.json)"]
    TuscArt["hello_world/art/tuscany.html"] --> Export["susuki/tools/export.js"]
    Export --> PackDir["hello_world/assets/ (objects.json, sheets/, ref/)"]
    TileGen["hello_world/make-tiles.js & make-valley-tiles.js"] --> GroundPng["hello_world/assets/tiles/ (ground.png, valley.png)"]
  end

  subgraph Engine["Susuki Submodule (WebGPU / wgpu)"]
    SusukiCore["susuki/src/ (app, scene, sprites, tiles, collide, ui, sound, files)"]
    SharedPack["susuki/assets/"]
  end

  subgraph Game["Hello World Binary Crate (hello_world/src/)"]
    Main["main.rs (Play trait + entry points)"] --> GameMod["game.rs (free-roam state, TimeMode & ren sprite)"]
    Main --> HudMod["hud.rs (16-bit UI & cards)"]
    Main --> PilotMod["pilot.rs (--bench explorer)"]
    Main --> SoundMod["sounds.rs (procedural audio)"]
    GameMod --> TuscanyMod["tuscany.rs (world builder & TileMap)"]
  end

  SharedPack --> SusukiCore
  PackDir --> SusukiCore
  FlatSprites --> SusukiCore
  GroundPng --> TuscanyMod
  SusukiCore --> Main
```

## Module Responsibilities & Boundaries

| Path | Responsibility | Boundary Notes |
| --- | --- | --- |
| `hello_world/src/main.rs` | Wires `susuki::app::main_with` (native) and `app::web_with` (WASM); implements `Play` trait (`fixed_camera() == true` to keep `Q`/`E` for game actions) | Holds unit tests (`pause_and_resume`, `cycle_time_mode_with_q`); loads packs in order `["susuki/assets", "hello_world/assets"]` |
| `hello_world/src/tuscany.rs` | Deterministic world builder (`1440×1440` px): `TileMap` ground, piazza, Villa del Sole, NW farmhouse, cypress avenue, olive grove, Chianti vineyard, well, lamps, NPCs, colliders | Reads `hello_world/assets/tiles/ground.png` via `TileSheet::load` (works on disk and in WASM pack via `susuki::files`) |
| `hello_world/src/game.rs` | Pure exploration rules: walking/jogging, collision sliding, `TimeMode` cycling (`Q`), viewpoint discovery, NPC dialogue cards, lamp toggling, lighting updates, `ren` flat sprite animation | No timer or fail state; updates `Scene::sprites` (Ren), `Scene::objects`, `lights`, `pushers`, `day` |
| `hello_world/src/hud.rs` | Minimal 16-bit overlay: time badge, viewpoint counter, floating `[E]` prompt, wrapped 2-line postcard/dialogue card, Title & Pause menus | Draws solely via `susuki::ui::Ui`; no game-rule mutation beyond screen transitions and returning `Ask` |
| `hello_world/src/pilot.rs` | Automated `--bench` explorer walking from Cypress Avenue to Piazza della Fonte, Marco, lamp, and Villa del Sole | Emits `PASS`/`FAIL` invariants without opening a window |
| `hello_world/src/sounds.rs` | Procedural audio clips (stone footsteps, viewpoint chime, lamp click) using `susuki::sound` | Triggered by state deltas (`walking`, `visited_count`, `lamp_toggles`) |

## Build & Deployment Seams

- **Native asset pack**: `cargo run --release -- --pack target/hello_world-assets.pack` recursively bundles `susuki/assets/` and `hello_world/assets/` (including `sprites/ren.png` and `tiles/ground.png`) for WASM via `include_bytes!`.
- **Browser bundle**: `node hello_world/build-web.js` runs `--pack`, builds `wasm32-unknown-unknown` release, and runs `wasm-bindgen 0.2.130` into `hello_world/web/pkg/` (git-ignored).
- **GitHub Pages CI**: `.github/workflows/pages.yml` checks out `susuki` with sparse checkout (`!examples/viraj/**`), builds WASM, and copies `hello_world/web/*`, `.nojekyll`, and `CREDITS.md` straight to `_site/` (served at `https://ntwkkm.github.io/hello_world/`).
- **Legacy boundary**: Root `index.html`, `src/`, `assets/`, `sw.js`, `server.js`, `package.json`, `bun.lock`, `qa/`, `tools/` were removed in `e646f1d`; original source character files live in `bit.studio/` and `hello_world/art/reference/`.

## Key Runtime Contracts

- `susuki/assets` and `hello_world/assets` must never share duplicate object or sprite IDs unless configured with `"replace"`.
- `hello_world/art/*.html` helper functions used by `OBJECTS` must stay inside `//CORE-START` .. `//CORE-END` because `susuki/tools/export.js` evaluates only that block plus `OBJECTS`.
- Browser builds must never touch `std::fs`; all asset, sprite, and tile reads go through `susuki::files`.
- `TimeMode::auto_lamps()` turns all piazza lamps on automatically when switching into `Sunset` or `Night`.
