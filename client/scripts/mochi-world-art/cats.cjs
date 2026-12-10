// Builds the directional cat sheets and accessory sheets from
// "[LPC] Cats and Dogs" by bluecarrot16 (CC-BY 3.0), see CREDITS.md.
//
// Source layout (cat_0.png, 32×32 frames, four 4-column colour blocks:
// white, golden, brown, black). Rows: 0 walk right ×3 + lying right,
// 1 walk up ×3, 2 walk down ×3, 3 walk left ×3 + lying left, 4 sitting front ×4.
//
// Output follows SPRITE_SHEET in cafe/sprites.js: 32×32 frames, 8 columns
// (idle 0–1, walk 2–5, sit 6–7) × 4 rows (down, left, right, up), anchor (16, 30).
const { Pixels } = require('./pixels.cjs');

const FRAME = 32;
const ANCHOR_Y = 30;
const DIRECTIONS = ['down', 'left', 'right', 'up'];

// [sourceRow, sourceCol, { blink, bottom }] per destination column, per direction.
// `bottom` is the row the lowest pixel lands on (feet on the anchor; seated poses sit
// a little higher so they rest on the chair seat).
const FRAMES = {
    down: [[2, 1], [2, 1, { blink: true }], [2, 0], [2, 1], [2, 2], [2, 1], [4, 0, { bottom: 27 }], [4, 1, { bottom: 27 }]],
    left: [[3, 1], [3, 1, { blink: true }], [3, 0], [3, 1], [3, 2], [3, 1], [3, 3, { bottom: 26 }], [3, 3, { bottom: 26, blink: true }]],
    right: [[0, 1], [0, 1, { blink: true }], [0, 0], [0, 1], [0, 2], [0, 1], [0, 3, { bottom: 26 }], [0, 3, { bottom: 26, blink: true }]],
    up: [[1, 1], [1, 1], [1, 0], [1, 1], [1, 2], [1, 1], [1, 1, { bottom: 27 }], [1, 1, { bottom: 27 }]],
};

// Template palette (the white block) and the eye pixels found only in the black block.
const T = { base: 'efe9e7', mid: 'b7b3b2', shadow: '827c7c', outline: '3a3737', earLight: 'd6b39d', earDark: 'bc8b6d' };
const EYE = { '499231': 'light', '006b46': 'dark', '004337': 'dark' };

const COATS = {
    white: { base: '#f2ede6', mid: '#c9c2b8', shadow: '#948b82', outline: '#3a3737', earLight: '#e2b1a4', earDark: '#c48675' },
    ginger: { base: '#f0a85e', mid: '#d4823f', shadow: '#a35a2c', outline: '#3d2a22', earLight: '#f2c3a0', earDark: '#c97c5e' },
    black: { base: '#4f4752', mid: '#3c343f', shadow: '#2b242e', outline: '#17121a', earLight: '#b66e57', earDark: '#9c4f43' },
    grey: { base: '#b2b3bb', mid: '#8f909a', shadow: '#686a75', outline: '#33343b', earLight: '#d9b2a8', earDark: '#b8877c' },
    tabby: { base: '#c9a273', mid: '#a57e55', shadow: '#73563a', outline: '#3a2c22', earLight: '#e2b79a', earDark: '#bf8a6c', stripes: true },
    calico: { base: '#f2ede6', mid: '#c9c2b8', shadow: '#948b82', outline: '#3a3737', earLight: '#e2b1a4', earDark: '#c48675', patches: true },
};
const PATCH = {
    orange: { base: '#f0a85e', mid: '#d4823f', shadow: '#a35a2c' },
    dark: { base: '#4f4752', mid: '#3c343f', shadow: '#2b242e' },
};
const EYES = {
    amber: { light: '#f4b73c', dark: '#a8641a' },
    green: { light: '#7ccc55', dark: '#2e7a34' },
    blue: { light: '#7cc0f2', dark: '#2f68b0' },
    hazel: { light: '#c2a552', dark: '#6b5a2a' },
};

