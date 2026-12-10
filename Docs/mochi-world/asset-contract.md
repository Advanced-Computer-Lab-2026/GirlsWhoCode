# Mochi's World: artwork asset contract

This is the engineering contract for artwork. Engineering loads, positions, layers and
animates what is supplied. The current art is produced by a build script from two openly
licensed packs plus original code-drawn props (see [Credits](#credits-and-licences)).

All configuration is data in:
- `client/src/features/mochi-world/cafe/sprites.js`: logical grid, sprite sheets, animation,
  layers, scenes and decorations.
- `client/src/features/mochi-world/cafe/assets.js`: environment, furniture and food images,
  plus token-coloured fallbacks.

Collision, walkability, seat coordinates and table ids come only from the server map. Artwork
can never change them.

## General rules

- **Format:** PNG, RGBA, transparent background, sRGB.
- **Rendering:** smoothing is disabled and the canvas uses `image-rendering: pixelated`.
  Use whole-pixel shapes with no anti-aliased edges against transparency.
- **Logical grid:** 32 logical px per tile (`LOGICAL_TILE`). Environment art is authored on a
  **16 px grid** and drawn at exactly ×2. Cat art (32×32 frames) uses the same ×2 density
  (`SPRITE_SHEET.pixelScale`), so every art pixel is 2×2 logical px everywhere.
- **Canvas size:** the backing store uses a whole multiple of 32 px per tile
  (`32 × ceil(cssTile × devicePixelRatio / 32)`), and the canvas is CSS-scaled to fit. Art
  therefore always scales by an integer factor.
- **Location:** cat and accessory sheets go in `client/public/mochi-world/v2/`. Environment,
  furniture and food art goes in `client/public/mochi-world/env/`. All of it is served at
  `/mochi-world/...`.
- **Naming:** lowercase kebab-case, `a–z 0–9 -` only. Catalogue ids are fixed and listed
  below.
- **Colours** are intrinsic to the PNGs. UI chrome, labels, outlines and fallbacks use theme
  tokens read with `getComputedStyle`. The canvas label font is `--font-app` (Seb Neue).

## Regenerating the art

```
node client/scripts/mochi-world-art/build.cjs --lpc <path>/cat_0.png --cafe <path>/CornerCafe
```

The source packs are **not** stored in the repository; download them from the links under
Credits. The script writes every file listed below. Outputs are deterministic, so
re-running it after a change to `cats.cjs`, `props.cjs` or `build.cjs` gives a reviewable
diff of PNGs.

## Cats

### Cat sheet

- **File:** `v2/cat-<coat>-<eyes>.png`. There are 24 sheets, one per coat and eye
  combination.
- **Frame:** 32×32 px. **Sheet:** 8 columns × 4 rows = **256×128 px**.
- **Rows** (top to bottom): `down`, `left`, `right`, `up`.
- **Columns:**

| Column | Animation | Notes |
| --- | --- | --- |
| 0, 1 | `idle` | 2 frames at 2 fps (the second blinks when facing down) |
| 2–5 | `walk` | 4-frame loop at 8 fps |
| 6, 7 | `sit` | 2 frames at 1 fps (front sit facing down, lying pose facing left or right) |

- **Anchor:** the frame pixel **(16, 30)** (`SPRITE_SHEET.anchor`) is placed on the
  bottom-centre of the avatar's tile. A cat stands about one tile wide and up to two tiles
  tall.
- **Seated cats** face their table; `seatFacing` picks the direction from the seat's position
  relative to the table.
- **Variations:** coats are recoloured from the LPC white template (tabby stripes and calico
  patches are generated). Eye colours are recoloured from the LPC eye pixels.

### Accessory sheets (follow the cat)

- **File:** `v2/acc-<item-id>.png`. The layout is identical to the cat sheet (256×128, same
  rows, columns and anchor).
- Each frame is drawn by measuring the head and eye position of the matching cat frame, so
  every accessory lines up in every pose. Glasses are hidden when facing up. Backpack straps
  show only when facing down.

### Layer order (back to front; `SPRITE_SHEET.layers`)

| Facing | Order |
| --- | --- |
| down, left, right | `back` → body → `neck` → `head` |
| up | `neck` → body → `head` → `back` |

Wardrobe previews (`home/CatPreview.jsx`) use the same sheets and layer order as the world.

## Scenes

`SCENES[mapId]` in `sprites.js` describes how a server map is dressed:

- `band`: visual wall rows drawn **above** map row 0 (2 for both maps). Drawing is
  translated by `band × tile` and click mapping subtracts it, so the server grid is
  unchanged.
- `floor` and `floorZones`: the floor tile and any rectangular floor overrides (for example the
  checker floor in front of the counter).
- `chairs`: chair colour per table id. Chairs are drawn per seat, facing the table. Up-facing
  chairs are drawn over the seated cat.

Environment keys in `env/` (16 px grid, each tile is 16×16 unless noted):

| Key | Use |
| --- | --- |
| `floor`, `room-floor`, `floor-checker` | floor tiles |
| `wall-crown`, `wall-plain`, `wall-base`, `wall-side-l`, `wall-side-r`, `wall-bottom`, `wall-corner-bl`, `wall-corner-br`, `wall-shadow` | wall band and outline |
| `table-2x1` (32×16), `table` | tables (fitted to the table's bounds) |
| `counter-l`, `counter`, `counter-r` | counter run, chosen by neighbours |
| `chair-<teal\|mustard\|red\|blue>-<down\|up\|left\|right>` | seats |
| `decor-*` | decorations (see below) |

## Decorations (visual only)

- **Configuration:** `DECORATIONS[mapId]` in `sprites.js`. Each entry is
  `{ asset, x, y, w = 1, h = 1, layer }`. Negative `y` places it in the wall band.
  - `floor`: drawn on the floor before furniture (rugs, door mats).
  - `under` (default): drawn after furniture, below avatars (counter props, wall dressing).
  - `over`: drawn above avatars.
- Images keep their aspect and are bottom-aligned in their rectangle.
- **Collision:** decorations never block movement. Put blocking-looking objects only on tiles
  that are already non-walkable.

## Personal room

| Asset key | File | Size |
| --- | --- | --- |
| `furniture-<id>` | `env/furniture-<id>.png` | width = footprint w × 16 px; may be taller than its footprint (drawn bottom-aligned) |
| `furniture-<id>-r90` | `env/furniture-<id>-r90.png` | art for the 90° rotation. Without it, the base image is rotated |
| `food-<id>` | `env/food-<id>.png` | 16×16 icon; also drawn in front of the cat while it eats |

The room is 10×8 tiles with walls on the border and the door at (4, 7). The layout lives in
`server/src/features/mochi-world/room/layout.js`.

## Fixed ids (from the server catalogue)

- **Coats:** `ginger`, `black`, `white`, `grey`, `calico`, `tabby`.
- **Eyes:** `amber`, `green`, `blue`, `hazel`.
- **Accessories (slot):** head: `beanie-cozy`, `glasses-round`, `cap-graduation`; neck:
  `scarf-study`, `bow-ribbon`; back: `backpack-mini`.
- **Furniture (footprint w×h, layer):**

| Id | Footprint | Layer | Art source |
| --- | --- | --- | --- |
| `desk-study` | 2×1 | object | Corner Cafe (rotation: original) |
| `chair-cushion` | 1×1 | object | Corner Cafe |
| `plant-potted` | 1×1 | object | Corner Cafe |
| `bookshelf-tall` | 1×1 | object | Corner Cafe |
| `lamp-reading` | 1×1 | object | Corner Cafe |
| `rug-round` | 2×2 | floor | Corner Cafe (nine-slice) |
| `bed-cozy` | 2×2 | object | original |
| `cat-tree` | 1×2 | object | original |

- **Food:** `kibble`, `fish`, `cake` (original).

The client test `cafe/sprites.test.js` checks that every catalogue id has art, that sheets
are 256×128, and that furniture widths and all environment images sit on the 16 px grid.

## Credits and licences

Full attribution, licence terms and the list of modifications are in
[`client/scripts/mochi-world-art/CREDITS.md`](../../client/scripts/mochi-world-art/CREDITS.md).

- **Cats:** "LPC Cats and Dogs" by bluecarrot16, CC-BY 3.0,
  <https://opengameart.org/content/lpc-cats-and-dogs>. Recoloured, eye-recoloured,
  re-sequenced into the sheet layout above, with generated accessories.
- **Environment:** "Corner Cafe & Bookshop (free tileset)" by hopefulsham, under the pack's
  own licence, <https://hopefulsham.itch.io/corner-cafe-free-tileset>.
- **Original props:** bed, cat tree, rotated desk and food icons, drawn in code in
  `props.cjs` for this project.


## Illustrated renderer update — active default worlds

This section supersedes the **visual resolution** portions of the older pixel-art contract; logical geometry, catalog IDs, animation order and server collision/placement rules are unchanged.

- `LOGICAL_TILE` remains 32. The client chooses a high-DPI backing canvas independently of the source artwork. Canvas smoothing is enabled.
- Active sprite assets are under `client/public/mochi-world/illustrated/`. Each RGBA PNG sheet is **1536 × 768**, eight 192 × 192 columns by four rows, with anchor (96, 180) and art-to-logical scale 1/3. The effective full frame spans two logical tiles before avatar display scaling. Direction, idle/walk/sit timing, slots and layer order remain unchanged.
- All six coats, four eye colours and six accessories are covered.
- Scene backgrounds: `scene-cafe.png` = 2560 × 1664 (20 × 13 including two wall-band rows); `scene-home.png` = 1280 × 1280 (10 × 10 including two wall-band rows). They provide architecture, continuous flooring and flat seasonal decor only. Tables, chairs, counters, cats and personal-room owned furniture remain independent live render objects. No scene image is a source of collision or ownership. The original shell is retained for other map sizes.
- Furniture art uses 128 source pixels per logical footprint tile in width, with additional height for tall objects; rotated variants use the rotated footprint width. Food and seat art use 128 × 128 source pixels. Cafe table art is 256 × 160; the continuous counter art is 768 × 186.
- `illustrated.py` regenerates the original artwork. See `client/scripts/mochi-world-art/CREDITS.md`. Previous pixel assets have not been deleted by this update.
- The new front end does not change `useTableVoice.js`, LiveKit server logic, the cafe socket protocol or the database.


## Current painted presentation (December 10 integration)

This section supersedes older pixel-art dimensions for the default painted scenes. Existing V2 files remain historical compatibility assets.

- The current illustrated sprite sheets retain 192×192 frames, 8 columns and 4 directional rows. The appearance, accessory layers and logical animation state are unchanged.
- `illustrated/painted-home.webp`, `painted-cafe.webp` and `painted-library.webp` are original approved scene art. The room uses `room/paintedProjection.js`: a reversible trapezoidal floor projection, which maps the existing 10×8 logical layout onto a 3:2 canvas. The cafe uses `cafe/paintedCafe.js`: a fixed 16:9 painting mapped to the exact default 20×11 map, six table IDs and 24 seats. Nonmatching layouts use the original renderer.
- Home furniture PNGs are 128 pixels per logical tile of width, with transparent top padding where needed. Visible alpha bounds are recorded for pointer hit testing. Rotation changes the real logical footprint but the painted cutouts are upright variants, not separately authored directional illustrations.
- `feeding-station`, `wardrobe` and `toy-basket` are now registered with both normal and rotated art. The starter mat is a non-interactive decorative layer, hidden when any owned floor item is placed.
- Existing students' rooms are untouched. An empty room offers an explicit starter-layout draft using only starter items confirmed owned by the server. The existing save-layout endpoint validates and persists the draft.
- The separate library shelves display actual materials and shared resources from the existing API; no fake academic data.
- Keep all current animations, server-authoritative focus, daily puzzle, reward rules and LiveKit logic. The new painted assets are a visual-only integration. The extra companion feature flag remains off.
- Remaining limitations: existing 2D cat art and true sleep pose, actual per-direction furniture artwork, fine-grained cafe foreground occlusion, and complete browser/integration regression tests.
