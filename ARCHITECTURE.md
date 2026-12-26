# ARCHITECTURE.md — Hello World (Tuscany, Susuki)

Structural diary covering module seams, responsibilities, data flow, and build/deploy boundaries.

## Module Map

```mermaid
flowchart LR
  subgraph Assets["Asset Pipeline (Node, zero deps)"]
    BitStudio["bit.studio/ (chibi.png, game_side_scrolling.mp4)"] --> FlatSprites["hello_world/assets/sprites/ (52 sheets, sprites.json)"]
    NanoBanana["hello_world/art/nanobanana/ (11 overrides + manifest.json)"] --> MakeAssets["hello_world/tools/make_assets.py"]
    MakeAssets --> FlatSprites
    TuscArt["hello_world/art/tuscany.html"] --> Export["susuki/tools/export.js"]
    Export --> PackDir["hello_world/assets/ (objects.json, sheets/, ref/)"]
    TileGen["hello_world/make-*-tiles.js"] --> GroundPng["hello_world/assets/tiles/ (ground, valley, coast, cellar)"]
  end

  subgraph Engine["Susuki Submodule (WebGPU / wgpu)"]
    SusukiCore["susuki/src/ (app, scene, sprites, tiles, collide, ui, sound, files)"]
    SharedPack["susuki/assets/"]
  end

  subgraph Game["Hello World Binary Crate (hello_world/src/)"]
    Main["main.rs (Play trait + frame hook)"] --> GameMod["game.rs (4-zone state, parallax FX, platforming)"]
    Main --> HudMod["hud.rs (16-bit UI, exit arrows & cards)"]
    Main --> PilotMod["pilot.rs (--bench 4-zone explorer)"]
    Main --> SoundMod["sounds.rs (procedural audio)"]
    GameMod --> WorldMod["world.rs (Zone, Platform, Exit, SignSpec)"]
    GameMod --> TuscanyMod["tuscany.rs (2.5D Tuscany Village)"]
    GameMod --> ValleyMod["valley.rs (2D Via della Valle)"]
    GameMod --> CoastMod["coast.rs (2.5D Belvedere Coast)"]
    GameMod --> CellarMod["cellar.rs (2D Old Aqueduct & Cellar)"]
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
| `hello_world/src/main.rs` | Wires `susuki::app::main_with` / `app::web_with` and `Play` (`fixed_camera() == true`, `Play::frame` parallax & FX) | Unit tests for pause, `Q` time cycling, 4-zone `C` cycle, one-way platform landing, and `--day` sync |
| `hello_world/src/world.rs` | Shared domain primitives: `Zone`, `Platform`, `Exit`, `SignSpec` | Keeps zone metadata and exit math free of circular dependencies |
| `hello_world/src/tuscany.rs` | 2.5D Tuscany Village (`1440×1440`, `30°`): piazza, villa, vineyard with blended gravel edge, flat NPCs & café/flower props | Exits east to `Valley` and NE cellar arch to `Cellar` |
| `hello_world/src/valley.rs` | 2D Via della Valle (`2880×5120`, `10°`): 100% upright flat sprites, Nano Banana panoramic sky/hills parallax, 4 one-way platforms | Eliminates 10° voxel slicing gaps; exits west to `Tuscany` and east to `Coast` |
| `hello_world/src/coast.rs` | 2.5D Belvedere Coast (`1440×1200`, `30°`): harbor quay, piers, boats, lighthouse, café terrace, gulls & ripples | Exits west to `Valley` and north sea-gate arch to `Cellar` |
| `hello_world/src/cellar.rs` | 2D Old Aqueduct & Wine Cellar (`2400×5120`, `10°`): brick vault parallax, aqueduct arch, barrels, catwalks, cistern water, sconces | Exits west to `Tuscany` and east sea-gate to `Coast` |
| `hello_world/src/game.rs` | Four-zone state (`alt_scenes: [Option<Scene>; 4]`), fade transitions, cozy one-way platforming, `render_frame` parallax/halos/fireflies/leaves/gulls/ripples | No timer/fail state; derives `TimeMode` from `--day` when supplied |
| `hello_world/src/hud.rs` | Minimal 16-bit overlay: time/zone badges, ASCII `zone/total VIEWS` counter, floating `[E]` prompts, exit arrows, postcard/dialogue/signpost cards | Uses ASCII-only separator (`|`) matching Susuki bitmap font coverage |
| `hello_world/src/pilot.rs` | Automated `--bench` explorer walking `Tuscany -> Valley -> Coast -> Cellar` | Verifies 20 views, 9 NPCs, 26 lamps/sconces, collision depth `0.0000`, and 2D jump |
| `hello_world/src/sounds.rs` | Procedural audio clips (footsteps, chime, lamp click, jump, zone shift) | Triggered by state deltas |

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
