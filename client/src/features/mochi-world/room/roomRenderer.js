// Provisional personal-room renderer. Uses room art when supplied
// (asset keys room-floor / room-wall / room-door and furniture-<id>), and
// token-coloured blocks with initials until then.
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

export function drawRoom(ctx, { room, theme, tileSize, selectedPlacementId, imageFor }) {
    const { layout } = room;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    layout.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
        const asset = layout.legend[ch]?.asset ?? 'room-floor';
        const image = imageFor(asset);
        if (image) ctx.drawImage(image, x * tileSize, y * tileSize, tileSize, tileSize);
        else {
            ctx.fillStyle = theme[asset] ?? theme['room-floor'];
            ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
            ctx.strokeStyle = theme.outline;
            ctx.globalAlpha = 0.12;
            ctx.strokeRect(x * tileSize + 0.5, y * tileSize + 0.5, tileSize - 1, tileSize - 1);
            ctx.globalAlpha = 1;
        }
    }));
    const byId = new Map(room.furniture.map(f => [f.id, f]));
    const ordered = [...room.items].sort((a, b) => (byId.get(a.itemId)?.layer === 'floor' ? -1 : 0) - (byId.get(b.itemId)?.layer === 'floor' ? -1 : 0)
        || a.y - b.y);
    for (const p of ordered) {
        const item = byId.get(p.itemId);
        if (!item) continue;
        const { w, h } = footprint(item, p.rotation);
        const px = p.x * tileSize;
        const py = p.y * tileSize;
        const art = imageFor(p.rotation === 90 ? `furniture-${item.id}-r90` : `furniture-${item.id}`)
            ?? (p.rotation === 0 ? null : imageFor(`furniture-${item.id}`));
        if (art) {
            if (p.rotation === 90 && !imageFor(`furniture-${item.id}-r90`)) {
                // Rotate the unrotated art when no dedicated rotated image exists.
                ctx.save();
                ctx.translate(px + (w * tileSize) / 2, py + (h * tileSize) / 2);
                ctx.rotate(Math.PI / 2);
                ctx.drawImage(art, (-h * tileSize) / 2, (-w * tileSize) / 2, h * tileSize, w * tileSize);
                ctx.restore();
            } else ctx.drawImage(art, px, py, w * tileSize, h * tileSize);
        } else {
            ctx.fillStyle = item.layer === 'floor' ? theme['furniture-floor'] : theme.furniture;
            ctx.fillRect(px + 3, py + 3, w * tileSize - 6, h * tileSize - 6);
            ctx.fillStyle = theme.labelHalo;
            ctx.font = `${Math.max(10, Math.round(tileSize * 0.3))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.name.split(' ').map(word => word[0]).join(''), px + (w * tileSize) / 2, py + (h * tileSize) / 2);
        }
        if (p.placementId === selectedPlacementId) {
            ctx.strokeStyle = theme.self;
            ctx.lineWidth = 3;
            ctx.strokeRect(px + 1.5, py + 1.5, w * tileSize - 3, h * tileSize - 3);
        }
    }
}
