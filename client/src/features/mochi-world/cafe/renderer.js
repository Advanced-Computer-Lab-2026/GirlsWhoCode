import { paintedCafe, cafeProject, cafeTableRect } from './paintedCafe.js';
import { imageFor, imageForSrc, SLOT_ORDER } from './assets.js';
import { drawDecorations, drawFitted, drawShell } from './scene.js';
import { avatarState, bandOf, frameFor, LOGICAL_TILE, SCENES, seatFacing, sheetSrc, SPRITE_SHEET, tableBounds } from './sprites.js';

// Pure canvas rendering. Knows nothing about networking: it draws whatever
// map and participant state it is given, at whatever tile size fits.
// Optional `motion` ({ now, lastMovedAt: Map<participantId, ms> }) drives
// animation; without it avatars render as idle. `highlight` ({ tableId })
// outlines a table selected or hovered in the world.
function drawClassicCafe(ctx, { map, participants, self, theme, tileSize, tableSeats, motion = null, highlight = null, occupiedId = null }) {
    const { width, height } = ctx.canvas;
    const now = motion?.now ?? 0;
    const band = bandOf(map.id);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(0, band * tileSize);
    const illustrated = drawShell(ctx, map, { tileSize, theme });
    if (!illustrated) drawDecorations(ctx, map.id, 'floor', tileSize);
    drawCounters(ctx, map, tileSize, theme, illustrated);

    const chairs = SCENES[map.id]?.chairs ?? {};
    const overChairs = [];
    for (const table of map.tables) {
        for (const seat of table.seats) {
            const facing = seatFacing(map, seat) ?? 'down';
            const chair = { key: `chair-${chairs[table.id] ?? 'teal'}-${facing}`, seat };
            // A chair seen from behind is drawn over the cat sitting on it.
            // All seats have a visible cushion; the foreground backrest is drawn last.
            drawChair(ctx, chair, tileSize, theme);
            if (facing === 'up') overChairs.push(chair);
        }
    }
    for (const seat of tableSeats) {
        if (!map.tables.some(t => t.seats.includes(seat))) drawChair(ctx, { key: 'seat', seat }, tileSize, theme);
    }
    drawTables(ctx, map, tileSize, theme);
    if (!illustrated) drawDecorations(ctx, map.id, 'under', tileSize);
    // The table you sit at keeps a solid outline; a table you are inspecting
    // (or hovering) gets a dashed one in a different colour.
    const occupied = occupiedId ? map.tables.find(t => t.id === occupiedId) : null;
    if (occupied) outlineTable(ctx, occupied, tileSize, theme.occupied ?? theme.self, false);
    if (highlight?.tableId && highlight.tableId !== occupiedId) {
        const table = map.tables.find(t => t.id === highlight.tableId);
        if (table) outlineTable(ctx, table, tileSize, theme.inspect ?? theme.self, true);
    }

    const everyone = [...participants, ...(self ? [{ ...self, isSelf: true }] : [])]
        .sort((a, b) => a.y - b.y); // nearer avatars overlap farther ones
    for (const p of everyone) {
        const seat = p.tableId ? tableSeats.find(s => s.x === p.x && s.y === p.y) : null;
        const pose = {
            state: avatarState(p, { now, lastMovedAt: motion?.lastMovedAt?.get(p.participantId) ?? 0, seated: Boolean(seat) }),
            facing: (seat && seatFacing(map, seat)) || p.facing || 'down',
        };
        drawAvatar(ctx, p, theme, tileSize, { pose, now, scale: seat ? 0.76 : 0.87 });
    }
    for (const { key, seat } of overChairs) {
        const art = imageFor(key);
        if (!art) continue;
        const from = Math.floor(art.naturalHeight * 0.67);
        ctx.drawImage(art, 0, from, art.naturalWidth, art.naturalHeight - from,
            seat.x * tileSize, (seat.y + 0.67) * tileSize, tileSize, tileSize * 0.33);
    }
    if (!illustrated) drawDecorations(ctx, map.id, 'over', tileSize);
    for (const p of everyone) drawLabel(ctx, p, theme, tileSize);
    ctx.restore();
}

function drawChair(ctx, { key, seat }, tileSize, theme) {
    const art = imageFor(key);
    if (art) { ctx.drawImage(art, seat.x * tileSize, seat.y * tileSize, tileSize, tileSize); return; }
    ctx.fillStyle = theme.seat;
    ctx.beginPath();
    ctx.arc((seat.x + 0.5) * tileSize, (seat.y + 0.5) * tileSize, tileSize * 0.18, 0, Math.PI * 2);
    ctx.fill();
}

