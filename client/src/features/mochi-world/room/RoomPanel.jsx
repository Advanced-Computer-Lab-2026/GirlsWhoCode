import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import { imageFor, onAssetLoaded, readTheme } from '../cafe/assets.js';
import { drawRoom, footprint, tileAt } from './roomRenderer.js';

// Personal room: place, move, rotate and remove owned furniture. The server
// validates every change; this UI only proposes them. Provisional graphics.
export default function RoomPanel({ refreshKey }) {
    const [room, setRoom] = useState(null);
    const [selected, setSelected] = useState(null); // { kind: 'new', itemId } | { kind: 'placed', placementId }
    const [rotation, setRotation] = useState(0);
    const [busy, setBusy] = useState(false);
    const [tileSize, setTileSize] = useState(40);
    const [assetTick, setAssetTick] = useState(0);
    const canvasRef = useRef(null);
    const wrapRef = useRef(null);

    useEffect(() => onAssetLoaded(() => setAssetTick(t => t + 1)), []);
    useEffect(() => {
        let live = true;
        mochiWorldApi.room().then(value => { if (live) setRoom(value); },
            error => toast.error(errorMessage(error, 'Could not load your room.')));
        return () => { live = false; };
    }, [refreshKey]);

    useEffect(() => {
        if (!room || !wrapRef.current) return undefined;
        const observer = new ResizeObserver(([entry]) =>
            setTileSize(Math.max(24, Math.min(48, Math.floor(entry.contentRect.width / room.layout.width)))));
        observer.observe(wrapRef.current);
        return () => observer.disconnect();
    }, [room]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !room) return;
        canvas.width = room.layout.width * tileSize;
        canvas.height = room.layout.height * tileSize;
        drawRoom(canvas.getContext('2d'), { room, theme: readTheme(), tileSize, selectedPlacementId: selected?.placementId, imageFor });
    }, [room, tileSize, selected, assetTick]);

    const byId = new Map(room?.furniture.map(f => [f.id, f]) ?? []);

    const apply = useCallback(async (task, success) => {
        setBusy(true);
        try {
            setRoom(await task());
            if (success) toast.success(success);
            return true;
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.room;
            if (latest) setRoom(latest);
            toast.error(errorMessage(error, 'That change could not be saved.'));
            return false;
        } finally {
            setBusy(false);
        }
    }, []);

    const placeAt = async (x, y) => {
        if (!room || !selected || busy) return;
        if (selected.kind === 'new') {
            const ok = await apply(() => mochiWorldApi.placeFurniture({ itemId: selected.itemId, x, y, rotation, expectedVersion: room.version }),
                `${byId.get(selected.itemId)?.name ?? 'Item'} placed.`);
            if (ok) setSelected(null);
        } else {
            await apply(() => mochiWorldApi.moveFurniture(selected.placementId, { x, y, rotation, expectedVersion: room.version }));
        }
    };

    const onCanvasClick = event => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * room.layout.width);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * room.layout.height);
        if (selected) { placeAt(x, y); return; }
        const hit = tileAt(room, x, y, byId);
        if (hit) { setSelected({ kind: 'placed', placementId: hit.placementId }); setRotation(hit.rotation); }
    };

    const selectedPlacement = selected?.kind === 'placed' ? room?.items.find(p => p.placementId === selected.placementId) : null;
    const nudge = (dx, dy) => selectedPlacement && placeAt(selectedPlacement.x + dx, selectedPlacement.y + dy);
    const rotate = () => {
        const next = rotation === 0 ? 90 : 0;
        setRotation(next);
        if (selectedPlacement) {
            apply(() => mochiWorldApi.moveFurniture(selectedPlacement.placementId,
                { x: selectedPlacement.x, y: selectedPlacement.y, rotation: next, expectedVersion: room.version }));
        }
    };
    const remove = async () => {
        if (!selectedPlacement) return;
        const ok = await apply(() => mochiWorldApi.removeFurniture(selectedPlacement.placementId, room.version), 'Item put away.');
        if (ok) setSelected(null);
    };

    if (!room) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading your room…</CardContent></Card>;

    const owned = room.furniture.filter(f => f.owned);
    const locked = room.furniture.filter(f => !f.owned);
    const selectedName = selected?.kind === 'new' ? byId.get(selected.itemId)?.name
        : selectedPlacement ? byId.get(selectedPlacement.itemId)?.name : null;

    return (
        <Card>
            <CardHeader>
                <CardTitle>My room</CardTitle>
                <CardDescription>
                    Decorate your room with furniture you unlock from focus-session points ({room.points} points).
                    Your layout is saved to your account and appears on every device.
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-[1fr_18rem]">
                <div className="space-y-3">
                    <div ref={wrapRef} className="w-full overflow-auto rounded-lg border">
                        <canvas ref={canvasRef} onClick={onCanvasClick} className="block [image-rendering:pixelated]"
                            aria-label="Your room layout. Select an item, then click a floor tile to place it." />
                    </div>
                    <p className="text-sm text-muted-foreground" role="status">
                        {selected?.kind === 'new' ? `Click a floor tile to place ${selectedName}${rotation ? ' (rotated)' : ''}.`
                            : selectedPlacement ? `${selectedName} selected. Click a tile to move it, or use the controls.`
                                : 'Choose furniture to place, or click an item in the room to select it.'}
                    </p>
                    {selected && (
                        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Selected item controls">
                            <Button size="sm" variant="outline" disabled={busy} onClick={rotate}>Rotate</Button>
                            {selectedPlacement && <>
                                <Button size="sm" variant="outline" aria-label="Move left" disabled={busy} onClick={() => nudge(-1, 0)}>←</Button>
                                <Button size="sm" variant="outline" aria-label="Move up" disabled={busy} onClick={() => nudge(0, -1)}>↑</Button>
                                <Button size="sm" variant="outline" aria-label="Move down" disabled={busy} onClick={() => nudge(0, 1)}>↓</Button>
                                <Button size="sm" variant="outline" aria-label="Move right" disabled={busy} onClick={() => nudge(1, 0)}>→</Button>
                                <Button size="sm" variant="outline" disabled={busy} onClick={remove}>Put away</Button>
                            </>}
                            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Done</Button>
                        </div>
                    )}
                </div>
                <div className="space-y-3">
                    <p className="text-sm font-medium">Your furniture</p>
                    <ul className="divide-y rounded-lg border">
                        {owned.map(item => {
                            const placement = room.items.find(p => p.itemId === item.id);
                            const size = footprint(item, 0);
                            return (
                                <li key={item.id} className="flex items-center justify-between gap-2 p-2 text-sm">
                                    <span>{item.name} <span className="text-muted-foreground">· {size.w}×{size.h}</span></span>
                                    {placement
                                        ? <Button size="sm" variant="ghost" onClick={() => { setSelected({ kind: 'placed', placementId: placement.placementId }); setRotation(placement.rotation); }}>Select</Button>
                                        : <Button size="sm" variant={selected?.itemId === item.id ? 'default' : 'outline'} disabled={busy}
                                            onClick={() => { setSelected({ kind: 'new', itemId: item.id }); setRotation(0); }}>Place</Button>}
                                </li>
                            );
                        })}
                    </ul>
                    {locked.length > 0 && <>
                        <p className="text-sm font-medium">Unlock with focus points</p>
                        <ul className="divide-y rounded-lg border text-sm text-muted-foreground">
                            {locked.map(item => <li key={item.id} className="p-2">{item.name} · {item.pointsRequired} points</li>)}
                        </ul>
                    </>}
                </div>
            </CardContent>
        </Card>
    );
}
