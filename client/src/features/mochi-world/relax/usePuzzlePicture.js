import { useEffect, useState } from 'react';
import { mochiWorldApi } from '../../../api/mochiWorld.js';
import { mochiLoaders, useMochiResource } from '../mochiData.js';
import { onAssetLoaded } from '../cafe/assets.js';
import { catLayers } from '../cafe/renderer.js';
import { frameFor, SPRITE_SHEET } from '../cafe/sprites.js';

const SIZE = 600;
const ROOM_SRC = '/mochi-world/illustrated/painted-home.webp';

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
    });
}

// Draws the student's own companion (coat, eyes and anything it is wearing)
// sitting in the painted room, as one square picture for the sliding puzzle.
function drawPicture(room, companion) {
    const layers = catLayers({ appearance: companion.appearance, equipped: companion.equipped }, 'down');
    if (!layers) return null;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Room: a centred square crop, never stretched.
    const side = Math.min(room.width, room.height);
    ctx.drawImage(room, (room.width - side) / 2, (room.height - side) * 0.55, side, side, 0, 0, SIZE, SIZE);
    // Companion: the sitting frame, large and centred near the floor.
    const frame = frameFor({ state: 'sit', facing: 'down' }, 0);
    const { frameWidth: fw, frameHeight: fh } = SPRITE_SHEET;
    const catSize = SIZE * 0.8;
    for (const sheet of layers) {
        ctx.drawImage(sheet, frame.col * fw, frame.row * fh, fw, fh, (SIZE - catSize) / 2, SIZE - catSize * 0.98, catSize, catSize);
    }
    return canvas.toDataURL('image/webp', 0.9);
}

// Returns { src, name }; src stays null until the picture is ready (or if it
// cannot be drawn), in which case the puzzle keeps its numbered tiles.
export default function usePuzzlePicture() {
    // The companion is shared with the room and the study desk (kept between visits).
    const companion = useMochiResource('companion', mochiLoaders.companion(mochiWorldApi)).value ?? null;
    const [room, setRoom] = useState(null);
    const [tick, setTick] = useState(0);
    const [src, setSrc] = useState(null);

    useEffect(() => {
        let live = true;
        loadImage(ROOM_SRC).then(image => { if (live) setRoom(image); }, () => {});
        const unsubscribe = onAssetLoaded(() => { if (live) setTick(t => t + 1); });
        return () => { live = false; unsubscribe?.(); };
    }, []);

    useEffect(() => {
        if (!room || !companion) return undefined;
        let live = true;
        let picture = null;
        try { picture = drawPicture(room, companion); } catch { picture = null; }
        // Drawing is synchronous; publish it from a microtask, not the effect body.
        if (picture) queueMicrotask(() => { if (live) setSrc(picture); });
        return () => { live = false; };
    }, [room, companion, tick]);

    return { src, name: companion?.name ?? 'your companion' };
}
