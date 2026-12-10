# Mochi's World: visual reuse research

Research only: nothing in this report has been integrated. No third-party code or artwork
was added to the repository. Licenses were checked on 2026-12-09 against each project's
LICENSE file or official download page.

Free and CC0 samples (the Kenney Furniture Kit and the LPC cat sheets) were downloaded
to a temporary folder to inspect them. Paid and restricted packs were **not** downloaded.

## 1. Verdict at a glance

| Source | License (verified) | Status for us | Best use |
|---|---|---|---|
| [LPC Cats and Dogs](https://opengameart.org/node/69399) (bluecarrot16) | CC-BY 3.0 / CC-BY-SA 3.0 / GPL 2.0 / GPL 3.0 / OGA-BY 3.0, any one of them | **Reusable** (choose CC-BY 3.0; credit required) | Directional cat base sprites |
| [Cats Rework](https://opengameart.org/content/cats-rework) (AntumDeluge) | Same licenses (derivative of the above) | **Reusable**, credit bluecarrot16 | The same cats repacked as 32×48 frames |
| [Corner Cafe & Bookshop](https://hopefulsham.itch.io/corner-cafe-free-tileset) (hopefulsham) | Custom free license: use and modify in commercial or non-commercial projects, including in source; credit appreciated, not required; **no resale or redistribution as standalone assets** | **Reusable** with conditions | Cafe furniture, floors, walls, decorations |
| [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) | **CC0 1.0** (License.txt inside the download) | **Freely reusable** | Room furniture (needs re-rendering to match the style) |
| [LimeZu Modern Interiors](https://limezu.itch.io/moderninteriors) | Free version: **non-commercial only**. Paid (≥ $1.50): commercial use; **no redistribution**; credit link required | **Needs your approval and a purchase.** Not downloaded | Largest catalogue; 48×48 version exists |
| [SkyOfficeMIH](https://github.com/tzarumang/SkyOfficeMIH) | Code **MIT** (© 2021 Kuan-Hsuan Shen). Art is **LimeZu's, not covered by MIT** | Code patterns reusable with the notice kept; **its art is not** | In-world interaction pattern, HUD |
| [tilework](https://github.com/guhcostan/tilework) | **AGPL-3.0-only** | **Design reference only** | Media bar, minimap, avatar editor ideas |
| [Focus_Picnic](https://github.com/gotcha-khushi/Focus_Picnic) | **No license file** (all rights reserved) | **Design reference only** | Timer, avatar window presentation |
| [study-gotchi](https://github.com/owendenied/study-gotchi) | **MIT** (© 2026 Eume Derez, Coleen Dichoso, Goldwyn Daine Kierzene D. Mendoza) | Reusable in principle, but C#/WPF and no art credits | Mood-state and evolution ideas |

## 2. Reference projects (code)

### SkyOfficeMIH: MIT code, LimeZu art
- **Stack:** Phaser 3, Colyseus, React, Redux, MUI and PeerJS. It is a fork of
  [kevinshen56714/SkyOffice](https://github.com/kevinshen56714/SkyOffice).
- **Art:** the README's credits section names "[LimeZu] - the pixel art". The files under
  `client/public/assets/` (for example `archive/Room_Builder_*.png` and
  `character/adam.png`) are therefore under LimeZu's terms, and must not be copied.
- **Relevant files:**
  - `client/src/items/Item.ts` (121 lines): an overlap → `onOverlapDialog()` →
    `setDialogBox(prompt(currentUsers.size))` pattern. `client/src/items/Chair.ts`
    extends it. This is the closest model for **in-world table selection**: "press E to
    sit, 2 studying here".
  - `client/src/anims/CharacterAnims.ts`: per-direction idle, run and sit animations
    built from frame names.
  - `client/src/components/HelperButtonGroup.tsx` and
    `VideoConnectionDialog.tsx`: floating HUD buttons and a "connect your media" dialog.
- **Compatibility:**
  - All of it is MUI and Phaser. Our client is Canvas 2D, Socket.IO and shadcn/base-ui.
  - Copying the code would bring in MUI styling and Phaser physics, which conflicts with
    our tokens and our server-authoritative movement.
- **Effort:** reimplementing the interaction pattern takes about half a day. Porting the
  code directly is not recommended. If any snippet is ever copied, keep the MIT notice.

### tilework: AGPL-3.0, reference only
- **Art is drawn by code:** `web/src/game/art/characters.ts`, `pets.ts`, `tiles.ts` and
  `pixel.ts`. Its THIRD_PARTY_LICENSES.md says all art is original.
- **Worth studying:**
  - `web/src/ui/MediaBar.tsx` has round mic, camera and share toggles with `aria-pressed`
    and a "media unavailable" state. That fits our rule of never pretending voice works.
  - `Minimap.tsx`, `AvatarEditor.tsx` and `ObjectDialog.tsx`.
- **Rule:** read for ideas only. Copying code or art would make our client AGPL.

### Focus_Picnic: no license, reference only
- **Stack:** React, Vite and Socket.IO, the same as ours.
- **Relevant files:** `src/components/Timer.jsx`, `Avatar.jsx`, and the
  `assets/timer close button.png` and `avatar window *.png` UI art (hand-drawn in Krita).
- **No license** means no permission to reuse. Useful only as a reference for how a cosy
  timer window and an avatar picker are framed.

### study-gotchi: MIT, but not portable
- **Stack:** a C# WPF desktop app, so there is no reusable frontend code.
- **Art:** `StudyGotchi/Assets/Sprites/Pet{A,B,C}/*_{Baby,Teen,Adult}_{Idle,Happy,Sad}.gif`.
  - The art is front-facing only, with no directions.
  - The README doesn't credit an artist. The root MIT license nominally covers it;
    confirm with the authors before reusing any GIF.
- **Useful idea:** mood states (idle, happy, sad) and growth stages tied to study activity.

## 3. Asset sources against our asset contract

Our contract (`asset-contract.md`) requires:
- art authored at 48 px per tile, preferably on a 16 px grid for crisp scaling;
- cat sheets of 8 columns × 4 rows at 48×48, with rows `down, left, right, up`, frames
  idle×2, walk×4 and sit×2, and the anchor at (24, 46);
- furniture images of `w×48` by `h×48`, plus an optional `-r90` variant.

### LPC cats (bluecarrot16; Cats Rework by AntumDeluge)
- **What's in it:**
  - The original sheet `cat_0.png` is 512×256: 32×32 frames in white, golden, brown and
    black.
  - It has walk animations in four directions (3 frames each), plus sitting, lying,
    sleeping and eating poses.
  - The rework has one sheet per colour, at 96×192 (3 frames × 4 directions, 32×48 frames).
- **Fit with the contract:**
  - The sprites are **32 px**, which doesn't scale to 48 by a whole number (×1.5).
  - Option one: place each 32×32 frame unscaled inside the 48×48 frame. This needs no
    resampling, but the cat is smaller than a tile.
  - Option two: change the art density so every pack uses whole-number scaling (see §5).
- **Animation mapping:**
  - Walk has 3 frames: play them as 0, 1, 2, 1 to make the contract's 4-frame loop.
  - Idle: use the standing frame twice. There is no blink frame, so one would need to be
    drawn.
  - Sit: the sitting and lying poses exist but not in every direction. Mirror left/right
    and add a back view for `up` if needed.
- **Coats:**
  - Covered: white, golden (≈ ginger), brown and black.
  - Missing: our calico, grey and tabby skins. They need recolouring, which CC-BY allows.
- **Accessories:** our current accessory sheets are aligned to our own cat frames. They
  would have to be redrawn for the new silhouette.
- **Effort:** about one day. That covers a repacking script into 384×192 sheets plus
  recolours. Add 1–2 days for the missing frames and accessories.
- **Credit (required):** "[LPC] Cats and Dogs" by bluecarrot16, CC-BY 3.0,
  https://opengameart.org/content/lpc-cats-and-dogs. If we use the rework, also credit
  "Cats Rework" by AntumDeluge, https://opengameart.org/content/cats-rework, even though
  it says credit isn't required.

### Corner Cafe & Bookshop (hopefulsham)
- **What's in it:**
  - A 16×16 grid: the contract's preferred grid, scaled exactly ×3 to 48 or ×2 to 32.
  - Counter, espresso machine, cake display and cash register.
  - Tables and chairs in four colourways.
  - Bookshelves, windows with curtains, a doorway and a 9-slice rug.
  - Floors (wood, checker, terracotta, tile, carpet and stone) and walls.
- **Fit:** strong for the cafe decorations and seats, and for room furniture. A warm wood
  and cream palette suits the winter storybook theme.
- **Conditions:**
  - Allowed in our source tree ("as part of your project's source").
  - Must not be republished as a standalone pack. So don't expose a downloadable sheet or
    a "download assets" route, and don't copy it into other repositories.
- **Disclosure:** the author states the assets were generated by scripts written with AI
  help. Note this in the credits, in case the course has an AI-disclosure policy.
- **Effort:**
  - About half a day to slice the sprites into our `decor-*` and `furniture-*` ids at 48 px.
  - It doesn't include rotated (`-r90`) furniture, so the renderer's automatic rotation
    would be used.

### Kenney Furniture Kit (CC0)
- **What's in it:**
  - 140 furniture models (`Models/`, 849 files).
  - Isometric renders in NE, NW, SE and SW directions (`Isometric/`, 561 PNGs, for example
    `chairCushion_SE.png` at 42×78).
  - Side renders (`Side/`, 141 PNGs).
- **Fit:** **weak as is.** The renders are isometric or side-on and smooth-shaded, while
  our grid is top-down or three-quarter pixel art.
- **Usable two ways:**
  - Render top-down 48 px images from the models, which CC0 allows.
  - Use the side renders as inventory icons.
- **Effort:** 1–2 days for a consistent top-down pass. Low priority.

### LimeZu Modern Interiors (paid, not downloaded)
- **What's in it:** the largest set: kitchen, living room, bedroom, classroom and more,
  plus UI elements and animated (human) characters. It is offered at **16, 32 and 48 px**,
  so the 48 px set matches our contract exactly.
- **Licensing blockers:**
  - The free version is **non-commercial only** and has no redistribution rights.
  - The paid version (≥ $1.50) allows commercial use but **forbids redistribution** and
    requires a credit link.
  - Committing the PNGs to a repository other people can read is a grey area: SkyOffice
    does it, but the terms don't explicitly allow it.
- **Needs your decision:** whether to buy it, and whether the repository's visibility is
  acceptable. Not recommended if Corner Cafe covers our needs.

## 4. Coverage by requirement

| Need | Recommended source | Notes |
|---|---|---|
| Directional cat animations | LPC cats (CC-BY) | Repack to the 384×192 contract; add idle and sit frames; recolour for the missing coats |
| Cafe furniture and decorations | Corner Cafe (free license) | Fits the 16 px grid; ×3 to 48 |
| Room customisation | Corner Cafe, then Kenney (CC0) re-rendered | Furniture ids from the catalogue map to sliced sprites |
| Inventory interactions | Our own shadcn components plus sprite thumbnails | No external UI code needed; tilework's object dialog as a reference only |
| In-world table selection | Reimplement SkyOffice's overlap → prompt pattern (MIT) in our renderer | Keep server-authoritative seating |
| Game HUD and voice controls | Our existing tokens; tilework MediaBar as a reference only | Must keep the honest "voice unavailable" state |
| Study timer presentation | Our existing FocusPanel restyled; Focus_Picnic as a reference only | No art reuse from Focus_Picnic |

## 5. Pixel-density decision needed

Mixing a 32 px cat with 16 px tiles gives the cats twice the detail of the room. Pick one
option before artwork is finalised:

1. **Keep 48 px per tile.** Draw the 32 px cats unscaled inside 48 px frames. They come
   out small, with no resampling.
2. **Use 32 px per tile.** Tiles ×2 and cats ×1, so one cat fills one tile at mixed
   density. This needs a contract update (authoring at 32 px) and a `SPRITE_SHEET` change.
3. **Commission or draw 16 px cats** to match the tiles exactly. This is the most work.

## 6. Theme compatibility

- **Typography:**
  - `--font-app: "Seb Neue"` (`client/src/index.css`, about line 583); `--font-sans` and
    `--font-heading` point to it.
  - Keep it. Don't adopt the Pixelify Sans font used by tilework and study-gotchi.
- **Winter storybook palette:**
  - `:root` `--winter-*` tokens at about line 25494: ink, cream, paper, wood, tape, snow,
    accent, focus, error and shadows.
  - Winter Light tokens at about line 27715, scoped to
    `.guc-app-layout[data-workspace-theme="winter-light"]`.
  - Semantic shadcn tokens: `--background`, `--card`, `--primary`, `--muted`, `--ring`
    and others.
- **Mochi's World today:**
  - `client/src/features/mochi-world` contains **no hard-coded colour literals**.
  - The canvas reads colours from CSS custom properties through `getComputedStyle`
    (`cafe/assets.js:97`), so restyled sprites and the HUD can stay token-driven.
- **Hazard:** `--winter-line` is defined twice with different values (`#bfa78c` at
  `:root`, `#DCC9AC` in the Winter Light scope). That is intentional scoping, but new
  Mochi tokens should alias semantic names (for example `--mochi-hud-surface:
  var(--winter-paper)`) in one central block rather than reuse ambiguous names.
- **Sprite palettes are fixed in the PNGs.** Choose packs whose palette sits well on
  `--winter-cream` and `--winter-paper`. Corner Cafe's warm wood does; Kenney's saturated
  renders don't.

## 7. Credits to record if adopted

Nothing below has been integrated yet. When any item is adopted, add it to the project's
credits:

- "[LPC] Cats and Dogs" by bluecarrot16, CC-BY 3.0:
  https://opengameart.org/content/lpc-cats-and-dogs (OGA node 69399). List any
  modifications, such as repacking and recolouring.
- "Cats Rework" by AntumDeluge, CC-BY 3.0 (based on the above):
  https://opengameart.org/content/cats-rework.
- "Corner Cafe & Bookshop: Free 16x16 Interior Tileset" by hopefulsham, itch.io free
  license (no standalone redistribution; AI-assisted generation disclosed):
  https://hopefulsham.itch.io/corner-cafe-free-tileset.
- "Furniture Kit" by Kenney, CC0 1.0: https://kenney.nl/assets/furniture-kit.
- "Modern Interiors" by LimeZu, only if purchased; credit link required:
  https://limezu.itch.io/moderninteriors.
- SkyOffice by Kuan-Hsuan Shen, MIT, only if code is copied; keep the copyright notice.

## 8. Next steps (once the layouts are decided)

1. Decide the pixel density (§5), and whether LimeZu is needed at all.
2. Write a repack script (LPC → contract cat sheets) and a slice script (Corner Cafe →
   `decor-*` and `furniture-*`), keeping the source PNGs out of any public download route.
3. Add a central `--mochi-*` token block that aliases `--winter-*` for the HUD and canvas.
4. Add a credits file and mark the asset contract's fixed ids with their sources.
