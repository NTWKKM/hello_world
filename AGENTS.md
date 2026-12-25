# AGENTS.md — Realmwalker (Tuscany, Susuki)

## Overview

**Realmwalker** is a 16-bit free-roam exploration game set in **Tuscany, Italy**, built in Rust on the [Susuki](susuki/AGENTS.md) WebGPU sprite-stack engine and deployed to GitHub Pages root (`https://ntwkkm.github.io/hello_world/`).

The legacy JavaScript / three.js game was removed; the original main character (**Ren**) is preserved under `realmwalker/art/reference/` and recreated as a voxel sprite-stack in `realmwalker/art/ren.html` (exact classic `base.png` look: short dark hair, black-rimmed glasses, white shirt with red/green horizontal stripes, cream tote bag with black strap, charcoal pants, dark shoes — no scarf).

Always follow [`susuki/AGENTS.md`](susuki/AGENTS.md) for engine conventions and invariants.

## Project Layout

| Path | Purpose |
| --- | --- |
| `Cargo.toml` | Binary crate `realmwalker` depending on `susuki` submodule |
| `susuki/` | Susuki engine git submodule (sparse checkout, excludes `examples/viraj/**`) |
| `realmwalker/src/main.rs` | `app::main_with` / `app::web_with` entry point, `Play` impl, unit tests |
| `realmwalker/src/tuscany.rs` | World builder: piazza, Villa del Sole, cypress lane, olive grove, vineyard, fountain, well, lamps, NPCs, tile map |
| `realmwalker/src/game.rs` | Free-roam rules (no timer/loss state), time-of-day switching (`Q`), viewpoints, NPC dialogue, lamp toggling |
| `realmwalker/src/hud.rs` | Minimal 16-bit UI: time badge, viewpoint counter, floating `[E]` prompt, postcard/dialogue card, title/pause menus |
| `realmwalker/src/pilot.rs` | Automated `--bench` explorer and PASS/FAIL invariant checks |
| `realmwalker/src/sounds.rs` | Procedural footsteps, viewpoint chime, and lamp toggle sounds |
| `realmwalker/art/ren.html` | Voxel sprite-stack source for Ren (`ren-idle`, `ren-run`) |
| `realmwalker/art/tuscany.html` | Voxel sprite-stack sources for Tuscany architecture, foliage, fountain, lamps, well, pots, bench, NPCs |
| `realmwalker/art/reference/` | Preserved original Ren sprites (`base.png`, `hero_dirs.*`, `side.*`, `top_down.*`, `chibi.*`, `portrait_ren_*.jpg`) |
| `realmwalker/make-tiles.js` | Pure Node generator for `realmwalker/assets/tiles/ground.png` (16x16 px, 4x4 sheet) |
| `realmwalker/assets/` | Exported asset pack (`objects.json`, `sheets/`, `ref/`, `tiles/ground.png`) — generated, do not edit by hand |
| `realmwalker/build-web.js` | Packs assets and builds WASM into `realmwalker/web/pkg/` |
| `realmwalker/web/` | Static site deployed straight to GitHub Pages root via `.github/workflows/pages.yml` |

## Commands

Run from the repository root. **Always use `--bench` for automated runs — never open a game window without telling the user.**

```sh
# Regenerate ground tiles (if make-tiles.js changes)
node realmwalker/make-tiles.js

# Re-export sprite-stack assets (layered over shared susuki/assets)
node susuki/tools/export.js --out realmwalker/assets --over susuki/assets \
  realmwalker/art/ren.html realmwalker/art/tuscany.html

# Unit tests (no GPU required)
cargo test --release

# Headless exploration check (PASS/FAIL)
cargo run --release -- --bench

# Headless screenshots to out/ (git-ignored)
cargo run --release -- --bench --size 640x360 --frames 120 --shot out/tuscany-golden.png --shot-scale 2
cargo run --release -- --bench --scene night --size 640x360 --frames 120 --shot out/tuscany-night.png --shot-scale 2
cargo run --release -- --bench --scene morning --size 640x360 --frames 120 --shot out/tuscany-morning.png --shot-scale 2

# Browser WASM build (requires wasm32-unknown-unknown + wasm-bindgen-cli 0.2.130)
node realmwalker/build-web.js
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
- When editing `realmwalker/art/*.html`, keep everything inside `//CORE-START` .. `//CORE-END` intact (exporter evaluates only that block plus `OBJECTS`), then re-run `node susuki/tools/export.js`.
- Always inspect generated screenshots in `out/` before concluding visual changes.
- Do not reintroduce legacy root JS game files (`index.html`, `src/`, `package.json`, `sw.js`). GitHub Pages publishes `realmwalker/web/*` directly at `/`.
- Browser builds must read files through `susuki::files` (packed into `target/realmwalker-assets.pack`), never `std::fs`.
