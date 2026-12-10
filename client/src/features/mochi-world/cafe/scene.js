import { imageFor } from './assets.js';
import { DECORATIONS, SCENES } from './sprites.js';

// Shared scene shell for the cafe and the personal room: back-wall band,
// floor (with zones), walls chosen by position, and decorations. Visual only.

const WALL_ASSETS = new Set(['wall', 'room-wall']);
const DOOR_ASSETS = new Set(['room-door']);

function tile(ctx, key, x, y, tileSize, theme, fallback) {
    const image = imageFor(key);
    if (image) { ctx.drawImage(image, x * tileSize, y * tileSize, tileSize, tileSize); return true; }
    if (fallback) {
        ctx.fillStyle = theme[fallback] ?? theme[key] ?? theme.floor;
        ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
    }
    return false;
}

// Draw an image in a tile rectangle, keeping its aspect ratio and aligning it
// to the rectangle's bottom (tall art such as bookshelves extends upwards).
export function drawFitted(ctx, image, x, y, w, h, tileSize) {
    const width = w * tileSize;
    const height = Math.round((image.naturalHeight / image.naturalWidth) * width);
    ctx.drawImage(image, x * tileSize, (y + h) * tileSize - height, width, height);
}

function floorAt(scene, x, y) {
    const zone = scene.floorZones.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
    return zone?.asset ?? scene.floor;
}

// `tiles`/`legend` come from the server map or room layout. Call with the
// context already translated so that map row 0 is at y = 0.
// The new full-scene artwork covers only the architecture and floor.
// The map still determines the world size, seating, placement and walkability.
export function illustratedBackdrop({ id, tiles }) {
    const b = SCENES[id]?.backdrop;
    return b && tiles?.length === b.rows && tiles[0]?.length === b.cols ? imageFor(b.asset) : null;
}

export function drawShell(ctx, { id, tiles, legend }, { tileSize, theme }) {
    const scene = SCENES[id] ?? { band: 0, floor: 'floor', floorZones: [] };
    const height = tiles.length;
    const width = tiles[0]?.length ?? 0;
    const expected = scene.backdrop && scene.backdrop.cols === width && scene.backdrop.rows === height;
    if (expected) {
        const backdrop = illustratedBackdrop({ id, tiles });
        if (backdrop) ctx.drawImage(backdrop, 0, -scene.band * tileSize, width * tileSize, (height + scene.band) * tileSize);
        else {
            // Do not flash the old pixel art while the illustrated scene loads.
            ctx.fillStyle = theme.floor;
            ctx.fillRect(0, -scene.band * tileSize, width * tileSize, (height + scene.band) * tileSize);
        }
        return true;
    }
    for (let y = -scene.band; y < 0; y += 1) {
        for (let x = 0; x < width; x += 1) {
            tile(ctx, y === -scene.band ? 'wall-crown' : 'wall-plain', x, y, tileSize, theme, 'wall');
            if (x === 0) tile(ctx, 'wall-side-l', x, y, tileSize, theme);
            if (x === width - 1) tile(ctx, 'wall-side-r', x, y, tileSize, theme);
        }
    }
    tiles.forEach((row, y) => [...row].forEach((ch, x) => {
        const asset = legend[ch]?.asset ?? scene.floor;
        if (WALL_ASSETS.has(asset)) {
            if (y === 0) tile(ctx, 'wall-base', x, y, tileSize, theme, asset);
            else {
                tile(ctx, floorAt(scene, x, y), x, y, tileSize, theme, asset);
                if (y === height - 1) tile(ctx, x === 0 ? 'wall-corner-bl' : x === width - 1 ? 'wall-corner-br' : 'wall-bottom', x, y, tileSize, theme);
            }
            if (y < height - 1 && x === 0) tile(ctx, 'wall-side-l', x, y, tileSize, theme);
            if (y < height - 1 && x === width - 1) tile(ctx, 'wall-side-r', x, y, tileSize, theme);
            return;
        }
        tile(ctx, floorAt(scene, x, y), x, y, tileSize, theme, DOOR_ASSETS.has(asset) ? asset : 'floor');
        if (y === 1) tile(ctx, 'wall-shadow', x, y, tileSize, theme);
    }));
    return false;
}

export function drawDecorations(ctx, mapId, layer, tileSize) {
    for (const d of DECORATIONS[mapId] ?? []) {
        if ((d.layer ?? 'under') !== layer) continue;
        const image = imageFor(d.asset);
        if (image) drawFitted(ctx, image, d.x, d.y, d.w ?? 1, d.h ?? 1, tileSize);
    }
}
