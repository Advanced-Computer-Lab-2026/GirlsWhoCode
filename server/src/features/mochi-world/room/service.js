import { randomBytes } from 'node:crypto';
import { MochiWorldError } from '../service.js';
import { isUnlocked, loadCatalogue } from '../companion/catalog.js';
import { loadRoomLayout, validateLayout } from './layout.js';
import { createRoomStore } from './store.js';

const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };

// Personal room: owned furniture (unlocked by the same points ledger as
// accessories) placed on a validated grid. Every change re-validates the whole
// layout server-side and is applied with compare-and-set on `version`.
export function createRoomService({
    store = createRoomStore(),
    points, // async studentId => { points }
    catalogue = loadCatalogue(),
    layout = loadRoomLayout(),
} = {}) {
    const furnitureById = new Map(catalogue.furniture.map(item => [item.id, item]));

    const present = (room, totalPoints) => ({
        layout: { id: layout.id, width: layout.width, height: layout.height, tiles: layout.tiles, legend: layout.legend,
            maxItems: layout.maxItems },
        items: room.items.map(({ placementId, itemId, x, y, rotation }) => ({ placementId, itemId, x, y, rotation })),
        version: room.version,
        points: totalPoints,
        furniture: catalogue.furniture.map(item => ({
            id: item.id, name: item.name, footprint: item.footprint, layer: item.layer, interaction: item.interaction ?? null,
            owned: isUnlocked(item, totalPoints), pointsRequired: item.unlock.type === 'POINTS' ? item.unlock.points : 0,
            placed: room.items.some(p => p.itemId === item.id),
        })),
    });

    async function load(identity) {
        const [room, { points: total }] = await Promise.all([store.getOrCreate(identity.studentId, layout.id), points(identity.studentId)]);
        return { room, total };
    }

    async function change(identity, expectedVersion, mutate) {
        const { room, total } = await load(identity);
        if (room.version !== expectedVersion) {
            problem(409, 'MOCHI_WORLD_ROOM_CHANGED', 'Your room changed on another device. It has been refreshed.', { room: present(room, total) });
        }
        const next = mutate(room.items.map(p => ({ ...p })), total);
        const invalid = validateLayout(layout, next, furnitureById);
        if (invalid) problem(422, `MOCHI_WORLD_${invalid.code}`, invalid.message);
        const saved = await store.replaceItems(identity.studentId, expectedVersion, next);
        if (!saved) {
            const { room: latest, total: latestTotal } = await load(identity);
            problem(409, 'MOCHI_WORLD_ROOM_CHANGED', 'Your room changed on another device. It has been refreshed.', { room: present(latest, latestTotal) });
        }
        return present(saved, total);
    }

    const findPlacement = (items, placementId) => {
        const index = items.findIndex(p => p.placementId === placementId);
        if (index < 0) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That item is not in your room.');
        return index;
    };

    return {
        layout,
        async get(identity) {
            const { room, total } = await load(identity);
            return present(room, total);
        },
        place(identity, { itemId, x, y, rotation = 0, expectedVersion }) {
            return change(identity, expectedVersion, (items, total) => {
                const item = furnitureById.get(itemId);
                if (!item) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That furniture does not exist.');
                if (!isUnlocked(item, total)) problem(403, 'MOCHI_WORLD_ITEM_LOCKED', `You have not unlocked ${item.name} yet.`);
                if (items.some(p => p.itemId === itemId)) problem(409, 'MOCHI_WORLD_ITEM_ALREADY_PLACED', `${item.name} is already in your room.`);
                return [...items, { placementId: randomBytes(8).toString('hex'), itemId, x, y, rotation }];
            });
        },
        move(identity, placementId, { x, y, rotation, expectedVersion }) {
            return change(identity, expectedVersion, (items, total) => {
                const index = findPlacement(items, placementId);
                // Items whose unlock was later revoked by a catalogue change may be removed but not rearranged.
                if (!isUnlocked(furnitureById.get(items[index].itemId) ?? { unlock: { type: 'POINTS', points: Infinity } }, total)) {
                    problem(403, 'MOCHI_WORLD_ITEM_LOCKED', 'You no longer own that item.');
                }
                items[index] = { ...items[index], x, y, rotation: rotation ?? items[index].rotation };
                return items;
            });
        },
        // Build mode: replace the whole layout in one compare-and-set write.
        // Existing placements keep their placementId. New items must be owned;
        // an item whose unlock was later revoked may stay exactly where it is or
        // be stored, but never moved, rotated or re-added. The full layout is
        // then validated (walls, door, overlap, duplicates, capacity).
        saveLayout(identity, { expectedVersion, items: proposed }) {
            return change(identity, expectedVersion, (items, total) => {
                const current = new Map(items.map(p => [p.placementId, p]));
                const seen = new Set();
                return proposed.map(entry => {
                    const item = furnitureById.get(entry.itemId);
                    if (!item) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That furniture does not exist.');
                    const rotation = entry.rotation ?? 0;
                    if (entry.placementId) {
                        const existing = current.get(entry.placementId);
                        if (!existing || existing.itemId !== entry.itemId) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That item is not in your room.');
                        if (seen.has(entry.placementId)) problem(409, 'MOCHI_WORLD_ITEM_ALREADY_PLACED', `${item.name} is already in your room.`);
                        seen.add(entry.placementId);
                        const unchanged = existing.x === entry.x && existing.y === entry.y && (existing.rotation ?? 0) === rotation;
                        if (!unchanged && !isUnlocked(item, total)) problem(403, 'MOCHI_WORLD_ITEM_LOCKED', 'You no longer own that item.');
                        return { ...existing, x: entry.x, y: entry.y, rotation };
                    }
                    if (!isUnlocked(item, total)) problem(403, 'MOCHI_WORLD_ITEM_LOCKED', `You have not unlocked ${item.name} yet.`);
                    return { placementId: randomBytes(8).toString('hex'), itemId: entry.itemId, x: entry.x, y: entry.y, rotation };
                });
            });
        },
        remove(identity, placementId, { expectedVersion }) {
            return change(identity, expectedVersion, items => {
                items.splice(findPlacement(items, placementId), 1);
                return items;
            });
        },
    };
}
