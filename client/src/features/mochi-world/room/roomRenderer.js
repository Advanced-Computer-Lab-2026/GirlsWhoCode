import { imageForSrc } from '../cafe/assets.js';
import { paintedRoom, roomProject, roomFootprint, roomArtRect, roomArtKey, roomCatScale } from './paintedProjection.js';
import { drawAvatar } from '../cafe/renderer.js';
import { drawDecorations, drawFitted, drawShell } from '../cafe/scene.js';
import { bandOf } from '../cafe/sprites.js';

// Personal-room renderer: shared scene shell, furniture art (falls back to
// token-coloured blocks), a placement preview and the student's own cat.
export const footprint = (item, rotation) => (rotation === 90 ? { w: item.footprint.h, h: item.footprint.w } : item.footprint);

export function tileAt(room, x, y, byId) {
    // Prefer object-layer items over rugs when both cover a tile.
    const hits = room.items.filter(p => {
        const item = byId.get(p.itemId);
        if (!item) return false;
        const { w, h } = footprint(item, p.rotation);
        return x >= p.x && x < p.x + w && y >= p.y && y < p.y + h;
    });
    return hits.find(p => byId.get(p.itemId).layer === 'object') ?? hits[0] ?? null;
}

// A free floor tile for the cat: closest to the room's centre, not under furniture.
export function catTile(room, byId) {
    const { layout } = room;
    const free = [];
    layout.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
        if (!layout.legend[ch]?.placeable) return;
        const hit = tileAt(room, x, y, byId);
        if (!hit || byId.get(hit.itemId)?.layer === 'floor') free.push({ x, y });
    }));
    const cx = (layout.width - 1) / 2;
    const cy = (layout.height - 1) / 2 + 0.5;
    free.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    return free[0] ?? null;
}

