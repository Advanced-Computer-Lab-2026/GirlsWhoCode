# Mochi's World: artwork asset contract

This is the engineering contract for artwork. Visual design and artwork are produced
separately; engineering only loads, positions, layers and animates what is supplied.

All configuration is data in:
- `client/src/features/mochi-world/cafe/assets.js`: static assets (Art Pack V1).
- `client/src/features/mochi-world/cafe/sprites.js`: sprite sheets, animation, layers and
  decorations (Art Pack V2).

Collision and walkability come only from the server map. Artwork can never change them.

## General rules

- **Format:** PNG, RGBA, transparent background, sRGB, no colour profile required.
- **Rendering:** pixel art is drawn with smoothing disabled and `image-rendering: pixelated`.
  Use whole-pixel shapes with no anti-aliased edges against transparency.
- **Location:** files go in `client/public/mochi-world/` (V1 assets) or
  `client/public/mochi-world/v2/` (V2 sheets). They are served at `/mochi-world/...`.
- **Naming:** names are lowercase kebab-case, `a–z 0–9 -` only. Catalogue ids are fixed and
  listed below. Do not rename them.
- **Colours** are intrinsic to the PNGs. UI chrome keeps using theme tokens.
- **Scaling:** the canvas tile size adapts to the screen (16–48 px per tile). Art is
  authored at 48 px per tile.
  - Scaling to 24 px (half size) is exact.
  - Scaling to 32 px (two-thirds) drops pixels. If crisp 32 px rendering matters, supply art
    on a 16 px grid (each art pixel = 3×3 at 48 px).

## Art Pack V1 (static, supported unchanged)

| Asset | File | Size |
| --- | --- | --- |
| Cafe floor, wall, table, counter, seat | `floor.png`, `wall.png`, `table.png`, `counter.png`, `seat.png` | 48×48, fills one tile |
| Cat (front-facing) | `coat-<coat>-<eyes>.png` (fallback `coat-<coat>.png`) | 48×48, drawn centred on the tile |
| Accessory (front-facing) | `<item-id>.png` | 48×48, same frame as the cat, drawn over it |

If a V2 sheet exists for a cat, V2 is used. Otherwise V1 is used, then a token-coloured
placeholder.

## Art Pack V2: directional, animated cats

### Cat sheet

- **File:** `v2/cat-<coat>-<eyes>.png`. There are 24 sheets, one per coat and eye
  combination. Ids are listed below.
- **Frame:** 48×48 px (`SPRITE_SHEET.frameWidth/frameHeight`).
- **Sheet size:** 8 columns × 4 rows, so **384×192 px**.
- **Rows** are directions, top to bottom: `down`, `left`, `right`, `up`.
- **Columns** are frames, left to right:

| Column | Animation | Notes |
| --- | --- | --- |
| 0, 1 | `idle` | 2 frames at 2 fps (breathing or blink) |
| 2, 3, 4, 5 | `walk` | 4-frame loop at 8 fps (contact, pass, contact, pass) |
| 6, 7 | `sit` | 2 frames at 1 fps (seated idle) |

- **Anchor:** the pixel at **(24, 46)** in every frame (`SPRITE_SHEET.anchor`) is placed on
  the bottom-centre of the avatar's tile. Put the cat's feet or seat contact on row 46.
  The cat may extend above the tile, up to the top of the 48 px frame.
- **Shadows:** keep any shadow inside the frame. Don't add a selection ring; engineering
  draws the "you" ring.
- **Seated cats** face their table. The renderer picks the direction automatically: the
  seat above a table faces `down`, the seat below faces `up`, and so on.

### Accessory sheets (follow the cat)

- **File:** `v2/acc-<item-id>.png`.
- **Layout:** exactly the same as the cat sheet (384×192, same rows, columns and anchor).
  Each frame is drawn over the matching cat frame, so align it to that pose.
- **Missing sheets:** if an accessory has no V2 sheet, its V1 static image is used **only
  when facing down**. In other directions it is hidden rather than misaligned.

### Layer order (back to front, per direction; configurable in `SPRITE_SHEET.layers`)

| Facing | Order |
| --- | --- |
| down, left, right | `back` → body → `neck` → `head` |
| up | `neck` → body → `head` → `back` (backpack visible from behind, scarf hidden behind the body) |

### Registering sheets

Add one line per file to `SHEETS` in `sprites.js`, for example
`'cat-ginger-amber': '/mochi-world/v2/cat-ginger-amber.png'`. Unlisted sheets are never
requested, so a partial delivery is safe.

## Cafe decorations (visual only)

- **Configuration:** `DECORATIONS['study-cafe']` in `sprites.js`. Each entry is
  `{ asset, x, y, w = 1, h = 1, layer: 'under' | 'over' }`.
  - `under` decorations draw after the floor and seats, below avatars.
  - `over` decorations draw above avatars, for example hanging lights or plants in front
    of walls.
- **Asset:** add `asset` to `ASSETS` in `assets.js` with `src: '/mochi-world/decor-<name>.png'`.
  The image is `w×48` by `h×48` px and fills its rectangle.
- **Collision:** decorations never block movement. Place blocking-looking objects only on
  tiles that are already non-walkable (walls `#`, tables `T`, counter `C`). The server map
  is the only collision source.

## Personal room

Room artwork is provisional and token-coloured until supplied.

| Asset key | File | Size |
| --- | --- | --- |
| `room-floor`, `room-wall`, `room-door` | `room-floor.png`, … | 48×48, one tile |
| `furniture-<id>` | `furniture-<id>.png` | `w×48` by `h×48` px, its unrotated footprint, top-down or three-quarter view, filling the footprint |
| `furniture-<id>-r90` (optional) | `furniture-<id>-r90.png` | `h×48` by `w×48` px. Without it, the unrotated image is rotated 90° clockwise |

Register room assets in `ASSETS` (`src`). The current room is 10×8 tiles, with walls on the
border and the door at (4, 7). The layout lives in `server/src/features/mochi-world/room/layout.js`.

## Fixed ids (from the server catalogue)

- **Coats:** `ginger`, `black`, `white`, `grey`, `calico`, `tabby`.
- **Eyes:** `amber`, `green`, `blue`, `hazel`.
- **Accessories (slot):**
  - head: `beanie-cozy`, `glasses-round`, `cap-graduation`
  - neck: `scarf-study`, `bow-ribbon`
  - back: `backpack-mini`
- **Furniture (footprint w×h, layer):**

| Id | Footprint | Layer |
| --- | --- | --- |
| `desk-study` | 2×1 | object |
| `chair-cushion` | 1×1 | object |
| `plant-potted` | 1×1 | object |
| `bookshelf-tall` | 1×1 | object |
| `lamp-reading` | 1×1 | object |
| `rug-round` | 2×2 | floor (drawn under objects) |
| `bed-cozy` | 2×2 | object |
| `cat-tree` | 1×2 | object |

## Delivery checklist

1. File names match the ids above exactly.
2. V2 sheets are 384×192 with rows `down/left/right/up` and columns idle 0–1, walk 2–5, sit 6–7.
3. Feet (or seat contact) sit on frame row 46, centred on column 24.
4. Accessory sheets line up frame by frame with the cat sheets.
5. Furniture images match their footprint × 48 px.
6. A list of new `SHEETS` and `ASSETS` entries is included.
