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
| `hello_world/src/tuscany.rs` | World builder: piazza, Villa del Sole, cypress lane, olive grove, vineyard, fountain, well, lamps, NPCs, tile map |
| `hello_world/src/game.rs` | Free-roam rules (no timer/loss state), time-of-day switching (`Q`), viewpoints, NPC dialogue, lamp toggling, `ren` flat sprite |
| `hello_world/src/hud.rs` | Minimal 16-bit UI: time badge, viewpoint counter, floating `[E]` prompt, postcard/dialogue card, title/pause menus |
| `hello_world/src/pilot.rs` | Automated `--bench` explorer and PASS/FAIL invariant checks |
| `hello_world/src/sounds.rs` | Procedural footsteps, viewpoint chime, and lamp toggle sounds |
| `hello_world/art/tuscany.html` | Voxel sprite-stack sources for Tuscany architecture, foliage, fountain, lamps, well, pots, bench, NPCs |
| `hello_world/art/reference/` | Preserved original Ren sprites (`base.png`, `hero_dirs.*`, `side.*`, `top_down.*`, `chibi.*`, `portrait_ren_*.jpg`) |
| `hello_world/make-tiles.js` | Pure Node generator for `hello_world/assets/tiles/ground.png` (16x16 px, 4x4 sheet) |
| `hello_world/assets/` | Exported asset pack (`objects.json`, `sheets/`, `ref/`, `sprites/`, `tiles/ground.png`) — generated, do not edit by hand |
| `hello_world/build-web.js` | Packs assets and builds WASM into `hello_world/web/pkg/` |
| `hello_world/web/` | Static site deployed straight to GitHub Pages root via `.github/workflows/pages.yml` |

## Commands

Run from the repository root. **Always use `--bench` for automated runs — never open a game window without telling the user.**

```sh
# Regenerate ground tiles (if make-tiles.js changes)
node hello_world/make-tiles.js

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
| `E` / `J` / `Space` / `F` / Click | Inspect viewpoint, talk to NPC, or toggle lamp (also closes active card) |
| `Q` | Cycle time of day (`Morning` → `Golden Hour` → `Sunset` → `Night`) |
| `Esc` | Pause / Resume menu |
| `M` | Toggle sound |

Susuki engine keys (`N`, `B`, `P`, `L`, `O`, `0`–`4`) also work as documented in `susuki/AGENTS.md`.

## Conventions

- Keep exploration cozy and **non-punitive**: no fail timer, no game-over state.
- When editing `hello_world/art/*.html`, keep everything inside `//CORE-START` .. `//CORE-END` intact (exporter evaluates only that block plus `OBJECTS`), then re-run `node susuki/tools/export.js`.
- Always inspect generated screenshots in `out/` before concluding visual changes.
- Do not reintroduce legacy root JS game files (`index.html`, `src/`, `package.json`, `sw.js`). GitHub Pages publishes `hello_world/web/*` directly at `/`.
- Browser builds must read files through `susuki::files` (packed into `target/hello_world-assets.pack`), never `std::fs`.