function drawItem(ctx, item, placement, tileSize, theme, imageFor, { ghost = false } = {}) {
    const { w, h } = footprint(item, placement.rotation);
    const rotated = placement.rotation === 90;
    const art = imageFor(rotated ? `furniture-${item.id}-r90` : `furniture-${item.id}`);
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.6;
    if (art) drawFitted(ctx, art, placement.x, placement.y, w, h, tileSize);
    else {
        const base = rotated ? imageFor(`furniture-${item.id}`) : null;
        if (base) {
            // Rotate the unrotated art when no dedicated rotated image exists.
            ctx.translate((placement.x + w / 2) * tileSize, (placement.y + h / 2) * tileSize);
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(base, (-h * tileSize) / 2, (-w * tileSize) / 2, h * tileSize, w * tileSize);
        } else {
            const px = placement.x * tileSize;
            const py = placement.y * tileSize;
            ctx.fillStyle = item.layer === 'floor' ? theme['furniture-floor'] : theme.furniture;
            ctx.fillRect(px + 3, py + 3, w * tileSize - 6, h * tileSize - 6);
            ctx.fillStyle = theme.labelHalo;
            ctx.font = `${Math.max(10, Math.round(tileSize * 0.3))}px ${theme.font ?? 'sans-serif'}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.name.split(' ').map(word => word[0]).join(''), px + (w * tileSize) / 2, py + (h * tileSize) / 2);
        }
    }
    ctx.restore();
}

function outline(ctx, x, y, w, h, tileSize, colour, dashed = false) {
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, tileSize * 0.07);
    if (dashed) ctx.setLineDash([tileSize * 0.2, tileSize * 0.12]);
    ctx.strokeRect(x * tileSize + 1.5, y * tileSize + 1.5, w * tileSize - 3, h * tileSize - 3);
    ctx.restore();
}

// Small companion effects drawn above the cat: hearts, sleep "z"s, a toy ball.
// `scale` is the avatar scale passed to drawAvatar, so effects stay sized and
// placed relative to the companion (1.45 in the flat room, about 0.5 when painted).
function drawEffect(ctx, effect, cat, tileSize, theme, now, scale = 1.45) {
    // A floor keeps hearts and "z"s readable around the small painted-room companion.
    const k = Math.max(0.6, scale / 1.45);
    const u = tileSize * k;
    const cx = (cat.x + 0.5) * tileSize;
    const top = (cat.y + 1) * tileSize - 1.55 * u;
    ctx.save();
    ctx.font = `600 ${Math.max(9, Math.round(u * 0.34))}px ${theme.font ?? 'sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(1.5, u * 0.06);
    ctx.strokeStyle = theme.labelHalo;
    ctx.fillStyle = theme.self;
    const t = now / 1000;
    if (effect === 'sleep') {
        for (let i = 0; i < 3; i += 1) {
            const phase = (t * 0.6 + i / 3) % 1;
            ctx.globalAlpha = 1 - phase;
            const x = cx + u * (0.2 + phase * 0.35);
            const y = top - phase * u * 0.6;
            ctx.strokeText('z', x, y);
            ctx.fillText('z', x, y);
        }
    } else if (effect === 'hearts') {
        for (let i = 0; i < 2; i += 1) {
            const phase = (t * 0.9 + i / 2) % 1;
            ctx.globalAlpha = 1 - phase;
            drawHeart(ctx, cx + (i ? 0.22 : -0.22) * u, top - phase * u * 0.5, u * 0.14, theme);
        }
    } else if (effect === 'play') {
        // A ball bouncing beside the companion.
        const bx = cx + u * 0.55;
        const by = (cat.y + 1) * tileSize - 0.15 * u - Math.abs(Math.sin(t * 5)) * u * 0.45;
        ctx.fillStyle = theme.accessory;
        ctx.beginPath();
        ctx.arc(bx, by, u * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

function drawHeart(ctx, x, y, r, theme) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
    ctx.fillStyle = theme.accessory;
    ctx.fill();
    ctx.stroke();
}

// Soft contact shadow so the companion sits on the floor.
function drawContactShadow(ctx, cat, tileSize, theme, scale = 1.45) {
    const k = scale / 1.45;
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = theme.outline;
    ctx.beginPath();
    ctx.ellipse((cat.x + 0.5) * tileSize, (cat.y + 1) * tileSize - 0.06 * tileSize * k, tileSize * 0.36 * k, tileSize * 0.1 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// Faint tile grid for Build mode.
function drawGrid(ctx, layout, tileSize, theme) {
    ctx.save();
    ctx.strokeStyle = theme.outline;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    layout.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
        if (layout.legend[ch]?.placeable) ctx.strokeRect(x * tileSize + 0.5, y * tileSize + 0.5, tileSize - 1, tileSize - 1);
    }));
    ctx.restore();
}

// `hoverPlacementId` gets a soft dashed highlight (Live mode affordance). A
// preview with `invalid: true` is tinted with theme.invalid. `grid` shows the
// placement grid (Build mode).
function drawClassicRoom(ctx, { room, theme, tileSize, selectedPlacementId, imageFor, preview = null, cat = null, treat = null, now = 0,
    hoverPlacementId = null, grid = false }) {
    const { layout } = room;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.translate(0, bandOf(layout.id) * tileSize);
    const illustrated = drawShell(ctx, layout, { tileSize, theme });
    if (!illustrated) {
        drawDecorations(ctx, layout.id, 'floor', tileSize);
        drawDecorations(ctx, layout.id, 'under', tileSize);
    }

    if (grid) drawGrid(ctx, layout, tileSize, theme);
    const byId = new Map(room.furniture.map(f => [f.id, f]));
    const placed = room.items.map(p => ({ p, item: byId.get(p.itemId) })).filter(entry => entry.item);
    for (const { p, item } of placed.filter(e => e.item.layer === 'floor')) drawItem(ctx, item, p, tileSize, theme, imageFor);
    // Objects and the cat are drawn back to front by their bottom row.
    const drawables = placed.filter(e => e.item.layer !== 'floor')
        .map(({ p, item }) => ({ bottom: p.y + footprint(item, p.rotation).h - 1, draw: () => drawItem(ctx, item, p, tileSize, theme, imageFor) }));
    if (cat) {
        drawables.push({ bottom: cat.y + 0.5, draw: () => {
            drawContactShadow(ctx, cat, tileSize, theme);
            // Breathing while asleep: a slow, slight change of scale.
            const breathe = cat.breathe ? 1 + Math.sin(now / 700) * 0.025 : 1;
            drawAvatar(ctx, { ...cat, y: cat.y - (cat.lift ?? 0) }, theme, tileSize, { pose: cat.pose, now, ring: false, scale: 1.45 * breathe });
            if (cat.effect) drawEffect(ctx, cat.effect, cat, tileSize, theme, now);
            // A treat being eaten sits in front of the cat, at half a tile.
            if (treat) ctx.drawImage(treat, (cat.x + 0.25) * tileSize, (cat.y + 0.55) * tileSize, tileSize / 2, tileSize / 2);
        } });
    }
    drawables.sort((a, b) => a.bottom - b.bottom).forEach(d => d.draw());

    for (const { p, item } of placed) {
        if (p.placementId !== hoverPlacementId || p.placementId === selectedPlacementId) continue;
        const { w, h } = footprint(item, p.rotation);
        ctx.save();
        ctx.globalAlpha = 0.6;
        outline(ctx, p.x, p.y, w, h, tileSize, theme.self, true);
        ctx.restore();
    }
    for (const { p, item } of placed) {
        if (p.placementId !== selectedPlacementId) continue;
        const { w, h } = footprint(item, p.rotation);
        outline(ctx, p.x, p.y, w, h, tileSize, theme.self);
    }
    if (preview) {
        const item = byId.get(preview.itemId);
        if (item) {
            drawItem(ctx, item, preview, tileSize, theme, imageFor, { ghost: true });
            const { w, h } = footprint(item, preview.rotation);
            const colour = preview.invalid ? (theme.invalid ?? theme.self) : theme.self;
            if (preview.invalid) {
                ctx.save();
                ctx.globalAlpha = 0.28;
                ctx.fillStyle = colour;
                ctx.fillRect(preview.x * tileSize, preview.y * tileSize, w * tileSize, h * tileSize);
                ctx.restore();
            }
            outline(ctx, preview.x, preview.y, w, h, tileSize, colour, true);
        }
    }
    if (!illustrated) drawDecorations(ctx, layout.id, 'over', tileSize);
    ctx.restore();
}


function polygon(ctx,points,tileSize) {
    ctx.beginPath(); points.forEach((p,i)=>i?ctx.lineTo(p.x*tileSize,p.y*tileSize):ctx.moveTo(p.x*tileSize,p.y*tileSize));ctx.closePath();
}
function paintedFurniture(ctx,item,p,tileSize,theme,imageFor,ghost=false) {
    const art=imageFor(roomArtKey(item,p))??imageFor(`furniture-${item.id}`);
    const r=roomArtRect(item,p,art);
    ctx.save(); if(ghost)ctx.globalAlpha=.65;
    if(item.layer!=='floor') {
        ctx.save();ctx.globalAlpha*=.20;ctx.fillStyle=theme.outline;ctx.beginPath();
        ctx.ellipse((r.x+r.w*.5)*tileSize,(r.y+r.h)*tileSize,r.w*.47*tileSize,tileSize*.08,0,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    if(art) ctx.drawImage(art,r.x*tileSize,r.y*tileSize,r.w*tileSize,r.h*tileSize);
    else {ctx.fillStyle=theme.furniture;ctx.fillRect(r.x*tileSize,r.y*tileSize,r.w*tileSize,r.h*tileSize);}
    ctx.restore();return {r,art};
}
function paintedOutline(ctx,item,p,tileSize,colour,invalid=false) {
    const {w,h}=footprint(item,p.rotation);ctx.save();ctx.strokeStyle=colour;ctx.lineWidth=Math.max(2,tileSize*.04);
    polygon(ctx,roomFootprint(p.x,p.y,w,h),tileSize);
    if(invalid){ctx.fillStyle=colour;ctx.globalAlpha=.26;ctx.fill();ctx.globalAlpha=1;}ctx.stroke();ctx.restore();
}
export function drawRoom(ctx,args) {
    const {room,theme,tileSize,imageFor,selectedPlacementId,hoverPlacementId,preview,cat,treat,now=0,grid=false}=args;
    if(!paintedRoom(room.layout))return drawClassicRoom(ctx,args);
    const background=imageForSrc('/mochi-world/illustrated/painted-home.webp');
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    if(background)ctx.drawImage(background,0,0,background.naturalWidth,Math.min(background.naturalHeight,background.naturalWidth*5/8),0,0,ctx.canvas.width,ctx.canvas.height);
    else {ctx.fillStyle=theme.floor;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);}
    if(!grid && now && !(typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        ctx.save();ctx.fillStyle=theme.labelHalo;ctx.globalAlpha=.48;
        // Restrict the gentle flakes to glass panes; never draw over walls or furniture.
        const panes=[[3.15,3.48],[3.60,3.84],[4.08,4.50],[4.60,4.98],[5.10,5.48],[5.60,6.30],[6.48,6.83],[6.95,7.35]];
        for(let i=0;i<40;i++){const [l,r]=panes[i%panes.length];const x=l+(r-l)*((i*.618)%1);const y=1.42+((i*.371+now*.000035)%1)*1.0; if(Math.abs(y-1.68)<.055||Math.abs(y-2.19)<.055)continue;ctx.beginPath();ctx.arc(x*tileSize,y*tileSize,Math.max(.65,tileSize*(.008+(i%3)*.003)),0,Math.PI*2);ctx.fill();}ctx.restore();
    }
    if(grid){ctx.save();ctx.strokeStyle=theme.labelHalo;ctx.globalAlpha=.35;ctx.lineWidth=Math.max(1,tileSize*.012);room.layout.tiles.forEach((row,y)=>[...row].forEach((ch,x)=>{if(room.layout.legend[ch]?.placeable){polygon(ctx,roomFootprint(x,y,1,1),tileSize);ctx.stroke();}}));ctx.restore();}
    const byId=new Map(room.furniture.map(f=>[f.id,f]));
    const placed=room.items.map(p=>({p,item:byId.get(p.itemId)})).filter(e=>e.item);
    if(!placed.some(e=>e.item.layer==='floor')){
        const mat=imageForSrc('/mochi-world/illustrated/painted-furniture-rug-round.png');
        if(mat){ctx.save();ctx.globalAlpha=.88;ctx.drawImage(mat,2.9*tileSize,4.24*tileSize,4.2*tileSize,4.2*tileSize*mat.naturalHeight/mat.naturalWidth);ctx.restore();}
    }
    for(const {p,item} of placed.filter(e=>e.item.layer==='floor'))paintedFurniture(ctx,item,p,tileSize,theme,imageFor);
    const objects=placed.filter(e=>e.item.layer!=='floor').map(({p,item})=>({bottom:p.y+footprint(item,p.rotation).h,draw:()=>paintedFurniture(ctx,item,p,tileSize,theme,imageFor)}));
    if(cat){
        const sleeping=cat.effect==='sleep';
        const bed=sleeping?placed.find(({p,item})=>item.interaction==='sleep'&&cat.x>=p.x&&cat.x<p.x+footprint(item,p.rotation).w&&cat.y>=p.y&&cat.y<p.y+footprint(item,p.rotation).h):null;
        const point=roomProject(cat.x+.5,cat.y+.92);
        objects.push({bottom:bed?bed.p.y+footprint(bed.item,bed.p.rotation).h+.01:cat.y+.93,draw:()=>{
            let x=point.x,y=point.y,bedArt=null;
            if(bed){const art=imageFor(`furniture-${bed.item.id}${bed.p.rotation===90?'-r90':''}`);if(art){const r=roomArtRect(bed.item,bed.p,art);x=r.x+r.w*.50;y=r.y+r.h*.69;bedArt={art,r};}}
            const transformed={...cat,x:x-.5,y:y-1};
            const breathe=cat.breathe?1+Math.sin(now/700)*.025:1;
            const scale=(bed?.item?.id==='bed-cozy' ? .54 : roomCatScale(cat.y))*breathe;
            if(!bed)drawContactShadow(ctx,transformed,tileSize,theme,scale);
            const sleepArt=sleeping?imageForSrc(`/mochi-world/illustrated/cat-sleep-${cat.appearance?.coat??'ginger'}.png`):null;
            if(sleepArt){const w=(bedArt?bedArt.r.w*.62:1.30)*tileSize;const h=w*sleepArt.naturalHeight/sleepArt.naturalWidth;ctx.drawImage(sleepArt,x*tileSize-w/2,y*tileSize-h*.87,w,h);}
            else drawAvatar(ctx,{...transformed,y:transformed.y-(cat.lift??0)*.5},theme,tileSize,{pose:cat.pose,now,ring:false,scale});
            // The lower rim of the bed hides the feet, instead of drawing the pet on its front edge.
            if(bedArt){const {art,r}=bedArt;const from=Math.floor(art.naturalHeight*.70);ctx.drawImage(art,0,from,art.naturalWidth,art.naturalHeight-from,r.x*tileSize,(r.y+r.h*.70)*tileSize,r.w*tileSize,r.h*.30*tileSize);}
            if(cat.effect)drawEffect(ctx,cat.effect,transformed,tileSize,theme,now,scale);
            if(treat)ctx.drawImage(treat,(x+.10)*tileSize,(y-.18)*tileSize,tileSize*.30,tileSize*.30);
        }});
    }
    objects.sort((a,b)=>a.bottom-b.bottom).forEach(o=>o.draw());
    for(const {p,item} of placed)if(p.placementId===selectedPlacementId||p.placementId===hoverPlacementId)paintedOutline(ctx,item,p,tileSize,theme.self);
    if(preview){const item=byId.get(preview.itemId);if(item){paintedFurniture(ctx,item,preview,tileSize,theme,imageFor,true);paintedOutline(ctx,item,preview,tileSize,preview.invalid?(theme.invalid??theme.self):theme.self,preview.invalid);}}
}
