import { z } from 'zod';

// Map format (tile grid; units are tiles, not pixels; the client chooses scale):
//   tiles:   equal-length rows; each character is looked up in `legend`
//   legend:  char -> { walkable, asset }  (asset = client sprite key)
//   spawns:  walkable tiles where entering avatars appear
//   tables:  { id, label, kind: GENERAL | FLEX, tiles: [{x,y}] (furniture), seats: [{x,y}] (walkable) }
//            GENERAL tables are always open to every student. FLEX tables are
//            configured by their first occupant as OPEN, COURSE or PRIVATE.
export const DEFAULT_MAP = {
    id: 'study-cafe',
    version: 1,
    tiles: [
        '####################',
        '#..................#',
        '#.TT....TT....TT...#',
        '#..................#',
        '#..................#',
        '#.TT....TT....TT...#',
        '#..................#',
        '#..................#',
        '#.....CCCCCC.......#',
        '#..................#',
        '#########..#########',
    ],
    legend: {
        '#': { walkable: false, asset: 'wall' },
        '.': { walkable: true, asset: 'floor' },
        'T': { walkable: false, asset: 'table' },
        'C': { walkable: false, asset: 'counter' },
    },
    spawns: [{ x: 9, y: 9 }, { x: 10, y: 9 }, { x: 8, y: 9 }, { x: 11, y: 9 }],
    tables: [
        { id: 'general-1', label: 'Window table', kind: 'GENERAL', tiles: [{ x: 2, y: 2 }, { x: 3, y: 2 }],
            seats: [{ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 3 }, { x: 3, y: 3 }] },
        { id: 'general-2', label: 'Quiet corner', kind: 'GENERAL', tiles: [{ x: 2, y: 5 }, { x: 3, y: 5 }],
            seats: [{ x: 2, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 6 }, { x: 3, y: 6 }] },
        { id: 'flex-1', label: 'Table A', kind: 'FLEX', tiles: [{ x: 8, y: 2 }, { x: 9, y: 2 }],
            seats: [{ x: 8, y: 1 }, { x: 9, y: 1 }, { x: 8, y: 3 }, { x: 9, y: 3 }] },
        { id: 'flex-2', label: 'Table B', kind: 'FLEX', tiles: [{ x: 8, y: 5 }, { x: 9, y: 5 }],
            seats: [{ x: 8, y: 4 }, { x: 9, y: 4 }, { x: 8, y: 6 }, { x: 9, y: 6 }] },
        { id: 'flex-3', label: 'Table C', kind: 'FLEX', tiles: [{ x: 14, y: 2 }, { x: 15, y: 2 }],
            seats: [{ x: 14, y: 1 }, { x: 15, y: 1 }, { x: 14, y: 3 }, { x: 15, y: 3 }] },
        { id: 'flex-4', label: 'Table D', kind: 'FLEX', tiles: [{ x: 14, y: 5 }, { x: 15, y: 5 }],
            seats: [{ x: 14, y: 4 }, { x: 15, y: 4 }, { x: 14, y: 6 }, { x: 15, y: 6 }] },
    ],
};

const point = z.object({ x: z.number().int().min(0), y: z.number().int().min(0) });
const mapSchema = z.object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    version: z.number().int().positive(),
    tiles: z.array(z.string().min(3).max(200)).min(3).max(200),
    legend: z.record(z.string().length(1), z.object({ walkable: z.boolean(), asset: z.string().regex(/^[a-z0-9-]{1,40}$/) })),
    spawns: z.array(point).min(1).max(50),
    tables: z.array(z.object({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/), label: z.string().min(1).max(40), kind: z.enum(['GENERAL', 'FLEX']),
        tiles: z.array(point).max(40), seats: z.array(point).min(1).max(12),
    })).max(50),
});

// Validate geometry once; returns helpers bound to the map.
export function loadMap(raw = DEFAULT_MAP) {
    const map = mapSchema.parse(raw);
    const width = map.tiles[0].length;
    if (map.tiles.some(row => row.length !== width)) throw new Error('Map rows must have equal length.');
    for (const row of map.tiles) for (const ch of row) if (!map.legend[ch]) throw new Error(`Map tile "${ch}" has no legend entry.`);
    const inBounds = ({ x, y }) => y >= 0 && y < map.tiles.length && x >= 0 && x < width;
    const walkable = p => inBounds(p) && map.legend[map.tiles[p.y][p.x]].walkable;
    const ids = new Set();
    for (const table of map.tables) {
        if (ids.has(table.id)) throw new Error(`Duplicate table ${table.id}.`);
        ids.add(table.id);
        if (!table.seats.every(walkable)) throw new Error(`Table ${table.id} has a seat on a blocked tile.`);
    }
    if (!map.spawns.every(walkable)) throw new Error('Every spawn must be walkable.');
    return Object.freeze({ map: Object.freeze(map), width, height: map.tiles.length, walkable, inBounds });
}
