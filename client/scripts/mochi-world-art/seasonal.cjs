#!/usr/bin/env node
// Original winter and Christmas pixel art for Mochi's World, drawn in code
// (no third-party source). Same 16 px tile grid, top-down perspective and warm
// Corner Cafe palette as props.cjs, so the pieces sit with the licensed art.
//
//   node client/scripts/mochi-world-art/seasonal.cjs [--out <public/mochi-world>]
//
// Unlike build.cjs this needs no downloaded packs. The snowy-window overlay
// reads the already generated env/decor-window.png only to find which pixels
// are glass; it paints new pixels on those positions and copies nothing.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { Pixels, hex } = require('./pixels.cjs');

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, i, all) => (value.startsWith('--') ? [...pairs, [value.slice(2), all[i + 1]]] : pairs), []));
const OUT = args.out ?? path.join(__dirname, '..', '..', 'public', 'mochi-world');

const C = {
    o: '#3b2a20', pineDeep: '#173a2a', pineDark: '#1f4a35', pine: '#2e6b47', pineLight: '#4a8f5c', pineGlow: '#6fae74',
    snow: '#f4f7f6', snowShade: '#c9dbe3', snowBlue: '#9fbfd0', red: '#c94a3c', redDark: '#8f2831', redLight: '#e2725f',
    gold: '#e3b341', goldDark: '#b8862b', goldLight: '#f6d98a', warm: '#ffd97a', warmGlow: '#fff1c2',
    trunk: '#7a4a2c', wood: '#a0643c', woodLight: '#c98a52', brick: '#8f5a3c', brickDark: '#6d412b', roof: '#5a3427',
    sky: '#24365c', skyMid: '#3a5582', skyLow: '#5f80ab', cream: '#f3e6c4',
};

// Deterministic pseudo-random numbers, so the art is identical on every build.
function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// A tiered pine: tiers widen downwards; light comes from the upper left.
function pineTiers(p, cx, tiers, { snow = false } = {}) {
    for (const [y0, y1, w0, w1] of tiers) {
        for (let y = y0; y <= y1; y += 1) {
            const half = Math.round(w0 + ((w1 - w0) * (y - y0)) / Math.max(1, y1 - y0));
            const left = cx - half;
            const width = half * 2;
            p.rect(left, y, width, 1, C.pine);
            p.rect(left, y, Math.max(1, Math.round(width / 3)), 1, C.pineLight);
            p.rect(left + width - Math.max(1, Math.round(width / 4)), y, Math.max(1, Math.round(width / 4)), 1, C.pineDark);
            if (y === y1) p.rect(left, y, width, 1, C.pineDark);
            if (snow && y === y0 + 1) p.rect(left, y, Math.max(1, width - 1), 1, C.snow);
        }
    }
}

function christmasTree() {
    const p = new Pixels(16, 32);
    pineTiers(p, 8, [[4, 11, 1, 4], [10, 18, 2, 6], [17, 25, 3, 7]]);
    // Garland of warm lights winding down the tree.
    for (const [x, y] of [[6, 8], [9, 10], [5, 13], [8, 15], [11, 16], [4, 20], [7, 21], [10, 22], [12, 24], [6, 24]]) p.set(x, y, C.warm);
    for (const [x, y] of [[8, 7], [10, 13], [6, 17], [9, 19], [3, 23], [11, 20]]) { p.set(x, y, C.red); p.set(x, y + 1, C.redDark); }
    for (const [x, y] of [[7, 11], [4, 17], [12, 21], [8, 23]]) { p.set(x, y, C.gold); p.set(x, y + 1, C.goldDark); }
    // Star.
    p.map(6, 0, ['..g..', '.ggg.', 'ggwgg', '.ggg.', '.g.g.'], { g: C.gold, w: C.goldLight });
    // Trunk and pot.
    p.rect(7, 26, 2, 2, C.trunk);
    p.rect(4, 27, 8, 4, C.red); p.rect(4, 27, 8, 1, C.redLight); p.rect(4, 30, 8, 1, C.redDark);
    p.rect(4, 28, 8, 1, C.gold);
    p.outline(C.o);
    return p;
}

