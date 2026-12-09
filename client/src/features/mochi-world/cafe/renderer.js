import { imageFor, imageForSrc, SLOT_ORDER } from './assets.js';
import { avatarState, DECORATIONS, frameFor, seatFacing, sheetSrc, SPRITE_SHEET } from './sprites.js';

// Pure canvas rendering. Knows nothing about networking: it draws whatever
// map and participant state it is given, at whatever tile size fits.
// Optional `motion` ({ now, lastMovedAt: Map<participantId, ms> }) drives
// Art Pack V2 animation; without it avatars render as idle.
export function drawCafe(ctx, { map, participants, self, theme, tileSize, tableSeats, motion = null }) {
    const { width, height } = ctx.canvas;
    const now = motion?.now ?? 0;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    map.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
        const asset = map.legend[ch]?.asset ?? 'floor';
        const image = imageFor(asset);
        if (image) ctx.drawImage(image, x * tileSize, y * tileSize, tileSize, tileSize);
        else {
            ctx.fillStyle = theme[asset] ?? theme.floor;
            ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
        }
    }));
    ctx.fillStyle = theme.seat;
    const seatArt = imageFor('seat');
    for (const seat of tableSeats) {
        if (seatArt) { ctx.drawImage(seatArt, seat.x * tileSize, seat.y * tileSize, tileSize, tileSize); continue; }
        ctx.beginPath();
        ctx.arc((seat.x + 0.5) * tileSize, (seat.y + 0.5) * tileSize, tileSize * 0.18, 0, Math.PI * 2);
        ctx.fill();
    }
    const decorations = DECORATIONS[map.id] ?? [];
    drawDecorations(ctx, decorations, 'under', tileSize);
    const everyone = [...participants, ...(self ? [{ ...self, isSelf: true }] : [])]
        .sort((a, b) => a.y - b.y); // nearer avatars overlap farther ones
    for (const p of everyone) {
        const seat = p.tableId ? tableSeats.find(s => s.x === p.x && s.y === p.y) : null;
        const pose = {
            state: avatarState(p, { now, lastMovedAt: motion?.lastMovedAt?.get(p.participantId) ?? 0, seated: Boolean(seat) }),
            facing: (seat && seatFacing(map, seat)) || p.facing || 'down',
        };
        drawAvatar(ctx, p, theme, tileSize, { pose, now });
    }
    drawDecorations(ctx, decorations, 'over', tileSize);
}

function drawDecorations(ctx, decorations, layer, tileSize) {
    for (const d of decorations) {
        if ((d.layer ?? 'under') !== layer) continue;
        const image = imageFor(d.asset);
        if (image) ctx.drawImage(image, d.x * tileSize, d.y * tileSize, (d.w ?? 1) * tileSize, (d.h ?? 1) * tileSize);
    }
}

// Draw one frame of a V2 sheet anchored to the tile's bottom-centre point.
function drawFrame(ctx, sheet, frame, cx, tileBottom, tileSize) {
    const s = SPRITE_SHEET;
    const scale = tileSize / s.frameWidth;
    ctx.drawImage(sheet, frame.col * s.frameWidth, frame.row * s.frameHeight, s.frameWidth, s.frameHeight,
        cx - s.anchor.x * scale, tileBottom - s.anchor.y * scale, s.frameWidth * scale, s.frameHeight * scale);
}

export function drawAvatar(ctx, participant, theme, tileSize, { pose = { state: 'idle', facing: 'down' }, now = 0 } = {}) {
    ctx.imageSmoothingEnabled = false;
    const cx = (participant.x + 0.5) * tileSize;
    const cy = (participant.y + 0.5) * tileSize;
    const tileBottom = (participant.y + 1) * tileSize;
    const r = tileSize * 0.32;
    const coat = participant.appearance?.coat;
    const eyes = participant.appearance?.eyes ?? 'amber';
    const coatKey = `coat-${coat}`;
    ctx.save();
    ctx.globalAlpha = participant.connected === false ? 0.45 : 1;
    if (participant.isSelf) {
        // "This is you" ring, drawn under the cat.
        ctx.strokeStyle = theme.self;
        ctx.lineWidth = Math.max(2, tileSize * 0.06);
        ctx.beginPath();
        ctx.ellipse(cx, cy + tileSize * 0.38, tileSize * 0.34, tileSize * 0.1, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    const bodySheet = imageForSrc(sheetSrc(`cat-${coat}-${eyes}`));
    if (bodySheet) {
        // Art Pack V2: directional, animated, layered sheets.
        const frame = frameFor(pose, now);
        for (const layer of SPRITE_SHEET.layers[pose.facing] ?? SPRITE_SHEET.layers.down) {
            if (layer === 'body') { drawFrame(ctx, bodySheet, frame, cx, tileBottom, tileSize); continue; }
            const item = participant.equipped?.[layer];
            if (!item) continue;
            const sheet = imageForSrc(sheetSrc(`acc-${item}`));
            if (sheet) drawFrame(ctx, sheet, frame, cx, tileBottom, tileSize);
            // A V1 static accessory is front-facing art; only use it facing down.
            else if (pose.facing === 'down') {
                const art = imageFor(item);
                if (art) ctx.drawImage(art, cx - tileSize / 2, cy - tileSize / 2, tileSize, tileSize);
            }
        }
    } else {
        // Art Pack V1 (static, front-facing) or the token-coloured placeholder.
        const image = imageFor(`${coatKey}-${eyes}`) ?? imageFor(coatKey);
        if (image) ctx.drawImage(image, cx - tileSize / 2, cy - tileSize / 2, tileSize, tileSize);
        else {
            ctx.fillStyle = theme[coatKey] ?? theme['coat-ginger'];
            ctx.strokeStyle = participant.isSelf ? theme.self : theme.outline;
            ctx.lineWidth = participant.isSelf ? 3 : 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - r * 0.8, cy - r * 0.4);
            ctx.lineTo(cx - r * 0.55, cy - r * 1.25);
            ctx.lineTo(cx - r * 0.1, cy - r * 0.7);
            ctx.lineTo(cx + r * 0.1, cy - r * 0.7);
            ctx.lineTo(cx + r * 0.55, cy - r * 1.25);
            ctx.lineTo(cx + r * 0.8, cy - r * 0.4);
            ctx.arc(cx, cy, r, -0.2, Math.PI + 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        SLOT_ORDER.forEach((slot, index) => {
            const item = participant.equipped?.[slot];
            if (!item) return;
            const art = imageFor(item);
            if (art) ctx.drawImage(art, cx - tileSize / 2, cy - tileSize / 2, tileSize, tileSize);
            else {
                ctx.fillStyle = theme.accessory;
                ctx.fillRect(cx - r * 0.5, cy + r * (0.2 - index * 0.55), r, r * 0.22);
            }
        });
    }
    if (participant.focus) {
        ctx.fillStyle = theme.self;
        ctx.beginPath();
        ctx.arc(cx + r, cy - r, tileSize * 0.1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = theme.label;
    ctx.font = `${Math.max(10, Math.round(tileSize * 0.28))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = theme.labelHalo;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(participant.name ?? '', cx, cy + r + tileSize * 0.32);
    ctx.fillText(participant.name ?? '', cx, cy + r + tileSize * 0.32);
    ctx.restore();
}
