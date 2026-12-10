import { useEffect, useRef, useState } from 'react';
import { onAssetLoaded } from '../cafe/assets.js';
import { catLayers } from '../cafe/renderer.js';
import { frameFor, SPRITE_SHEET } from '../cafe/sprites.js';

// High-resolution frame or close-up of the face.
const CROPS = { full: { x: 0, y: 0, w: 192, h: 192 }, face: { x: 33, y: 27, w: 126, h: 126 } };

// The real high-resolution sprite used in the cafe and room.
export default function CatPreview({ appearance, equipped = null, facing = 'down', state = 'idle', size = 64, crop = 'full', className = '', label }) {
    const ref = useRef(null);
    const [tick, setTick] = useState(0);
    useEffect(() => onAssetLoaded(() => setTick(t => t + 1)), []);
    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const ratio = Math.max(1, Math.round(window.devicePixelRatio || 1));
        canvas.width = size * ratio;
        canvas.height = size * ratio;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const layers = catLayers({ appearance, equipped }, facing);
        if (!layers) return;
        const frame = frameFor({ state, facing }, 0);
        const region = CROPS[crop] ?? CROPS.full;
        const { frameWidth: fw, frameHeight: fh } = SPRITE_SHEET;
        for (const sheet of layers) {
            ctx.drawImage(sheet, frame.col * fw + region.x, frame.row * fh + region.y, region.w, region.h, 0, 0, canvas.width, canvas.height);
        }
    }, [appearance, equipped, facing, state, size, crop, tick]);
    return (
        <canvas ref={ref} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
            style={{ width: size, height: size }} className={className} />
    );
}