// Per-frame features measured on the source art, used to align accessories.
function measure(frame, eyes, facing) {
    const box = frame.bbox();
    const eyePixels = [];
    for (let y = 0; y < FRAME; y += 1) for (let x = 0; x < FRAME; x += 1) if (eyes.alpha(x, y)) eyePixels.push({ x, y });
    const eyeY = eyePixels.length ? Math.min(...eyePixels.map(p => p.y)) : null;
    const eyeX = eyePixels.length ? eyePixels.reduce((s, p) => s + p.x, 0) / eyePixels.length : null;
    let headX;
    if (facing === 'up' || facing === 'down') {
        // Mean x of the top three rows (ears and crown).
        const xs = [];
        for (let y = box.top; y < box.top + 3; y += 1) for (let x = box.left; x <= box.right; x += 1) if (frame.alpha(x, y)) xs.push(x);
        headX = Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
    } else if (eyeX != null) headX = Math.round(eyeX + (facing === 'right' ? -1 : 1));
    // Sleeping (lying) poses have closed eyes: the head is the face-side end of the body.
    else headX = facing === 'right' ? box.right - 4 : box.left + 4;
    // Head top: highest opaque pixel within three columns of the head centre.
    let headTop = box.bottom;
    for (let x = headX - 3; x <= headX + 3; x += 1) for (let y = box.top; y <= box.bottom; y += 1) if (frame.alpha(x, y)) { headTop = Math.min(headTop, y); break; }
    const estimated = eyeY == null && facing !== 'up';
    return { box, eyePixels, eyeY: estimated ? headTop + 5 : eyeY, eyeX: estimated ? headX + (facing === 'right' ? 1 : -1) : eyeX, headX, headTop };
}

// Load one 32×32 source frame from a colour block and shift it so its lowest pixel sits on `bottom`.
function sourceFrame(sheet, block, row, col, bottom) {
    const raw = new Pixels(FRAME, FRAME);
    raw.blit(sheet, block * 128 + col * FRAME, row * FRAME, FRAME, FRAME, 0, 0);
    const box = raw.bbox();
    const out = new Pixels(FRAME, FRAME);
    out.blit(raw, 0, 0, FRAME, FRAME, 0, bottom - box.bottom);
    return { pixels: out, shift: bottom - box.bottom };
}

function buildFrames(sheet) {
    // Row bottoms are aligned per source row so the walk cycle keeps its bob.
    const rowBottom = {};
    for (const row of [0, 1, 2, 3, 4]) {
        let max = 0;
        for (let col = 0; col < 3; col += 1) {
            const raw = new Pixels(FRAME, FRAME);
            raw.blit(sheet, col * FRAME, row * FRAME, FRAME, FRAME, 0, 0);
            max = Math.max(max, raw.bbox().bottom);
        }
        rowBottom[row] = max;
    }
    const frames = {};
    for (const facing of DIRECTIONS) {
        frames[facing] = FRAMES[facing].map(([row, col, opts = {}]) => {
            const raw = new Pixels(FRAME, FRAME);
            raw.blit(sheet, col * FRAME, row * FRAME, FRAME, FRAME, 0, 0);
            const shift = opts.bottom != null ? opts.bottom - raw.bbox().bottom : ANCHOR_Y - rowBottom[row];
            const template = new Pixels(FRAME, FRAME);
            template.blit(raw, 0, 0, FRAME, FRAME, 0, shift);
            const eyesRaw = new Pixels(FRAME, FRAME);
            eyesRaw.blit(sheet, 3 * 128 + col * FRAME, row * FRAME, FRAME, FRAME, 0, 0);
            const eyes = new Pixels(FRAME, FRAME);
            for (let y = 0; y < FRAME; y += 1) for (let x = 0; x < FRAME; x += 1) {
                const c = eyesRaw.colour(x, y);
                if (c && EYE[c] && template.alpha(x, y + shift)) eyes.set(x, y + shift, EYE[c] === 'light' ? '#ffffff' : '#000000');
            }
            return { template, eyes, blink: Boolean(opts.blink), facing, features: measure(template, eyes, facing) };
        });
    }
    return frames;
}

