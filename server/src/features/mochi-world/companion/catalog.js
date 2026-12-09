import { z } from 'zod';

// Configurable reward catalogue. Item ids double as asset keys on the client
// (see client/src/features/mochi-world/cafe/assets.js). Rewards are earned
// only through study milestones: there is no purchasing, no real money, and
// nothing is ever taken away for inactivity.
export const DEFAULT_CATALOGUE = {
    version: 1,
    points: { perFocusMinute: 1, completionBonus: 5 },
    defaults: { name: 'Mochi', appearance: { coat: 'ginger', eyes: 'amber' } },
    appearance: {
        coat: ['ginger', 'black', 'white', 'grey', 'calico', 'tabby'],
        eyes: ['amber', 'green', 'blue', 'hazel'],
    },
    // Skins: coats beyond the starter set unlock with points. Traits not listed are free.
    appearanceUnlocks: {
        coat: { grey: { type: 'POINTS', points: 100 }, calico: { type: 'POINTS', points: 350 }, tabby: { type: 'POINTS', points: 600 } },
    },
    // Consumable food. Every granted study milestone adds `perMilestone` portions of
    // each food unlocked at that point. Feeding uses one portion; nothing decays.
    food: [
        { id: 'kibble-crunchy', name: 'Crunchy kibble', perMilestone: 1, unlock: { type: 'STARTER' } },
        { id: 'fish-snack', name: 'Fish snack', perMilestone: 1, unlock: { type: 'POINTS', points: 100 } },
        { id: 'cake-strawberry', name: 'Strawberry cake', perMilestone: 1, unlock: { type: 'POINTS', points: 400 } },
    ],
    slots: ['head', 'neck', 'back'],
    items: [
        { id: 'scarf-study', slot: 'neck', name: 'Study scarf', unlock: { type: 'STARTER' } },
        { id: 'bow-ribbon', slot: 'neck', name: 'Ribbon bow', unlock: { type: 'POINTS', points: 60 } },
        { id: 'beanie-cozy', slot: 'head', name: 'Cozy beanie', unlock: { type: 'POINTS', points: 150 } },
        { id: 'glasses-round', slot: 'head', name: 'Round glasses', unlock: { type: 'POINTS', points: 300 } },
        { id: 'backpack-mini', slot: 'back', name: 'Mini backpack', unlock: { type: 'POINTS', points: 500 } },
        { id: 'cap-graduation', slot: 'head', name: 'Graduation cap', unlock: { type: 'POINTS', points: 1200 } },
    ],
    // Personal-room furniture. Same unlock rules and points ledger as accessories.
    // footprint is in room tiles (before rotation); layer "floor" items (rugs)
    // may sit under "object" items but never overlap another floor item.
    furniture: [
        { id: 'desk-study', name: 'Study desk', footprint: { w: 2, h: 1 }, layer: 'object', unlock: { type: 'STARTER' } },
        { id: 'chair-cushion', name: 'Cushion chair', footprint: { w: 1, h: 1 }, layer: 'object', unlock: { type: 'STARTER' } },
        { id: 'plant-potted', name: 'Potted plant', footprint: { w: 1, h: 1 }, layer: 'object', unlock: { type: 'POINTS', points: 80 } },
        { id: 'bookshelf-tall', name: 'Tall bookshelf', footprint: { w: 1, h: 1 }, layer: 'object', unlock: { type: 'POINTS', points: 120 } },
        { id: 'lamp-reading', name: 'Reading lamp', footprint: { w: 1, h: 1 }, layer: 'object', unlock: { type: 'POINTS', points: 250 } },
        { id: 'rug-round', name: 'Round rug', footprint: { w: 2, h: 2 }, layer: 'floor', unlock: { type: 'POINTS', points: 400 } },
        { id: 'bed-cozy', name: 'Cozy bed', footprint: { w: 2, h: 2 }, layer: 'object', unlock: { type: 'POINTS', points: 700 } },
        { id: 'cat-tree', name: 'Cat tree', footprint: { w: 1, h: 2 }, layer: 'object', unlock: { type: 'POINTS', points: 1000 } },
    ],
};

