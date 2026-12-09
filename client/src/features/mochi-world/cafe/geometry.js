// Client-side helpers over the server-provided map. The server validates
// every step; these only plan paths for click-to-move.
export function createGeometry(map) {
    const height = map.tiles.length;
    const width = map.tiles[0]?.length ?? 0;
    const walkable = (x, y) => y >= 0 && y < height && x >= 0 && x < width && Boolean(map.legend[map.tiles[y][x]]?.walkable);
    return { width, height, walkable };
}

// Breadth-first path of orthogonal steps, excluding the start tile.
export function findPath(geometry, from, to, maxNodes = 5000) {
    if (!geometry.walkable(to.x, to.y)) return null;
    const key = p => `${p.x},${p.y}`;
    const previous = new Map([[key(from), null]]);
    const queue = [from];
    while (queue.length && previous.size < maxNodes) {
        const current = queue.shift();
        if (current.x === to.x && current.y === to.y) {
            const path = [];
            for (let p = current; p && key(p) !== key(from); p = previous.get(key(p))) path.unshift(p);
            return path;
        }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const next = { x: current.x + dx, y: current.y + dy };
            if (!previous.has(key(next)) && geometry.walkable(next.x, next.y)) {
                previous.set(key(next), current);
                queue.push(next);
            }
        }
    }
    return null;
}
