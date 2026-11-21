// Independent behavior and surface navigation. Coordinates describe the center of the paws.
// No React state, DOM, timers, or external pet engine dependencies.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const between = (rng, lo, hi) => lo + rng() * (hi - lo);

function surfaceGap(a, b) {
    return Math.max(0, a.left - b.right, b.left - a.right);
}

function canJump(a, b, width) {
    const rise = a.y - b.y;
    return surfaceGap(a, b) <= width * 1.15 && rise <= width * 1.65 &&
        (rise >= -width * 2.8 || b.id === 'floor');
}

function reachable(surfaces, start, width) {
    const parents = new Map([[start.id, null]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
        for (const next of surfaces) {
            if (!parents.has(next.id) && canJump(queue[i], next, width)) {
                parents.set(next.id, queue[i].id);
                queue.push(next);
            }
        }
    }
    return parents;
}

export function nearestSurface(surfaces, point) {
    return surfaces.map(s => ({ x: clamp(point.x, s.left, s.right), y: s.y, surface: s.id }))
        .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y))[0] || point;
}

export function chooseTarget(surfaces, position, rng = Math.random, away = false, width = position.width || 100) {
    const start = surfaces.find(s => s.id === position.surface) || surfaces.find(s => s.id === nearestSurface(surfaces, position).surface);
    if (!start) return position;
    const parents = reachable(surfaces, start, width);
    const candidates = surfaces.filter(s => parents.has(s.id)).flatMap(s =>
        [s.left, between(rng, s.left, s.right), s.right].map(x => ({ x, y: s.y, surface: s.id })));
    const distance = p => Math.hypot(p.x - position.x, p.y - position.y);
    const sorted = candidates.sort((a, b) => distance(b) - distance(a));
    if (away) {
        // Clear the current area quickly by walking along the existing ledge if possible.
        return sorted.find(p => p.surface === start.id && distance(p) >= width * 0.8) || sorted[0] || position;
    }
    const options = sorted.filter(p => distance(p) > width * 0.65);
    return options[Math.floor(rng() * options.length)] || sorted[0] || position;
}

export function planPath(surfaces, position, destination, width = position.width || 100) {
    const start = surfaces.find(s => s.id === position.surface);
    const end = surfaces.find(s => s.id === destination.surface);
    if (!start || !end) return [destination];
    const parents = reachable(surfaces, start, width);
    if (!parents.has(end.id)) return [];
    const chain = [];
    for (let id = end.id; id !== start.id; id = parents.get(id)) chain.unshift(surfaces.find(s => s.id === id));
    const steps = [];
    let current = start, x = position.x;
    for (const next of chain) {
        const left = Math.max(current.left, next.left), right = Math.min(current.right, next.right);
        const launch = left <= right ? clamp(x, left, right) : current.right < next.left ? current.right : current.left;
        const land = clamp(launch, next.left, next.right);
        if (Math.abs(x - launch) > 2) steps.push({ x: launch, y: current.y, surface: current.id });
        steps.push({ x: land, y: next.y, surface: next.id });
        current = next; x = land;
    }
    if (Math.abs(x - destination.x) > 2 || !steps.length) steps.push(destination);
    return steps;
}

