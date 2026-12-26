# CONTEXT.md — Vocabulary & Bounded Contexts

Canonical terms and domain language used across code, art assets, and docs in **Hello World — Tuscany**.

## Core Domain Terms

| Term | Definition | Code / Asset Identifier |
| --- | --- | --- |
| **Ren** | Main playable character using the original full-color `bit.studio` sprite sheet (`bit.studio/game_pacman.mp4` / `hello_world/art/reference/chibi.png`): short dark hair, black-rimmed glasses, white shirt with red/green horizontal stripes, cream tote bag with black strap, charcoal pants — no scarf | `ren` flat sprite (`hello_world/assets/sprites/ren.png`, `sprites.json`) |
| **Ren (Side-Scrolling)** | 2D side-scrolling pixel-art sprite extracted from `bit.studio/game_side_scrolling.mp4` (`idle`, `walk`, `run`, `jump` × 2 dirs) | `ren-side` flat sprite (`hello_world/assets/sprites/ren-side.png`, `sprites.json`) |
| **Zone** | Four interconnected regions forming a loop: `Tuscany` (`2.5D`, `1440×1440`), `Valley` (`2D`, `2880×5120`), `Coast` (`2.5D`, `1440×1200`), and `Cellar` (`2D`, `2400×5120`); linked via physical archways or cycled with `C` | `enum Zone` (`world.rs`) |
| **Belvedere Coast** | Sunlit Italian Riviera harbor plaza east of Via della Valle with lighthouse, fishing piers, bobbing boats, café umbrellas, seagulls, water ripples, 5 views, 2 NPCs (Chiara, Bruno), and 6 harbor lamps | `hello_world/src/coast.rs`, `coast.png` |
| **Old Aqueduct & Wine Cellar** | Subterranean Roman brick vaults and aqueduct bridge linking Tuscany's courtyard well to Belvedere Coast's sea-gate; 5 one-way platforms, cistern water, 6 glowing sconces, 4 views, 2 NPCs (Elena, Gino) | `hello_world/src/cellar.rs`, `cellar.png` |
| **One-Way Platform** | Cozy non-punitive elevated ledge/catwalk/aqueduct surface in 2D scenes (`Space`/`W` jumps up, `S+Space` drops cleanly through, zero fall damage) | `struct Platform` (`world.rs`) |
| **Nano Banana Pipeline** | Drop-in art override directory (`hello_world/art/nanobanana/`) with `11` generated 16-bit assets (`valley-sky`, `cellar-bg`, `villa`, `lighthouse`, `flower-cart`, `cafe-table`, `cypress`, `olive`, `arch`, `barrel-stack`, `aqueduct-arch`) processed into `hello_world/assets/sprites/` | `hello_world/tools/make_assets.py`, `manifest.json` |
| **Free-Roam Sandbox** | Non-punitive exploration mode with no countdown timer, no health, and no game-over state | `hello_world/src/game.rs` |
| **TimeMode** | Discrete time-of-day presets cycled with `Q`: `Morning` (`0.34`), `GoldenHour` (`0.68`, default start), `Sunset` (`0.76`), `Night` (`0.88`) | `enum TimeMode` (`game.rs`) |
| **Viewpoint** | Scenic landmark Ren inspects with `E` / `J` / `F` / Click (`Space` too in 2.5D) to open a postcard note (`20` total: 6 Tuscany + 5 Valley + 5 Coast + 4 Cellar) | `VIEWPOINTS`, `VALLEY_VIEWPOINTS`, `COAST_VIEWPOINTS`, `CELLAR_VIEWPOINTS` |
| **Signpost** | Diegetic wooden directional post explaining zone connections (`E` opens sign card) | `struct SignSpec` (`world.rs`) |
| **Card** | Temporary bottom postcard, NPC dialogue, or signpost overlay; dismissed by re-pressing interact or walking out of reach | `enum Card` (`game.rs`) |
| **Piazza della Fonte** | Central travertine cobblestone square with octagonal turquoise fountain, inlaid terracotta medallions, benches, and drains | `PIAZZA` (`[720.0, 720.0]`) |
| **Villa del Sole** | Main sunlit ochre-stucco Tuscan villa north of the piazza with terracotta barrel-tile roof, sage shutters, and geranium flower boxes | `villa` paint `0` (`[720.0, 412.0]`) |
| **Cypress Avenue** | Wide southern limestone-gravel approach framed by twin courtyard arches and towering Italian cypress trees | `START` (`[720.0, 990.0]`), `cypress@1.3` |
| **Olive Grove** | Western hillside terrace dotted with gnarled silvery-green olive trees and travertine stepping stones | `olive`, `olive@1.3` |
| **Chianti Vineyard** | Eastern tilled sienna-soil rows with wooden grapevine trellises and hanging purple grape clusters | `vine`, `TILE_FURROW` |
| **NPC Villagers** | Nine cozy flat pixel-art locals (2-frame idle breathing matching Ren's outlined 16-bit style) | `Marco`, `Lucia`, `Matteo` (Tuscany) · `Sofia`, `Lorenzo` (Valley) · `Chiara`, `Bruno` (Coast) · `Elena`, `Gino` (Cellar) |
| **Piazza Lamp** | Toggleable wrought-iron or bronze street lamppost; unlit/lit states swap between two distinct object defs because `emissive` is baked per definition | `tuscany-lamp`, `tuscany-lamp-lit` (`LAMPS`) |

## Naming & Pack Conventions

- **Asset packs**: `susuki/assets` (shared base, pack 0) layered beneath `hello_world/assets` (game-specific, pack 1).
- **Ground tiles**: 1-indexed `16×16` px squares in `hello_world/assets/tiles/ground.png` (4×4 grid). `Tile 11` = sunlit meadow with wildflowers, `Tile 16` = base meadow grass, `Tiles 1–4` = travertine cobbles, `Tiles 5–7` = gravel lane, `Tiles 8, 10` = terracotta patio, `Tile 9` = vineyard soil.
- **Controls terminology**: `interact` (`E`/`J`/`Space`/`F`/Click), `time` (`Q`), `walk` (`WASD`/Arrows), `jog` (`Shift`), `pause` (`Esc`).
