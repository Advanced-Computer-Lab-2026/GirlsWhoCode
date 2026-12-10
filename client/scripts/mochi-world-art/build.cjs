#!/usr/bin/env node
// Mochi's World art build. Converts the approved third-party sources into the
// asset contract (Docs/mochi-world/asset-contract.md) and writes them to
// client/public/mochi-world/. See CREDITS.md in this folder for licences.
//
//   node client/scripts/mochi-world-art/build.cjs --lpc <cat_0.png> --cafe <CornerCafe folder>
//
// Sources are not stored in the repository (the Corner Cafe licence forbids
// republishing the pack on its own). Download them from the links in CREDITS.md.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { Pixels } = require('./pixels.cjs');
const { buildCats } = require('./cats.cjs');
const props = require('./props.cjs');

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, i, all) => (value.startsWith('--') ? [...pairs, [value.slice(2), all[i + 1]]] : pairs), []));
if (!args.lpc || !args.cafe) {
    console.error('Usage: node build.cjs --lpc <cat_0.png> --cafe <CornerCafe folder> [--out <public/mochi-world>]');
    process.exit(1);
}
const OUT = args.out ?? path.join(__dirname, '..', '..', 'public', 'mochi-world');
const SPRITES = path.join(args.cafe, 'sprites');

async function load(file) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return new Pixels(info.width, info.height, data);
}
async function save(pixels, file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp(pixels.data, { raw: { width: pixels.width, height: pixels.height, channels: 4 } }).png({ compressionLevel: 9, palette: false }).toFile(file);
}
const sprite = name => load(path.join(SPRITES, `${name}.png`));

// Environment keys -> Corner Cafe sprite names (copied unchanged at 16 px per tile).
const ENV = {
    floor: 'floor_wood_a', 'floor-checker': 'floor_checker', 'room-floor': 'floor_wood_a',
    'wall-crown': 'wall_crown', 'wall-plain': 'wall_plain', 'wall-base': 'wall_base',
    'wall-side-l': 'wall_side_l', 'wall-side-r': 'wall_side_r', 'wall-bottom': 'wall_bottom',
    'wall-corner-bl': 'wall_corner_bl', 'wall-corner-br': 'wall_corner_br', 'wall-shadow': 'floor_wall_shadow',
    'table-2x1': 'table_rect_2x1', table: 'table_square',
    'counter-l': 'counter_l', counter: 'counter_m', 'counter-r': 'counter_r',
    'decor-window': 'window_2x2', 'decor-curtain-l': 'curtain_l', 'decor-curtain-r': 'curtain_r',
    'decor-bookshelf-tall': 'bookshelf_tall_1x2', 'decor-bookshelf-a': 'bookshelf_2x2_a', 'decor-bookshelf-b': 'bookshelf_2x2_b',
    'decor-menu-board': 'menu_board_1x2', 'decor-clock': 'wall_clock', 'decor-frame-a': 'picture_frame_a', 'decor-frame-b': 'picture_frame_b',
    'decor-plant': 'plant_floor', 'decor-plant-hanging': 'plant_hanging', 'decor-sconce': 'sconce', 'decor-wall-shelf': 'wall_shelf_2x1',
    'decor-espresso': 'espresso_machine', 'decor-cake-display': 'cake_display', 'decor-bread': 'bread_basket', 'decor-teapot': 'teapot',
    'decor-tip-jar': 'tip_jar', 'decor-register': 'cash_register', 'decor-door-mat': 'door_mat', 'decor-neon': 'neon_open_2x1',
    'decor-book-stack': 'book_stack',
    'furniture-desk-study': 'table_rect_2x1', 'furniture-chair-cushion': 'armchair_teal', 'furniture-plant-potted': 'plant_floor',
    'furniture-bookshelf-tall': 'bookshelf_tall_1x2', 'furniture-lamp-reading': 'lamp_floor',
};
// Chairs in four colourways; the chair art is chosen by which way the seat faces.
const CHAIR_COLOURS = { teal: '', mustard: '_mustard', red: '_red', blue: '_blue' };
const CHAIR_FACING = { down: 'chair_front', up: 'chair_back', left: 'chair_side_l', right: 'chair_side_r' };
// Visually symmetric 1×1 furniture looks the same rotated (its footprint does not change).
const SAME_WHEN_ROTATED = ['furniture-chair-cushion', 'furniture-plant-potted', 'furniture-bookshelf-tall', 'furniture-lamp-reading', 'furniture-rug-round'];

// Compose a w×h rug from the pack's nine-slice rug tiles.
async function rug(w, h) {
    const parts = {};
    for (const n of ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br']) parts[n] = await sprite(`rug_${n}`);
    const out = new Pixels(w * 16, h * 16);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        const v = y === 0 ? 't' : y === h - 1 ? 'b' : '';
        const u = x === 0 ? 'l' : x === w - 1 ? 'r' : '';
        const name = (v + u) || 'c';
        out.blit(parts[name], 0, 0, 16, 16, x * 16, y * 16);
    }
    return out;
}

(async () => {
    const written = [];
    const write = async (pixels, rel) => { await save(pixels, path.join(OUT, rel)); written.push(rel); };

    const { cats, accessories } = buildCats(await load(args.lpc));
    for (const [id, sheet] of Object.entries({ ...cats, ...accessories })) await write(sheet, `v2/${id}.png`);

    for (const [id, name] of Object.entries(ENV)) await write(await sprite(name), `env/${id}.png`);
    for (const [colour, suffix] of Object.entries(CHAIR_COLOURS)) {
        for (const [facing, name] of Object.entries(CHAIR_FACING)) await write(await sprite(`${name}${suffix}`), `env/chair-${colour}-${facing}.png`);
    }
    await write(await rug(4, 6), 'env/decor-rug-4x6.png');
    await write(await rug(3, 3), 'env/decor-rug-3x3.png');
    await write(await rug(2, 2), 'env/furniture-rug-round.png');

    await write(props.bed(), 'env/furniture-bed-cozy.png');
    await write(props.bed({ rotated: true }), 'env/furniture-bed-cozy-r90.png');
    await write(props.catTree(), 'env/furniture-cat-tree.png');
    await write(props.catTree({ rotated: true }), 'env/furniture-cat-tree-r90.png');
    await write(props.deskVertical(await sprite('table_rect_2x1')), 'env/furniture-desk-study-r90.png');
    for (const id of SAME_WHEN_ROTATED) fs.copyFileSync(path.join(OUT, `env/${id}.png`), path.join(OUT, `env/${id}-r90.png`));
    written.push(...SAME_WHEN_ROTATED.map(id => `env/${id}-r90.png`));

    await write(props.kibble(), 'env/food-kibble-crunchy.png');
    await write(props.fish(), 'env/food-fish-snack.png');
    await write(props.cake(), 'env/food-cake-strawberry.png');

    console.log(`Wrote ${written.length} files to ${OUT}`);
})().catch(error => { console.error(error); process.exit(1); });