function coatColour(coat, role, x, y, frame) {
    if (coat.patches && ['base', 'mid', 'shadow'].includes(role)) {
        const { box } = frame.features;
        const u = (x - box.left) / Math.max(1, box.right - box.left);
        const v = (y - box.top) / Math.max(1, box.bottom - box.top);
        const side = frame.facing === 'left' || frame.facing === 'right';
        const uu = frame.facing === 'left' ? 1 - u : u;
        if (side ? (uu > 0.55 && v < 0.6) : (u < 0.42 && v < 0.45)) return PATCH.orange[role];
        if (side ? (uu > 0.12 && uu < 0.42 && v > 0.25 && v < 0.7) : (u > 0.58 && v > 0.45 && v < 0.85)) return PATCH.dark[role];
    }
    if (coat.stripes && (role === 'base' || role === 'mid')) {
        const { box } = frame.features;
        const side = frame.facing === 'left' || frame.facing === 'right';
        if (y < box.bottom - 3 && (side ? x % 3 === 0 : (y % 3 === 0 && y < box.top + 12))) return coat.shadow;
    }
    return coat[role];
}

function paintCat(frame, coat, eyes) {
    const out = new Pixels(FRAME, FRAME);
    for (let y = 0; y < FRAME; y += 1) for (let x = 0; x < FRAME; x += 1) {
        const c = frame.template.colour(x, y);
        if (!c) continue;
        if (frame.eyes.alpha(x, y)) {
            const light = frame.eyes.colour(x, y) === 'ffffff';
            out.set(x, y, frame.blink ? (light ? coat.shadow : coat.outline) : (light ? eyes.light : eyes.dark));
            continue;
        }
        const role = Object.keys(T).find(k => T[k] === c) ?? 'outline';
        out.set(x, y, coatColour(coat, role, x, y, frame));
    }
    return out;
}

// ---- Accessories: small pixel maps aligned to the measured head and eyes. ----
const ACC = {
    beanie: { K: '#4b9da5', k: '#2f6f78', B: '#e8ba78', b: '#b98a4f', P: '#f6efe1', o: '#2b180d' },
    cap: { D: '#2a2732', d: '#16131c', G: '#e8ba78', o: '#0d0b10' },
    glasses: { F: '#2b180d', L: '#d8edf2' },
    scarf: { R: '#c0443c', r: '#8f2831', W: '#f1e6d2' },
    bow: { R: '#e05a8a', r: '#a93766', K: '#f4c2d6' },
    pack: { A: '#4b9da5', a: '#2f6f78', S: '#53301e', B: '#e8ba78', o: '#1f1410' },
};