function gifts() {
    const p = new Pixels(16, 16);
    // Large red box with a gold ribbon.
    p.rect(1, 8, 8, 7, C.red); p.rect(1, 8, 8, 1, C.redLight); p.rect(1, 14, 8, 1, C.redDark);
    p.rect(4, 8, 2, 7, C.gold); p.rect(1, 10, 8, 1, C.gold);
    p.map(3, 6, ['g..g', '.gg.'], { g: C.gold });
    // Green box with a red ribbon.
    p.rect(9, 10, 6, 5, C.pine); p.rect(9, 10, 6, 1, C.pineLight); p.rect(9, 14, 6, 1, C.pineDark);
    p.rect(11, 10, 2, 5, C.red); p.rect(9, 12, 6, 1, C.red);
    // Small cream box on top.
    p.rect(9, 6, 5, 4, C.cream); p.rect(9, 9, 5, 1, C.snowShade); p.rect(11, 6, 1, 4, C.red);
    p.outline(C.o);
    return p;
}

// Tileable swag of pine with warm lights and a bauble, hung along the top of
// a wall tile. Both edges meet at the same height so it repeats seamlessly.
function garland() {
    const p = new Pixels(16, 16);
    for (let x = 0; x < 16; x += 1) {
        const y = 2 + Math.round(3 * Math.sin((Math.PI * x) / 16));
        p.set(x, y - 1, C.pineLight);
        p.set(x, y, C.pine);
        p.set(x, y + 1, C.pineDark);
        if (x % 3 === 0) p.set(x, y - 2, C.pineGlow);
    }
    p.set(3, 5, C.warm); p.set(12, 5, C.warm); p.set(7, 7, C.warmGlow);
    p.map(7, 6, ['.r.', 'rRr', '.r.'], { r: C.red, R: C.redLight });
    p.set(8, 9, C.redDark);
    return p;
}

function wreath() {
    const p = new Pixels(16, 16);
    const rand = seeded(7);
    for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d > 6.5 || d < 3.2) continue;
            const shade = x + y < 13 ? C.pineLight : x + y > 18 ? C.pineDark : C.pine;
            p.set(x, y, rand() < 0.12 ? C.pineGlow : shade);
        }
    }
    for (const [x, y] of [[3, 5], [11, 3], [12, 9], [4, 11], [8, 2]]) p.set(x, y, C.red);
    p.map(5, 11, ['rr.rr', '.rRr.', '.r.r.'], { r: C.red, R: C.redLight });
    p.outline(C.o);
    return p;
}

// Snowy night seen through the existing window: painted only on glass pixels.
function windowSnow(window) {
    const p = new Pixels(window.width, window.height);
    const glass = new Set(['bfe6ee', 'eefafc']);
    const rand = seeded(19);
    const isGlass = (x, y) => glass.has(window.colour(x, y));
    // Each pane is a run of glass rows; colour by depth within its pane.
    for (let x = 0; x < window.width; x += 1) {
        let top = null;
        for (let y = 0; y <= window.height; y += 1) {
            if (y < window.height && isGlass(x, y)) { if (top === null) top = y; continue; }
            if (top === null) continue;
            const bottom = y - 1;
            const height = bottom - top + 1;
            for (let j = top; j <= bottom; j += 1) {
                const depth = (j - top) / Math.max(1, height - 1);
                p.set(x, j, depth < 0.4 ? C.sky : depth < 0.75 ? C.skyMid : C.skyLow);
            }
            // Snow banked against the bottom of each pane.
            const drift = 1 + ((x * 7) % 3 === 0 ? 1 : 0);
            for (let j = 0; j < drift; j += 1) p.set(x, bottom - j, j === 0 ? C.snowShade : C.snow);
            p.set(x, bottom - drift, C.snow);
            top = null;
        }
    }
    // Falling snowflakes.
    for (let i = 0; i < 26; i += 1) {
        const x = Math.floor(rand() * window.width);
        const y = Math.floor(rand() * window.height);
        if (isGlass(x, y) && p.colour(x, y) !== null && !['f4f7f6', 'c9dbe3'].includes(p.colour(x, y))) p.set(x, y, C.snow);
    }
    // Snow resting on the outer sill.
    for (let x = 1; x < window.width - 1; x += 1) {
        if (!window.alpha(x, 30)) continue;
        p.set(x, 30, x % 5 === 0 ? C.snowShade : C.snow);
        if (x % 4 === 1) p.set(x, 29, C.snow);
    }
    return p;
}