export function makeCat(rng = Math.random) {
    const c = { x: 0, y: 0, width: 100, dir: 1, frame: 0, state: 'sleep', until: 0, distance: 0, target: null, mode: '', surface: null, queue: [], urgent: false, pets: 0, lastPet: -Infinity };

    function rest(now, sleeping = false) {
        c.state = sleeping ? 'sleep' : 'rest'; c.frame = sleeping ? 0 : 7;
        c.until = now + between(rng, sleeping ? 9000 : 1800, sleeping ? 28000 : 6500);
        c.target = null; c.queue = []; c.urgent = false;
    }
    function place(p, now, sleeping = true) { Object.assign(c, p); rest(now, sleeping); }
    function begin(p, now) {
        c.target = { ...p }; c.dir = Math.abs(p.x - c.x) < 1 ? c.dir : p.x < c.x ? -1 : 1; c.distance = 0;
        if (Math.abs(p.y - c.y) > 8) {
            c.state = 'jump'; c.start = { x: c.x, y: c.y, time: now };
            c.duration = clamp(Math.hypot(p.x - c.x, p.y - c.y) * 2.2, 380, 1150); c.frame = 4;
        } else { c.state = 'walk'; c.frame = 8; }
    }
    function move(p, now) { c.queue = []; c.urgent = false; begin(p, now); }
    function travel(p, now, surfaces, urgent = false) {
        const steps = planPath(surfaces, c, p, c.width);
        if (!steps.length) { rest(now); return; }
        c.urgent = urgent; c.queue = steps.slice(1); begin(steps[0], now);
    }
    function arrive(now, surfaces) {
        c.surface = c.target.surface; c.x = c.target.x; c.y = c.target.y;
        if (c.queue.length) {
            const point = c.queue.shift(), surface = surfaces.find(s => s.id === point.surface);
            if (surface) { begin({ x: clamp(point.x, surface.left, surface.right), y: surface.y, surface: surface.id }, now); return; }
        }
        rest(now);
    }
    function react(now, kind, surfaces) {
        if (kind === 'away') {
            const destination = chooseTarget(surfaces, c, rng, true);
            if (c.state === 'jump' || c.state === 'drag') { move(destination, now); c.urgent = true; }
            else travel(destination, now, surfaces, true);
            return;
        }
        if (kind === 'pet' || kind === 'curious') {
            if (kind === 'pet') {
                c.pets = now - c.lastPet < 2400 ? c.pets + 1 : 1; c.lastPet = now;
                if (c.pets >= 3 && !['jump','drag'].includes(c.state)) {
                    c.pets = 0; travel(chooseTarget(surfaces, c, rng, true), now, surfaces); return;
                }
            }
            if (c.state === 'sleep' || kind === 'pet') {
                // Mid-air petting should not freeze the character in mid-air.
                if (c.state === 'jump' || c.state === 'drag') return;
                c.state = 'wake'; c.frame = 1; c.until = now + 700; c.target = null; c.queue = []; c.urgent = false;
            }
            return;
        }
        if (kind === 'drag') { c.state = 'drag'; c.frame = 7; c.target = null; c.queue = []; c.urgent = false; }
        if (kind === 'drop') move(nearestSurface(surfaces, c), now);
    }
    function step(now, dt, surfaces, paused = false) {
        if (!surfaces.length || c.state === 'drag') return;
        if (paused) { if (c.state !== 'sleep') rest(now, true); return; }
        if (c.state === 'walk') {
            const d = c.target.x - c.x, n = Math.min(Math.abs(d), Math.max(45, c.width * 0.72) * (c.urgent ? 2.8 : 1) * dt);
            c.x += Math.sign(d) * n; c.distance += n;
            c.frame = 8 + Math.floor(c.distance / Math.max(1, c.width * 0.48) * 8) % 8;
            if (Math.abs(d) < 1 || n >= Math.abs(d)) arrive(now, surfaces);
        } else if (c.state === 'jump') {
            const t = clamp((now - c.start.time) / c.duration, 0, 1);
            c.x = c.start.x + (c.target.x - c.start.x) * t;
            c.y = c.start.y + (c.target.y - c.start.y) * t - Math.sin(Math.PI * t) * Math.min(65, c.width * 0.48);
            c.frame = t < 0.15 ? 4 : t < 0.85 ? 5 : 6;
            if (t === 1) arrive(now, surfaces);
        } else if (now >= c.until) {
            if (c.state === 'sleep') { c.state = 'wake'; c.frame = 1; c.until = now + 550; }
            else if (c.state === 'wake') { c.state = 'stretch'; c.frame = 3; c.until = now + 850; }
            else if (c.state === 'rest' && rng() < 0.35) rest(now, true);
            else travel(chooseTarget(surfaces, c, rng), now, surfaces);
        }
    }
    return { c, place, move, react, step, rest };
}