function drawAccessory(id, frame) {
    const out = new Pixels(FRAME, FRAME);
    const { headX, headTop, eyeY, eyePixels, box } = frame.features;
    const f = frame.facing;
    const side = f === 'left' || f === 'right';
    const mirror = f === 'left';
    // Face-relative x for side views: positive is towards the nose.
    const sx = (offset, width) => (f === 'right' ? headX + offset : headX - offset - width + 1);
    if (id === 'beanie-cozy') {
        const P = ACC.beanie;
        if (side) out.map(sx(-4, 8), headTop - 1, ['..oPPo..', '.oKKKKo.', 'oKkKkKKo', 'oBbBbBBo'], P, { mirror });
        else out.map(headX - 4, headTop - 2, ['...oo...', '..oPPo..', '.oKKKKo.', 'oKkKKkKo', 'oKKkKKKo', 'oBbBBbBo'].map(r => r), P);
    } else if (id === 'cap-graduation') {
        const P = ACC.cap;
        if (side) out.map(sx(-6, 12), headTop - 1, ['oooooooooooo', 'oDDDDDDDDDDo', '...odddddo..', '...oooooo...'], P, { mirror });
        else out.map(headX - 6, headTop - 2, ['.ooooooooooo.', 'oDDDDDDDDDDDo', '.oooodddoooo.', '....odddo..G.', '.....ooo...G.', '...........G.'], P);
    } else if (id === 'glasses-round') {
        const P = ACC.glasses;
        if (f === 'up' || !eyePixels.length) return out;
        if (side) {
            const ex = Math.round(frame.features.eyeX);
            const ey = eyeY;
            const rows = ['FFF.', 'FLF.', 'FFFF'];
            out.map(f === 'right' ? ex - 1 : ex - 2, ey - 1, rows, P, { mirror });
        } else {
            const xs = eyePixels.map(p => p.x);
            const left = Math.min(...xs);
            const right = Math.max(...xs);
            // Two rings around the eyes joined by a bridge.
            for (const cx of [left, right]) {
                for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
                    if (!frame.eyes.alpha(cx + dx, eyeY + dy)) out.set(cx + dx, eyeY + dy, P.F);
                }
            }
            for (let x = left + 2; x <= right - 2; x += 1) out.set(x, eyeY - 1, P.F);
        }
    } else if (id === 'scarf-study' || id === 'bow-ribbon') {
        const scarf = id === 'scarf-study';
        const P = scarf ? ACC.scarf : ACC.bow;
        const neckY = (eyeY ?? headTop + 6) + (f === 'up' ? 2 : 4);
        if (side) {
            const nx = f === 'right' ? headX - 2 : headX + 2;
            if (scarf) {
                out.map(nx - 2, neckY - 1, ['.RR.', 'RWRr', 'RRRr', '.rR.', '..r.'], P, { mirror });
            } else out.map(nx - 1, neckY, ['RKR', 'rRr'], P, { mirror });
        } else if (scarf) {
            out.map(headX - 4, neckY, ['RRWRRWRR', 'rRRRRRRr', ...(f === 'down' ? ['.....Rr.', '.....rr.'] : [])], P);
        } else if (f === 'down') {
            out.map(headX - 2, neckY, ['RR.RR', 'RrKrR', 'RR.RR'], P);
        } else out.map(headX - 1, neckY, ['rRr'], P);
    } else if (id === 'backpack-mini') {
        const P = ACC.pack;
        if (side) {
            // On the back, behind the shoulders (away from the face).
            const bodyTop = (() => {
                const x = f === 'right' ? box.left + 7 : box.right - 7;
                for (let y = box.top; y <= box.bottom; y += 1) if (frame.template.alpha(x, y)) return y;
                return box.top + 8;
            })();
            out.map(f === 'right' ? box.left + 4 : box.right - 9, bodyTop - 3, ['.oooo.', 'oAAAAo', 'oABBAo', 'oaAAao', '.oooo.'], P, { mirror });
        } else if (f === 'up') {
            out.map(headX - 3, headTop + 9, ['.ooooo.', 'oAAAAAo', 'oABBBAo', 'oAAAAAo', 'oaaaaao', '.ooooo.'], P);
        } else {
            // Facing down the pack is behind the cat: only the straps show.
            out.map(headX - 4, (eyeY ?? headTop + 6) + 4, ['S......S', 'S......S'], P);
        }
    }
    return out;
}

const ACCESSORIES = ['beanie-cozy', 'glasses-round', 'cap-graduation', 'scarf-study', 'bow-ribbon', 'backpack-mini'];

function sheetOf(frames, paint) {
    const sheet = new Pixels(FRAME * 8, FRAME * 4);
    DIRECTIONS.forEach((facing, row) => frames[facing].forEach((frame, col) => {
        sheet.blit(paint(frame), 0, 0, FRAME, FRAME, col * FRAME, row * FRAME);
    }));
    return sheet;
}

function buildCats(sheet) {
    const frames = buildFrames(sheet);
    const cats = {};
    for (const [coatId, coat] of Object.entries(COATS)) {
        for (const [eyeId, eyes] of Object.entries(EYES)) cats[`cat-${coatId}-${eyeId}`] = sheetOf(frames, f => paintCat(f, coat, eyes));
    }
    const accessories = {};
    for (const id of ACCESSORIES) accessories[`acc-${id}`] = sheetOf(frames, f => drawAccessory(id, f));
    return { cats, accessories, frames };
}

module.exports = { buildCats, FRAME, COATS, EYES, ACCESSORIES };