function drawTables(ctx, map, tileSize, theme) {
    for (const table of map.tables) {
        const xs = table.tiles.map(t => t.x);
        const ys = table.tiles.map(t => t.y);
        const w = Math.max(...xs) - Math.min(...xs) + 1;
        const h = Math.max(...ys) - Math.min(...ys) + 1;
        const wide = imageFor('table-2x1');
        if (wide && w === 2 && h === 1) { drawFitted(ctx, wide, Math.min(...xs), Math.min(...ys), 2, 1, tileSize); continue; }
        for (const t of table.tiles) {
            const art = imageFor('table');
            if (art) ctx.drawImage(art, t.x * tileSize, t.y * tileSize, tileSize, tileSize);
            else { ctx.fillStyle = theme.table; ctx.fillRect(t.x * tileSize, t.y * tileSize, tileSize, tileSize); }
        }
    }
}

// Counter pieces chosen by neighbours: left end, middle, right end.
function drawCounters(ctx, map, tileSize, theme, illustrated = false) {
    const isCounter = (x, y) => map.legend[map.tiles[y]?.[x]]?.asset === 'counter';
    const wide = illustrated ? imageFor('counter-wide') : null;
    map.tiles.forEach((row, y) => [...row].forEach((_, x) => {
        if (!isCounter(x, y)) return;
        // Draw the original contiguous counter run as one illustrated object.
        if (wide) {
            if (isCounter(x - 1, y)) return;
            let length = 1;
            while (isCounter(x + length, y)) length += 1;
            drawFitted(ctx, wide, x, y, length, 1, tileSize);
            return;
        }
        if (illustrated) { ctx.fillStyle = theme.counter; ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize); return; }
        const key = !isCounter(x - 1, y) ? 'counter-l' : !isCounter(x + 1, y) ? 'counter-r' : 'counter';
        const art = imageFor(key) ?? imageFor('counter');
        if (art) ctx.drawImage(art, x * tileSize, y * tileSize, tileSize, tileSize);
        else { ctx.fillStyle = theme.counter; ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize); }
    }));
}

function outlineTable(ctx, table, tileSize, colour, dashed) {
    const b = tableBounds(table);
    const inset = Math.max(1, tileSize * 0.06);
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, tileSize * (dashed ? 0.07 : 0.09));
    if (dashed) ctx.setLineDash([tileSize * 0.22, tileSize * 0.12]);
    ctx.beginPath();
    ctx.roundRect(b.x * tileSize + inset, b.y * tileSize + inset, b.w * tileSize - inset * 2, b.h * tileSize - inset * 2, tileSize * 0.2);
    ctx.stroke();
    ctx.restore();
}

// Draw one frame of a sheet anchored to the tile's bottom-centre point.
function drawFrame(ctx, sheet, frame, cx, tileBottom, tileSize) {
    const s = SPRITE_SHEET;
    const scale = (tileSize / LOGICAL_TILE) * s.pixelScale;
    ctx.drawImage(sheet, frame.col * s.frameWidth, frame.row * s.frameHeight, s.frameWidth, s.frameHeight,
        cx - s.anchor.x * scale, tileBottom - s.anchor.y * scale, s.frameWidth * scale, s.frameHeight * scale);
}

// Loaded sheets for a cat and its accessories, back to front for a facing;
// null until the body sheet is ready.
export function catLayers({ appearance, equipped }, facing) {
    const body = imageForSrc(sheetSrc(`cat-${appearance?.coat}-${appearance?.eyes ?? 'amber'}`));
    if (!body) return null;
    const sheets = [];
    for (const layer of SPRITE_SHEET.layers[facing] ?? SPRITE_SHEET.layers.down) {
        if (layer === 'body') { sheets.push(body); continue; }
        const item = equipped?.[layer];
        const sheet = item ? imageForSrc(sheetSrc(`acc-${item}`)) : null;
        if (sheet) sheets.push(sheet);
    }
    return sheets;
}

