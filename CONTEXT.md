# CONTEXT.md — Vocabulary & Bounded Contexts

Canonical terms and domain language used across code, art assets, and docs in **Hello World — Tuscany**.

## Core Domain Terms

| Term | Definition | Code / Asset Identifier |
| --- | --- | --- |
| **Ren** | Main playable character using the original full-color `bit.studio` sprite sheet (`bit.studio/game_pacman.mp4` / `hello_world/art/reference/chibi.png`): short dark hair, black-rimmed glasses, white shirt with red/green horizontal stripes, cream tote bag with black strap, charcoal pants — no scarf | `ren` flat sprite (`hello_world/assets/sprites/ren.png`, `sprites.json`) |
| **Ren (Side-Scrolling)** | 2D side-scrolling pixel-art sprite extracted from `bit.studio/game_side_scrolling.mp4` (`idle`, `walk`, `run`, `jump` × 2 dirs) | `ren-side` flat sprite (`hello_world/assets/sprites/ren-side.png`, `sprites.json`) |
| **ViewMode** | Dual-scene expansion switching between `TopDown` (2.5D Tuscany village, `1440×1440`, `30°` tilt) and `SideScroll` (brand-new 2D Via della Valle scene, `2880×2160`, `10°` side view) via fade-to-black at the eastern map edge (`x >= 1312`) / western return arch (`x <= 148`) or pressing `C` | `enum ViewMode` (`game.rs`), `valley.rs` |
| **Free-Roam Sandbox** | Non-punitive exploration mode with no countdown timer, no health, and no game-over state | `hello_world/src/game.rs` |
| **TimeMode** | Discrete time-of-day presets cycled with `Q`: `Morning` (`0.34`), `GoldenHour` (`0.68`, default start), `Sunset` (`0.76`), `Night` (`0.88`) | `enum TimeMode` (`game.rs`) |
| **Viewpoint** | Scenic Tuscan landmark Ren inspects with `E` / `J` / `Space` / `F` / Click to open a postcard note and increment `X/6 VIEWS` | `VIEWPOINTS` (`tuscany.rs`), `Card::Viewpoint` |
| **Card** | Temporary bottom postcard or NPC dialogue overlay; dismissed by re-pressing interact or walking out of `REACH + 28` px | `enum Card` (`game.rs`) |
| **Piazza della Fonte** | Central travertine cobblestone square with octagonal turquoise fountain, inlaid terracotta medallions, benches, and drains | `PIAZZA` (`[720.0, 720.0]`) |
| **Villa del Sole** | Main sunlit ochre-stucco Tuscan villa north of the piazza with terracotta barrel-tile roof, sage shutters, and geranium flower boxes | `villa` paint `0` (`[720.0, 412.0]`) |
| **Cypress Avenue** | Wide southern limestone-gravel approach framed by twin courtyard arches and towering Italian cypress trees | `START` (`[720.0, 990.0]`), `cypress@1.3` |
| **Olive Grove** | Western hillside terrace dotted with gnarled silvery-green olive trees and travertine stepping stones | `olive`, `olive@1.3` |
| **Chianti Vineyard** | Eastern tilled sienna-soil rows with wooden grapevine trellises and hanging purple grape clusters | `vine`, `TILE_FURROW` |
| **NPC Villagers** | Friendly Tuscan locals with subtle idle breathing who turn toward Ren within `96` px and share short tips/flavor text | `Marco` (Painter, paint `0`), `Lucia` (Baker, paint `1`), `Matteo` (Vintner, paint `2`) |
| **Piazza Lamp** | Toggleable wrought-iron or bronze street lamppost; unlit/lit states swap between two distinct object defs because `emissive` is baked per definition | `tuscany-lamp`, `tuscany-lamp-lit` (`LAMPS`) |

## Naming & Pack Conventions

- **Asset packs**: `susuki/assets` (shared base, pack 0) layered beneath `hello_world/assets` (game-specific, pack 1).
- **Ground tiles**: 1-indexed `16×16` px squares in `hello_world/assets/tiles/ground.png` (4×4 grid). `Tile 11` = sunlit meadow with wildflowers, `Tile 16` = base meadow grass, `Tiles 1–4` = travertine cobbles, `Tiles 5–7` = gravel lane, `Tiles 8, 10` = terracotta patio, `Tile 9` = vineyard soil.
- **Controls terminology**: `interact` (`E`/`J`/`Space`/`F`/Click), `time` (`Q`), `walk` (`WASD`/Arrows), `jog` (`Shift`), `pause` (`Esc`).