// Header banner: snowy pines and a lit campus building on a transparent
// background, drawn at 1 art pixel per unit and scaled up by CSS.
function banner() {
    const W = 220;
    const H = 46;
    const p = new Pixels(W, H);
    const rand = seeded(42);
    // Snow ground with gentle drifts.
    for (let x = 0; x < W; x += 1) {
        const ground = 38 + Math.round(2 * Math.sin(x / 13) + Math.sin(x / 5));
        p.rect(x, ground, 1, H - ground, C.snow);
        p.set(x, ground, C.snowShade);
    }
    // Campus building: body, roof with snow, lit windows and a central tower.
    const bx = 118;
    const bw = 76;
    p.rect(bx, 20, bw, 19, C.brick);
    p.rect(bx, 20, bw, 1, C.brickDark);
    for (let x = bx - 2; x < bx + bw + 2; x += 1) { p.set(x, 18, C.roof); p.set(x, 19, C.roof); p.set(x, 17, C.snow); }
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 12; col += 1) {
            const x = bx + 3 + col * 6;
            const y = 23 + row * 5;
            if (x > bx + 33 && x < bx + 42) continue;
            p.rect(x, y, 3, 3, rand() < 0.8 ? C.warm : C.goldDark);
            p.set(x, y, C.warmGlow);
        }
    }
    const tx = bx + 33;
    p.rect(tx, 8, 10, 31, C.brick);
    p.rect(tx, 8, 10, 1, C.brickDark);
    p.map(tx - 1, 3, ['....ss....', '...rrrr...', '..rrrrrr..', '.rrrrrrrr.', 'ssssssssss'].map(r => `${r}..`), { r: C.roof, s: C.snow });
    p.rect(tx + 3, 12, 4, 4, C.cream); p.set(tx + 5, 13, C.o); p.set(tx + 5, 14, C.o); p.set(tx + 6, 14, C.o);
    p.rect(tx + 3, 30, 4, 9, C.warm); p.rect(tx + 3, 30, 4, 1, C.goldDark);
    p.rect(tx + 2, 20, 6, 4, C.warm);
    // Pines of varied heights, front and back.
    const pines = [[8, 22], [20, 28], [33, 18], [46, 25], [60, 20], [74, 27], [88, 19], [101, 24], [206, 26], [196, 19], [214, 18]];
    for (const [cx, height] of pines) {
        const top = 40 - height;
        const t = Math.max(3, Math.round(height / 3));
        pineTiers(p, cx, [[top, top + t, 1, 3], [top + t - 1, top + 2 * t, 2, 5], [top + 2 * t - 1, top + 3 * t, 3, 7]].map(([a, b, w0, w1]) => [a, b, w0, Math.min(w1, Math.round(height / 3.4))]), { snow: true });
        p.rect(cx - 1, top + 3 * t + 1, 2, Math.max(0, 40 - (top + 3 * t + 1)), C.trunk);
    }
    // A few warm string lights on the nearest pines.
    for (const [x, y] of [[19, 24], [22, 30], [45, 26], [47, 32], [73, 23], [76, 30], [205, 25]]) p.set(x, y, C.warm);
    p.outline(C.pineDeep);
    return p;
}

async function load(file) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return new Pixels(info.width, info.height, data);
}
async function save(pixels, rel) {
    const file = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp(pixels.data, { raw: { width: pixels.width, height: pixels.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
    return rel;
}

(async () => {
    const written = [];
    written.push(await save(christmasTree(), 'env/decor-xmas-tree.png'));
    written.push(await save(gifts(), 'env/decor-gifts.png'));
    written.push(await save(garland(), 'env/decor-garland.png'));
    written.push(await save(wreath(), 'env/decor-wreath.png'));
    written.push(await save(windowSnow(await load(path.join(OUT, 'env/decor-window.png'))), 'env/decor-window-snow.png'));
    written.push(await save(banner(), 'season/banner.png'));
    console.log(`Wrote ${written.length} files: ${written.join(', ')}`);
})().catch(error => { console.error(error); process.exit(1); });

module.exports = { hex };
