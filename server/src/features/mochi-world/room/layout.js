import { z } from 'zod';

// Configurable personal-room shell. Legend: '#' wall, '.' floor, 'D' door.
// Furniture may only cover floor tiles; the door tile stays clear.
export const DEFAULT_ROOM = {
    id: 'student-room',
    version: 1,
    tiles: [
        '##########',
        '#........#',
        '#........#',
        '#........#',
        '#........#',
        '#........#',
        '#........#',
        '####D#####',
    ],
    legend: { '#': { asset: 'room-wall', placeable: false }, '.': { asset: 'room-floor', placeable: true },
        D: { asset: 'room-door', placeable: false } },
    maxItems: 30,
};

const schema = z.object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    version: z.number().int().positive(),
    tiles: z.array(z.string().min(3).max(40)).min(3).max(40),
    legend: z.record(z.string().length(1), z.object({ asset: z.string().regex(/^[a-z0-9-]{1,40}$/), placeable: z.boolean() })),
    maxItems: z.number().int().min(1).max(100),
});

export function loadRoomLayout(raw = DEFAULT_ROOM) {
    const layout = schema.parse(raw);
    const width = layout.tiles[0].length;
    if (layout.tiles.some(row => row.length !== width)) throw new Error('Room rows must have equal length.');
    if (layout.tiles.some(row => [...row].some(ch => !layout.legend[ch]))) throw new Error('Room uses an undefined legend symbol.');
    return Object.freeze({ ...layout, width, height: layout.tiles.length });
}

export const footprintOf = (item, rotation) => (rotation === 90 ? { w: item.footprint.h, h: item.footprint.w } : item.footprint);

// Pure validation of a full layout. Returns null when valid, else { code, message }.
export function validateLayout(layout, placements, furnitureById) {
    if (placements.length > layout.maxItems) return { code: 'ROOM_FULL', message: `A room can hold at most ${layout.maxItems} items.` };
    const used = new Set();
    const occupied = { floor: new Map(), object: new Map() };
    for (const placement of placements) {
        const item = furnitureById.get(placement.itemId);
        if (!item) return { code: 'UNKNOWN_ITEM', message: 'That furniture does not exist.' };
        if (used.has(placement.itemId)) return { code: 'ITEM_ALREADY_PLACED', message: `${item.name} is already in your room.` };
        used.add(placement.itemId);
        const { w, h } = footprintOf(item, placement.rotation);
        for (let dy = 0; dy < h; dy += 1) {
            for (let dx = 0; dx < w; dx += 1) {
                const x = placement.x + dx;
                const y = placement.y + dy;
                const ch = layout.tiles[y]?.[x];
                if (!ch || !layout.legend[ch].placeable) {
                    return { code: 'INVALID_PLACEMENT', message: `${item.name} must be placed on the floor, inside the room.` };
                }
                const cell = `${x},${y}`;
                const other = occupied[item.layer].get(cell);
                if (other) return { code: 'OVERLAP', message: `${item.name} overlaps ${furnitureById.get(other).name}.` };
                occupied[item.layer].set(cell, placement.itemId);
            }
        }
    }
    return null;
}
