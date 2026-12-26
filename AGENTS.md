# AGENTS.md — Hello World (Tuscany, Susuki)

## Overview

**Hello World** is a 16-bit free-roam exploration game set in **Tuscany, Italy**, built in Rust on the [Susuki](susuki/AGENTS.md) WebGPU sprite-stack engine and deployed to GitHub Pages root (`https://ntwkkm.github.io/hello_world/`).

The legacy JavaScript / three.js game was removed; the original main character (**Ren**) from `bit.studio/` (`bit.studio/game_pacman.mp4` / `hello_world/art/reference/chibi.png`) is packed directly as a 4-direction flat sprite sheet in `hello_world/assets/sprites/ren.png` and rendered natively via Susuki's `Scene::sprites`.

Always follow [`susuki/AGENTS.md`](susuki/AGENTS.md) for engine conventions and invariants.

## Project Layout

| Path | Purpose |
| --- | --- |
| `Cargo.toml` | Binary crate `hello_world` depending on `susuki` submodule |
| `susuki/` | Susuki engine git submodule (sparse checkout, excludes `examples/viraj/**`) |
| `bit.studio/` | Original source main-character art (`base.png`, `game_*.mp4`) |
| `hello_world/src/main.rs` | `app::main_with` / `app::web_with` entry point, `Play` impl, unit tests |
| `hello_world/src/tuscany.rs` | 2.5D Tuscany Village (`1440×1440`, `30°`): piazza, Villa del Sole, cypress lane, olive grove, vineyard, well, lamps, flat NPCs, café/flower props, signposts, exits to Valley & Cellar |
| `hello_world/src/valley.rs` | 2D Via della Valle (`2880×5120`, `10°`): 100% upright flat sprites, Nano Banana parallax panorama, 4 one-way platforms, 5 viewpoints, 2 NPCs, 6 lamps, exits to Tuscany & Coast |
| `hello_world/src/coast.rs` | 2.5D Belvedere Coast / Harbor Plaza (`1440×1200`, `30°`): quay, piers, boats, lighthouse, café terrace, gulls, ripples, 5 viewpoints, 2 NPCs, 6 lamps, exits to Valley & Cellar |
| `hello_world/src/cellar.rs` | 2D Old Aqueduct & Wine Cellar (`2400×5120`, `10°`): brick vaults parallax, Roman aqueduct arch, barrels, catwalks, cistern water, sconces, 4 viewpoints, 2 NPCs, exits to Tuscany & Coast |
| `hello_world/src/world.rs` | Shared `Zone`, `Platform`, `Exit`, and `SignSpec` types |
| `hello_world/src/game.rs` | Four-zone state, fade transitions, one-way platforming (`S+Space` drop), parallax & FX emission in `Play::frame`, `TimeMode` sync with `--day` |
| `hello_world/src/hud.rs` | Minimal 16-bit UI: time/zone badges, `zone/total VIEWS`, floating `[E]` prompts, exit arrow labels, postcard/dialogue/signpost cards, title/pause menus |
| `hello_world/src/pilot.rs` | Automated `--bench` explorer traversing all 4 zones (`Tuscany → Valley → Coast → Cellar`) and PASS/FAIL invariant checks |
| `hello_world/src/sounds.rs` | Procedural footsteps, viewpoint chime, jump, zone transition, and lamp toggle sounds |
| `hello_world/art/nanobanana/` | Real Nano Banana generated source images (`11` overrides) + `manifest.json` prompt/size spec |
| `hello_world/tools/make_assets.py` | Packs Nano Banana overrides (mirror-seamless backdrops, magenta chroma-key cutouts) + procedural pixel-art fallbacks & NPCs into `hello_world/assets/sprites/` |
| `hello_world/make-*-tiles.js` | Pure Node generators for `ground.png`, `valley.png`, `coast.png`, and `cellar.png` |
| `hello_world/art/tuscany.html` | Voxel sprite-stack sources for Tuscany architecture, foliage, fountain, lamps, well, pots, bench, NPCs |
| `hello_world/art/reference/` | Preserved original Ren sprites (`base.png`, `hero_dirs.*`, `side.*`, `top_down.*`, `chibi.*`, `portrait_ren_*.jpg`) |
| `hello_world/make-tiles.js` | Pure Node generator for `hello_world/assets/tiles/ground.png` (16x16 px, 4x4 sheet) |
| `hello_world/assets/` | Exported asset pack (`objects.json`, `sheets/`, `ref/`, `sprites/`, `tiles/ground.png`) — generated, do not edit by hand |
| `hello_world/build-web.js` | Packs assets and builds WASM into `hello_world/web/pkg/` |
| `hello_world/web/` | Static site deployed straight to GitHub Pages root via `.github/workflows/pages.yml` |

## Commands

Run from the repository root. **Always use `--bench` for automated runs — never open a game window without telling the user.**

```sh
# Regenerate ground tiles (if make-*-tiles.js changes)
node hello_world/make-tiles.js
node hello_world/make-valley-tiles.js
node hello_world/make-coast-tiles.js
node hello_world/make-cellar-tiles.js

# Rebuild flat sprite sheets + Nano Banana overrides (keeps bit.studio ren/ren-side)
uv run --with pillow python hello_world/tools/make_assets.py

# Re-export Tuscany sprite-stack assets (layered over shared susuki/assets)
node susuki/tools/export.js --out hello_world/assets --over susuki/assets \
  hello_world/art/tuscany.html

# Unit tests (no GPU required)
cargo test --release

# Headless exploration check (PASS/FAIL)
cargo run --release -- --bench

# Headless screenshots to out/ (git-ignored)
cargo run --release -- --bench --size 640x360 --frames 120 --shot out/tuscany-golden.png --shot-scale 2
cargo run --release -- --bench --scene night --size 640x360 --frames 120 --shot out/tuscany-night.png --shot-scale 2
cargo run --release -- --bench --scene morning --size 640x360 --frames 120 --shot out/tuscany-morning.png --shot-scale 2

# Browser WASM build (requires wasm32-unknown-unknown + wasm-bindgen-cli 0.2.130)
node hello_world/build-web.js
```

## Controls (in game)

| Key | Action |
| --- | --- |
| `WASD` / Arrows | Walk (`Shift` to jog) |
| `Space` / `W` (`S+Space`) | Jump in 2D scenes (`S+Space` drops through one-way platforms) |
| `E` / `J` / `F` / Click | Inspect viewpoint, talk to NPC, read signpost, or toggle lamp/sconce (closes active card) |
| `Q` | Cycle time of day (`Morning` → `Golden Hour` → `Sunset` → `Night`) |
| `C` | Quick-cycle zones (`Tuscany` → `Valley` → `Coast` → `Cellar`) |
| `Esc` | Pause / Resume menu |
| `M` | Toggle sound |

Susuki engine keys (`N`, `B`, `P`, `L`, `O`, `0`–`4`) also work as documented in `susuki/AGENTS.md`.

## Conventions

- Keep exploration cozy and **non-punitive**: no fail timer, no game-over state.
- When editing `hello_world/art/*.html`, keep everything inside `//CORE-START` .. `//CORE-END` intact (exporter evaluates only that block plus `OBJECTS`), then re-run `node susuki/tools/export.js`.
- Always inspect generated screenshots in `out/` before concluding visual changes.
- Do not reintroduce legacy root JS game files (`index.html`, `src/`, `package.json`, `sw.js`). GitHub Pages publishes `hello_world/web/*` directly at `/`.
- Browser builds must read files through `susuki::files` (packed into `target/hello_world-assets.pack`), never `std::fs`.