// Draws the cat (and its accessories) for a participant at (x, y) in tiles.
// `scale` enlarges the sprite around its bottom-centre anchor (the tile it
// stands on is unchanged, so hit-testing and alignment stay tile-based).
export function drawAvatar(ctx, participant, theme, tileSize, { pose = { state: 'idle', facing: 'down' }, now = 0, ring = true, scale = 1 } = {}) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const cx = (participant.x + 0.5) * tileSize;
    const cy = (participant.y + 0.5) * tileSize;
    const tileBottom = (participant.y + 1) * tileSize;
    const r = tileSize * 0.32;
    const coat = participant.appearance?.coat;
    ctx.save();
    ctx.globalAlpha = participant.connected === false ? 0.45 : 1;
    if (participant.isSelf && ring) {
        // "This is you" ring, drawn under the cat.
        ctx.strokeStyle = theme.self;
        ctx.lineWidth = Math.max(2, tileSize * 0.06);
        ctx.beginPath();
        ctx.ellipse(cx, tileBottom - tileSize * 0.08, tileSize * 0.4, tileSize * 0.12, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    const layers = catLayers(participant, pose.facing);
    if (layers) {
        const frame = frameFor(pose, now);
        for (const sheet of layers) drawFrame(ctx, sheet, frame, cx, tileBottom, tileSize * scale);
    } else {
        // Token-coloured placeholder while sheets load (or if one is missing).
        ctx.fillStyle = theme[`coat-${coat}`] ?? theme['coat-ginger'];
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
        SLOT_ORDER.forEach((slot, index) => {
            if (!participant.equipped?.[slot]) return;
            ctx.fillStyle = theme.accessory;
            ctx.fillRect(cx - r * 0.5, cy + r * (0.2 - index * 0.55), r, r * 0.22);
        });
    }
    if (participant.focus) {
        // Focusing marker: a small dot by the ear.
        ctx.fillStyle = theme.self;
        ctx.strokeStyle = theme.labelHalo;
        ctx.lineWidth = Math.max(1, tileSize * 0.03);
        ctx.beginPath();
        ctx.arc(cx + r, tileBottom - tileSize * 1.35, tileSize * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

// Names are drawn last so furniture never hides them.
function drawLabel(ctx, participant, theme, tileSize) {
    if (!participant.name) return;
    const size = Math.max(10, Math.round(tileSize * 0.25));
    ctx.save();
    ctx.globalAlpha = participant.connected === false ? 0.6 : 1;
    ctx.font = `${participant.isSelf ? 700 : 500} ${size}px ${theme.font ?? 'sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.strokeStyle = theme.labelHalo;
    ctx.fillStyle = theme.label;
    ctx.lineWidth = Math.max(3, size * 0.3);
    ctx.lineJoin = 'round';
    const x = (participant.x + 0.5) * tileSize;
    const y = (participant.y + 1) * tileSize - size * 0.15;
    const maxWidth = tileSize * 0.92;
    ctx.strokeText(participant.name, x, y, maxWidth);
    ctx.fillText(participant.name, x, y, maxWidth);
    ctx.restore();
}


export function drawCafe(ctx,args){
    const {map,participants,self,theme,tileSize,tableSeats,motion,highlight,occupiedId}=args;
    if(!paintedCafe(map))return drawClassicCafe(ctx,args);
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const art=imageForSrc('/mochi-world/illustrated/painted-cafe.webp');
    ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    if(art)ctx.drawImage(art,0,0,w,h);else{ctx.fillStyle=theme.floor;ctx.fillRect(0,0,w,h);}
    for(const t of map.tables){
        if(t.id!==occupiedId&&t.id!==highlight?.tableId)continue;
        const r=cafeTableRect(t);ctx.save();ctx.strokeStyle=t.id===occupiedId?theme.occupied:theme.inspect;ctx.lineWidth=Math.max(2,tileSize*.06);
        if(t.id!==occupiedId)ctx.setLineDash([tileSize*.2,tileSize*.12]);ctx.beginPath();ctx.roundRect(r.x*w,r.y*h,r.w*w,r.h*h,tileSize*.2);ctx.stroke();ctx.restore();
    }
    const now=motion?.now??0;
    const people=[...participants,...(self?[{...self,isSelf:true}]:[])].sort((a,b)=>a.y-b.y);
    const projected=[];
    for(const p of people){
        const seat=p.tableId?tableSeats.find(s=>s.x===p.x&&s.y===p.y):null;
        const pos=cafeProject(p.x,p.y);const q={...p,x:pos.x*w/tileSize-.5,y:pos.y*h/tileSize-1};projected.push(q);
        const pose={state:avatarState(p,{now,lastMovedAt:motion?.lastMovedAt?.get(p.participantId)??0,seated:Boolean(seat)}),facing:(seat&&seatFacing(map,seat))||p.facing||'down'};
        const scale=seat ? (seat.y<=3 ? .49 : .59) : .62;
        drawAvatar(ctx,q,theme,tileSize,{pose,now,scale});
    }
    for(const p of projected)drawLabel(ctx,p,theme,tileSize);
}
