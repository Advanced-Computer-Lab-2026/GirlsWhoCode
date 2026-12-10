// Original Mochi's World pixel art drawn by code (no third-party source): pieces the
// approved packs do not include (bed, cat tree, rotated desk, food icons).
// Colours follow the Corner Cafe pack's warm palette so everything sits together.
const { Pixels } = require('./pixels.cjs');

const C = {
    o: '#3b2a20', wood: '#a0643c', woodDark: '#7a4a2c', woodLight: '#c98a52', cream: '#f3e6c4', white: '#fbf5e6',
    plum: '#8a4b7a', plumLight: '#a8659a', plumDark: '#6d3a61', beige: '#d9c19a', beigeDark: '#b39a72',
    sisal: '#c9a46a', sisalDark: '#a8834f', teal: '#3f8f8c', tealLight: '#5fb3ad', red: '#c94a3c', redDark: '#8f2831',
    fish: '#7fa7c4', fishDark: '#4f7896', fishLight: '#c3dceb', pink: '#f2a7b8', berry: '#d6334a', gold: '#e3b341',
};

function bed({ rotated = false } = {}) {
    const p = new Pixels(32, 32);
    if (!rotated) {
        p.rect(1, 1, 30, 6, C.woodDark); p.rect(2, 2, 28, 1, C.woodLight);
        p.rect(1, 7, 30, 23, C.wood);
        p.rect(3, 7, 26, 21, C.cream);
        p.rect(5, 8, 9, 5, C.white); p.rect(18, 8, 9, 5, C.white);
        p.rect(5, 12, 9, 1, C.beigeDark); p.rect(18, 12, 9, 1, C.beigeDark);
        p.rect(3, 15, 26, 13, C.plum); p.rect(3, 15, 26, 2, C.plumLight);
        for (let y = 19; y < 27; y += 3) for (let x = 6 + (y % 2) * 2; x < 28; x += 5) p.set(x, y, C.plumDark);
        p.rect(2, 30, 3, 1, C.woodDark); p.rect(27, 30, 3, 1, C.woodDark);
    } else {
        p.rect(1, 3, 6, 26, C.woodDark); p.rect(2, 4, 1, 24, C.woodLight);
        p.rect(7, 3, 24, 26, C.wood);
        p.rect(7, 5, 22, 22, C.cream);
        p.rect(8, 7, 5, 7, C.white); p.rect(8, 17, 5, 7, C.white);
        p.rect(15, 5, 14, 22, C.plum); p.rect(15, 5, 2, 22, C.plumLight);
        for (let x = 19; x < 28; x += 3) for (let y = 8 + (x % 2) * 2; y < 26; y += 5) p.set(x, y, C.plumDark);
    }
    p.outline(C.o);
    return p;
}

function catTree({ rotated = false } = {}) {
    if (!rotated) {
        const p = new Pixels(16, 32);
        p.rect(1, 26, 14, 4, C.beige); p.rect(1, 29, 14, 1, C.beigeDark);
        p.rect(6, 8, 4, 18, C.sisal);
        for (let y = 9; y < 26; y += 2) p.rect(6, y, 4, 1, C.sisalDark);
        p.rect(9, 15, 6, 3, C.beige); p.rect(9, 17, 6, 1, C.beigeDark);
        p.rect(2, 4, 12, 4, C.beige); p.rect(2, 7, 12, 1, C.beigeDark);
        p.rect(4, 2, 8, 2, C.plum);
        p.outline(C.o);
        p.rect(13, 19, 1, 3, C.o); p.rect(12, 22, 3, 2, C.red);
        return p;
    }
    const p = new Pixels(32, 16);
    p.rect(1, 11, 30, 3, C.beige); p.rect(1, 13, 30, 1, C.beigeDark);
    p.rect(5, 4, 4, 7, C.sisal); p.rect(23, 4, 4, 7, C.sisal);
    for (let y = 5; y < 11; y += 2) { p.rect(5, y, 4, 1, C.sisalDark); p.rect(23, y, 4, 1, C.sisalDark); }
    p.rect(2, 2, 28, 3, C.beige); p.rect(12, 1, 8, 1, C.plum);
    p.outline(C.o);
    return p;
}

// A desk turned 90°, drawn to match the pack's 2×1 table (top, front edge and legs).
function deskVertical(table) {
    const p = new Pixels(16, 32);
    const top = table.colour(16, 5) ? `#${table.colour(16, 5)}` : C.woodLight;
    const edge = table.colour(16, 10) ? `#${table.colour(16, 10)}` : C.wood;
    p.rect(1, 1, 14, 24, top);
    p.rect(1, 25, 14, 3, edge);
    p.rect(2, 28, 2, 3, C.woodDark); p.rect(12, 28, 2, 3, C.woodDark);
    p.rect(3, 4, 1, 18, C.woodLight);
    p.outline(C.o);
    return p;
}

function kibble() {
    const p = new Pixels(16, 16);
    p.rect(2, 9, 12, 4, C.teal); p.rect(1, 8, 14, 2, C.tealLight); p.rect(4, 13, 8, 1, C.teal);
    [[4, 6], [6, 5], [8, 6], [10, 5], [5, 7], [7, 7], [9, 7], [11, 7], [7, 4]].forEach(([x, y], i) => p.rect(x, y, 2, 1, i % 2 ? C.woodDark : C.wood));
    p.outline(C.o);
    return p;
}

function fish() {
    const p = new Pixels(16, 16);
    p.map(1, 3, [
        '......ffff....',
        '....ffffffff.t',
        '..fffffffffftt',
        '.fefffffffff.t',
        '.ffffffffffftt',
        '..dddddddddd.t',
        '....dddddd....',
    ], { f: C.fish, e: C.o, d: C.fishDark, t: C.fishDark });
    p.rect(4, 5, 6, 1, C.fishLight);
    p.outline(C.o);
    return p;
}

function cake() {
    const p = new Pixels(16, 16);
    p.rect(1, 13, 14, 2, C.white);
    p.rect(3, 7, 10, 6, C.cream);
    p.rect(3, 9, 10, 1, C.pink); p.rect(3, 11, 10, 1, C.pink);
    p.rect(3, 6, 10, 1, C.white);
    p.rect(7, 3, 3, 3, C.berry); p.set(8, 2, '#4f8a3a');
    p.outline(C.o);
    return p;
}

module.exports = { bed, catTree, deskVertical, kibble, fish, cake };
