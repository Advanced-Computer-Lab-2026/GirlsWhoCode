import { MochiWorldError } from '../service.js';
import { appearanceUnlock, foodForMilestone, isUnlocked, pointsForMilestone, runtimeCatalogue } from './catalog.js';
import { createCompanionStore } from './store.js';

const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} '_-]{0,23}$/u;
const CLAIM_BATCH = 100;

export function createCompanionService({
    store = createCompanionStore(),
    catalogue = runtimeCatalogue(),
    clock = () => new Date(),
    onAppearanceChanged = () => {},
} = {}) {
    const itemById = new Map(catalogue.items.map(item => [item.id, item]));

    const foodById = new Map(catalogue.food.map(item => [item.id, item]));
    const required = unlock => (unlock.type === 'POINTS' ? unlock.points : 0);

    // Every unlockable reward, for owned/locked views and milestone progress.
    function rewardsView(totalPoints) {
        const all = [
            ...catalogue.items.map(i => ({ kind: 'clothing', id: i.id, name: i.name, unlock: i.unlock })),
            ...Object.entries(catalogue.appearance).flatMap(([trait, values]) => values.map(value => ({
                kind: 'skin', id: `${trait}:${value}`, name: `${value} ${trait}`, unlock: appearanceUnlock(catalogue, trait, value) }))),
            ...catalogue.food.map(i => ({ kind: 'food', id: i.id, name: i.name, unlock: i.unlock })),
            ...catalogue.furniture.map(i => ({ kind: 'furniture', id: i.id, name: i.name, unlock: i.unlock })),
        ];
        const locked = all.filter(r => !isUnlocked(r, totalPoints)).sort((a, b) => required(a.unlock) - required(b.unlock));
        const next = locked[0] ?? null;
        const previous = Math.max(0, ...all.filter(r => isUnlocked(r, totalPoints)).map(r => required(r.unlock)));
        return {
            unlocked: all.length - locked.length, total: all.length,
            next: next && { kind: next.kind, id: next.id, name: next.name, pointsRequired: required(next.unlock),
                pointsToGo: required(next.unlock) - totalPoints, fromPoints: previous },
        };
    }

    function present(companion, totalPoints, foodGranted = {}) {
        const consumed = companion.consumedFood ?? {};
        return {
            name: companion.name,
            appearance: { ...catalogue.defaults.appearance, ...companion.appearance },
            equipped: Object.fromEntries(catalogue.slots.map(slot => [slot, companion.equipped?.[slot] ?? null])),
            version: companion.version,
            points: totalPoints,
            inventory: catalogue.items.map(item => ({
                id: item.id, slot: item.slot, name: item.name, unlocked: isUnlocked(item, totalPoints),
                pointsRequired: item.unlock.type === 'POINTS' ? item.unlock.points : 0,
            })),
            skins: Object.entries(catalogue.appearance).flatMap(([trait, values]) => values.map(value => {
                const unlock = appearanceUnlock(catalogue, trait, value);
                return { trait, value, unlocked: isUnlocked({ unlock }, totalPoints), pointsRequired: required(unlock) };
            })),
            food: catalogue.food.map(item => ({
                id: item.id, name: item.name, unlocked: isUnlocked(item, totalPoints), pointsRequired: required(item.unlock),
                quantity: Math.max(0, (foodGranted[item.id] ?? 0) - (consumed[item.id] ?? 0)),
            })),
            fed: { times: companion.timesFed ?? 0, lastItemId: companion.lastFed?.itemId ?? null, lastAt: companion.lastFed?.at ?? null },
            progress: rewardsView(totalPoints),
        };
    }
    const load = async studentId => {
        const [companion, { points }, foodGranted] = await Promise.all([
            store.companions.getOrCreate(studentId, catalogue.defaults),
            store.grants.totalPoints(studentId),
            store.grants.foodGranted(studentId),
        ]);
        return { companion, points, foodGranted };
    };

    // Public projection used in the cafe: name and appearance only.
    const publicAppearance = companion => ({
        name: companion.name,
        appearance: { ...catalogue.defaults.appearance, ...companion.appearance },
        equipped: Object.fromEntries(catalogue.slots.map(slot => [slot, companion.equipped?.[slot] ?? null])),
    });

    return {
        catalogue,

        options: () => ({ appearance: catalogue.appearance, slots: catalogue.slots, catalogueVersion: catalogue.version,
            points: catalogue.points }),

        async get(identity) {
            const { companion, points, foodGranted } = await load(identity.studentId);
            return present(companion, points, foodGranted);
        },

        // Feed one owned portion. Compare-and-set on the companion version makes
        // concurrent feeds safe: a portion can never be eaten twice.
        async feed(identity, { itemId, expectedVersion }) {
            const { companion, points, foodGranted } = await load(identity.studentId);
            if (!foodById.has(itemId)) problem(404, 'MOCHI_WORLD_NOT_FOUND', 'That food does not exist.');
            if (companion.version !== expectedVersion) {
                problem(409, 'MOCHI_WORLD_COMPANION_CHANGED', 'Your companion changed on another device. It has been refreshed.',
                    { companion: present(companion, points, foodGranted) });
            }
            const consumed = { ...(companion.consumedFood ?? {}) };
            if ((foodGranted[itemId] ?? 0) - (consumed[itemId] ?? 0) < 1) {
                problem(409, 'MOCHI_WORLD_NO_FOOD', `You have no ${foodById.get(itemId).name} left. Complete a focus session to earn more.`);
            }
            consumed[itemId] = (consumed[itemId] ?? 0) + 1;
            const saved = await store.companions.replace(identity.studentId, companion.version, {
                consumedFood: consumed, timesFed: (companion.timesFed ?? 0) + 1, lastFed: { itemId, at: clock() } });
            if (!saved) problem(409, 'MOCHI_WORLD_COMPANION_CHANGED', 'Your companion changed on another device. Please try again.');
            return present(saved, points, foodGranted);
        },

        async publicProfile(studentId) {
            return publicAppearance(await store.companions.getOrCreate(studentId, catalogue.defaults));
        },

        async update(identity, input) {
            const { companion: current, points, foodGranted } = await load(identity.studentId);
            if (current.version !== input.expectedVersion) {
                problem(409, 'MOCHI_WORLD_COMPANION_CHANGED', 'Your companion changed on another device. It has been refreshed.',
                    { companion: present(current, points, foodGranted) });
            }
            const values = {};
            if (input.name !== undefined) {
                const name = input.name.trim().replace(/\s+/g, ' ');
                if (!NAME.test(name)) problem(400, 'MOCHI_WORLD_INVALID', 'Use 1-24 letters, numbers, spaces, apostrophes, hyphens or underscores.');
                values.name = name;
            }
            if (input.appearance !== undefined) {
                for (const [trait, value] of Object.entries(input.appearance)) {
                    if (!catalogue.appearance[trait]?.includes(value)) problem(400, 'MOCHI_WORLD_INVALID', `Unknown ${trait} option.`);
                    // Skins are owned through study points; keeping the current one is always allowed.
                    if (current.appearance?.[trait] !== value && !isUnlocked({ unlock: appearanceUnlock(catalogue, trait, value) }, points)) {
                        problem(403, 'MOCHI_WORLD_ITEM_LOCKED', 'You have not unlocked that skin yet.');
                    }
                }
                values.appearance = { ...catalogue.defaults.appearance, ...current.appearance, ...input.appearance };
            }
            if (input.equipped !== undefined) {
                const equipped = { ...current.equipped };
                for (const [slot, itemId] of Object.entries(input.equipped)) {
                    if (!catalogue.slots.includes(slot)) problem(400, 'MOCHI_WORLD_INVALID', 'Unknown accessory slot.');
                    if (itemId === null) { delete equipped[slot]; continue; }
                    const item = itemById.get(itemId);
                    // Ownership is derived server-side from the reward ledger.
                    if (!item || item.slot !== slot) problem(400, 'MOCHI_WORLD_INVALID', 'That accessory does not fit this slot.');
                    if (!isUnlocked(item, points)) problem(403, 'MOCHI_WORLD_ITEM_LOCKED', 'You have not unlocked that accessory yet.');
                    equipped[slot] = itemId;
                }
                values.equipped = equipped;
            }
            const saved = await store.companions.replace(identity.studentId, current.version, values);
            if (!saved) problem(409, 'MOCHI_WORLD_COMPANION_CHANGED', 'Your companion changed on another device. Please try again.');
            onAppearanceChanged(identity.studentId, publicAppearance(saved));
            return present(saved, points, foodGranted);
        },

        // Grant every pending study milestone exactly once. Safe to call
        // concurrently: the unique ledger key decides which call grants.
        async claimRewards(identity) {
            const before = await store.grants.totalPoints(identity.studentId);
            const milestones = await store.milestones.unconsumed(identity.studentId, CLAIM_BATCH);
            let granted = 0;
            let ownPoints = 0;
            const foodAdded = {};
            for (const milestone of milestones) {
                const points = pointsForMilestone(catalogue, milestone);
                // Food tier follows the student's study history up to and including this
                // milestone: deterministic for every concurrent claim. Quantities are
                // stored on the grant, so they are never doubled.
                const prior = await store.milestones.totalsBefore(identity.studentId, milestone);
                const historyPoints = prior.focusMinutes * catalogue.points.perFocusMinute
                    + prior.count * catalogue.points.completionBonus + points;
                const food = foodForMilestone(catalogue, historyPoints);
                const inserted = await store.grants.insertOnce({
                    studentId: identity.studentId, idempotencyKey: milestone.idempotencyKey,
                    milestoneType: milestone.type, points, food,
                    catalogueVersion: catalogue.version, grantedAt: clock(),
                });
                if (inserted) {
                    granted += 1;
                    ownPoints += points;
                    for (const [id, qty] of Object.entries(food)) foodAdded[id] = (foodAdded[id] ?? 0) + qty;
                }
                await store.milestones.markConsumed(identity.studentId, milestone._id, clock());
            }
            const after = await store.grants.totalPoints(identity.studentId);
            // Report only what this call granted: a concurrent claim that granted nothing
            // must not announce the same unlocks again.
            const from = after.points - ownPoints;
            const skins = Object.entries(catalogue.appearanceUnlocks).flatMap(([trait, values]) => Object.entries(values)
                .map(([value, unlock]) => ({ id: `${trait}:${value}`, name: `${value} ${trait}`, slot: 'skin', unlock })));
            const newlyUnlocked = [...catalogue.items, ...skins, ...catalogue.food.map(item => ({ ...item, slot: 'food' })),
                ...catalogue.furniture.map(item => ({ ...item, slot: 'room' }))]
                .filter(item => ownPoints > 0 && !isUnlocked(item, from) && isUnlocked(item, after.points))
                .map(item => ({ id: item.id, name: item.name, slot: item.slot }));
            const foodGained = Object.entries(foodAdded).map(([id, quantity]) => ({ id, name: foodById.get(id)?.name ?? id, quantity }));
            return { granted, pointsAdded: ownPoints, points: after.points, newlyUnlocked, foodGained,
                more: milestones.length === CLAIM_BATCH };
        },
    };
}