const key = z.string().regex(/^[a-z0-9-]{1,40}$/);
const unlockSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('STARTER') }),
    z.object({ type: z.literal('POINTS'), points: z.number().int().positive() }),
]);
const catalogueSchema = z.object({
    version: z.number().int().positive(),
    points: z.object({ perFocusMinute: z.number().int().min(0).max(10), completionBonus: z.number().int().min(0).max(100) }),
    defaults: z.object({ name: z.string().min(1).max(24), appearance: z.record(z.string(), key) }),
    appearance: z.record(z.string(), z.array(key).min(1).max(30)),
    appearanceUnlocks: z.record(z.string(), z.record(z.string(), unlockSchema)).default({}),
    food: z.array(z.object({
        id: key, name: z.string().min(1).max(60), perMilestone: z.number().int().min(1).max(10), unlock: unlockSchema,
    })).max(50).default([]),
    slots: z.array(key).min(1).max(8),
    items: z.array(z.object({
        id: key, slot: key, name: z.string().min(1).max(60), unlock: unlockSchema,
    })).max(200),
    furniture: z.array(z.object({
        id: key, name: z.string().min(1).max(60),
        footprint: z.object({ w: z.number().int().min(1).max(4), h: z.number().int().min(1).max(4) }),
        layer: z.enum(['floor', 'object']),
        unlock: z.discriminatedUnion('type', [
            z.object({ type: z.literal('STARTER') }),
            z.object({ type: z.literal('POINTS'), points: z.number().int().positive() }),
        ]),
    })).max(200).default([]),
});

// Validate a catalogue once at startup; fail closed on inconsistencies.
export function loadCatalogue(raw = DEFAULT_CATALOGUE) {
    const catalogue = catalogueSchema.parse(raw);
    const ids = new Set();
    for (const item of catalogue.items) {
        if (ids.has(item.id)) throw new Error(`Duplicate catalogue item ${item.id}.`);
        if (!catalogue.slots.includes(item.slot)) throw new Error(`Unknown slot ${item.slot} for ${item.id}.`);
        ids.add(item.id);
    }
    for (const item of [...catalogue.furniture, ...catalogue.food]) {
        if (ids.has(item.id)) throw new Error(`Duplicate catalogue item ${item.id}.`);
        ids.add(item.id);
    }
    for (const [trait, value] of Object.entries(catalogue.defaults.appearance)) {
        if (!catalogue.appearance[trait]?.includes(value)) throw new Error(`Invalid default appearance ${trait}.`);
        if (catalogue.appearanceUnlocks[trait]?.[value]) throw new Error(`Default appearance ${trait} must be free.`);
    }
    for (const [trait, values] of Object.entries(catalogue.appearanceUnlocks)) {
        for (const value of Object.keys(values)) {
            if (!catalogue.appearance[trait]?.includes(value)) throw new Error(`Unknown skin ${trait}:${value}.`);
        }
    }
    return Object.freeze(catalogue);
}

export const pointsForMilestone = (catalogue, milestone) =>
    Math.max(0, Math.floor(milestone.payload?.focusMinutes ?? 0)) * catalogue.points.perFocusMinute
    + catalogue.points.completionBonus;

export const isUnlocked = (item, totalPoints) =>
    item.unlock.type === 'STARTER' || (item.unlock.type === 'POINTS' && totalPoints >= item.unlock.points);

const FREE = { type: 'STARTER' };
export const appearanceUnlock = (catalogue, trait, value) => catalogue.appearanceUnlocks[trait]?.[value] ?? FREE;

// Food portions granted for one milestone, given the point total after it.
export const foodForMilestone = (catalogue, pointsAfter) => Object.fromEntries(catalogue.food
    .filter(item => isUnlocked(item, pointsAfter)).map(item => [item.id, item.perMilestone]));
