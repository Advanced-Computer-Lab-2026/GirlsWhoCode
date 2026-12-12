import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Armchair, BedDouble, BookOpen, Check, Compass, ChevronDown, Gift, Hammer, Heart, Lock, Package, PawPrint,
    Redo2, RotateCw, Save, Shirt, Target, Undo2, UtensilsCrossed, Shield, Timer, ToyBrick, X,
} from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { Input } from '../../../components/ui/input.jsx';
import { errorMessage, formatMinutes, mochiWorldApi } from '../../../api/mochiWorld.js';
import { assetSrc, imageFor, onAssetLoaded, readTheme } from '../cafe/assets.js';
import { paintedRoom, roomViewRows, roomUnproject, roomArtHit, roomCatHit, roomArtKey, roomArtRect } from '../room/paintedProjection.js';
import { bandOf } from '../cafe/sprites.js';
import { useTileFit } from '../cafe/useTileFit.js';
import { catTile, drawRoom, footprint, tileAt } from '../room/roomRenderer.js';
import { canPlace, createDraft, draftOps, draftRoom, isDirty, savePayload, snapToGrid, validateDraft, styledRoomDraft } from '../room/buildMode.js';
import { approachTiles, createCompanionState, goTo, INTERACTIONS, poseOf, react, step, walkable } from '../room/companionEngine.js';
import CatPreview from './CatPreview.jsx';
import RewardCollection from '../RewardCollection.jsx';
import MochiSkeleton from '../MochiSkeleton.jsx';
import { fetchMochi, mochiLoaders, peekMochi, rememberMochi, useMochiIdentity } from '../mochiData.js';

const loadOptions = () => mochiWorldApi.companionOptions();
const loadBlocks = () => mochiWorldApi.blocks();

const label = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());
const TABS = [['feed', 'Feed', UtensilsCrossed], ['wardrobe', 'Wardrobe', Shirt], ['decorate', 'Build', Armchair], ['collection', 'Collection', Gift]];
const SLOT_FACING = { head: 'down', neck: 'down', back: 'right' };
const TREAT_MS = 2400;
const INTERACTION_ICON = { feed: UtensilsCrossed, sleep: BedDouble, wardrobe: Shirt, library: BookOpen, focus: Timer, play: ToyBrick };
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

// A tile in the wardrobe, decorate and feed grids. States are distinct:
// locked (dashed, greyed, requirement shown), unavailable (owned but none left),
// owned (default), equipped (outlined, check badge) and selected (filled ring).
function ItemTile({ state, placed = false, requirement, note, onClick, children, title, disabled = false, ariaLabel, pressed }) {
    const locked = state === 'locked';
    return (
        <button type="button" onClick={onClick} disabled={disabled || locked || state === 'unavailable'} aria-pressed={pressed}
            aria-label={ariaLabel ?? title} className="mochi-tile" data-state={state} data-placed={placed || undefined}>
            {(state === 'equipped' || state === 'selected') && <span className="mochi-tile__badge" aria-hidden="true"><Check /></span>}
            <span className="mochi-tile__art">{children}</span>
            <span className="mochi-tile__name">{title}</span>
            {locked ? <span className="mochi-tile__meta"><Lock aria-hidden="true" />{requirement}</span>
                : note ? <span className="mochi-tile__meta">{note}</span> : null}
        </button>
    );
}

function Pixel({ src, size = 56, alt = '' }) {
    return <img src={src} alt={alt} draggable={false} width={size} height={size} />;
}

// Furniture art, or an icon while artwork for a new object is not yet supplied.
function FurnitureArt({ item, size = 56 }) {
    const src = assetSrc(`furniture-${item.id}`);
    if (src) return <Pixel src={src} size={size} />;
    const Icon = INTERACTION_ICON[item.interaction] ?? Package;
    return <Icon aria-hidden="true" style={{ width: size * 0.6, height: size * 0.6 }} />;
}

const themeWithInvalid = () => {
    const theme = readTheme();
    theme.invalid = getComputedStyle(document.documentElement).getPropertyValue('--destructive').trim() || theme.self;
    return theme;
};

export default function HomeScreen({ onRewardsClaimed, goals = [], onNavigate, onBuildDirtyChange }) {
    // The room opens with what was shown last time (kept for this account in
    // mochiData.js) and is then confirmed with the server; every confirmed
    // change is written back, so a later visit never shows an older room.
    const identity = useMochiIdentity();
    const [companion, setCompanion] = useState(() => peekMochi(identity, 'companion') ?? null);
    const [options, setOptions] = useState(() => peekMochi(identity, 'options') ?? null);
    const [blocks, setBlocks] = useState(() => peekMochi(identity, 'blocks') ?? []);
    const [room, setRoom] = useState(() => peekMochi(identity, 'room') ?? null);
    const [name, setName] = useState(() => peekMochi(identity, 'companion')?.name ?? '');
    // Only a room that replaces its placeholder fades in; a kept room appears at once.
    const [arrives] = useState(() => !peekMochi(identity, 'companion') || !peekMochi(identity, 'options') || !peekMochi(identity, 'room'));
    useEffect(() => { if (companion && companion !== peekMochi(identity, 'companion')) rememberMochi(identity, 'companion', companion); }, [identity, companion]);
    useEffect(() => { if (room && room !== peekMochi(identity, 'room')) rememberMochi(identity, 'room', room); }, [identity, room]);
    const [tab, setTab] = useState(null);
    const [controlsOpen, setControlsOpen] = useState(false);
    const [discover, setDiscover] = useState(false);
    const [treatId, setTreatId] = useState(null); // food chosen in the Feed panel
    const [tick, setTick] = useState(0);
    const [busy, setBusy] = useState(false);
    const [treat, setTreat] = useState(null); // { itemId } while the cat eats
    const [assetTick, setAssetTick] = useState(0);
    // Live / Build mode
    const [mode, setMode] = useState('live');
    const [draft, setDraft] = useState(null);
    const [selected, setSelected] = useState(null); // build: { kind: 'new', itemId } | { kind: 'placed', key }
    const [rotation, setRotation] = useState(0);
    const [cursor, setCursor] = useState(null); // build: preview position for a new item { x, y }
    const [drag, setDrag] = useState(null); // build: { key, dx, dy, x, y, moved }
    const [hover, setHover] = useState(null); // live: { kind: 'item', placementId } | { kind: 'cat' } | { kind: 'floor', x, y }
    const [announce, setAnnounce] = useState('');
    const [activity, setActivity] = useState('idle');
    const canvasRef = useRef(null);
    const wrapRef = useRef(null);
    const engine = useRef(null); // companion engine state (mutated every frame)
    const actions = useRef({}); // latest handlers for actions that run on arrival
    useEffect(() => onAssetLoaded(() => setAssetTick(t => t + 1)), []);

    useEffect(() => {
        let live = true;
        // Claiming first means rewards from finished sessions appear automatically.
        // A claim that grants anything marks the companion and room out of date,
        // so they are fetched again; otherwise recent copies are reused.
        mochiWorldApi.claimRewards().then(claim => {
            if (claim.granted > 0 || claim.newlyUnlocked.length || claim.foodGained?.length) onRewardsClaimed?.();
            if (claim.newlyUnlocked.length) toast.success(`Unlocked: ${claim.newlyUnlocked.map(i => i.name).join(', ')}`);
            if (claim.foodGained?.length) toast.success(`Food earned: ${claim.foodGained.map(f => `${f.quantity} × ${f.name}`).join(', ')}`);
        }).catch(() => {}).finally(() => Promise.all([
            fetchMochi(identity, 'companion', mochiLoaders.companion(mochiWorldApi)),
            fetchMochi(identity, 'options', loadOptions),
            fetchMochi(identity, 'blocks', loadBlocks),
            fetchMochi(identity, 'room', mochiLoaders.room(mochiWorldApi)),
        ]).then(([c, o, b, r]) => {
            if (!live) return;
            setCompanion(c);
            setOptions(o);
            setBlocks(b);
            setRoom(r);
            setName(c.name);
        }, error => { if (live) toast.error(errorMessage(error, 'Could not load your home.')); }));
        return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onRewardsClaimed is a stable callback
    }, [identity, tick]);

    const byId = useMemo(() => new Map(room?.furniture.map(f => [f.id, f]) ?? []), [room]);
    const building = mode === 'build' && draft;
    const shown = useMemo(() => (room && building ? draftRoom(room, draft) : room), [room, building, draft]);
    const grid = useMemo(() => (room ? walkable(room, byId) : null), [room, byId]);
    const band = room ? bandOf(room.layout.id) : 0;
    const cols = room?.layout.width ?? 0;
    const rows = room ? roomViewRows(room.layout, band) : 0;
    const { cssTile, renderTile } = useTileFit(wrapRef, cols, rows, { min: 12, max: 150, heightFraction: 0.76, bottomReserve: building ? 110 : 78 });

    // Keep the companion on a free tile whenever the saved room changes.
    useEffect(() => {
        if (!room || !grid) return;
        const s = engine.current;
        if (s && (grid[s.y]?.[s.x] || s.sleeping)) return;
        const spot = catTile(room, byId);
        if (spot) engine.current = createCompanionState(spot);
    }, [room, grid, byId]);

    // ---- build mode derived state ----
    const draftItem = key => draft?.items.find(p => p.key === key) ?? null;
    const selectedDraft = selected?.kind === 'placed' ? draftItem(selected.key) : null;
    const preview = useMemo(() => {
        if (!building || !room) return null;
        if (drag) {
            const p = draftItem(drag.key);
            if (!p) return null;
            const candidate = { ...p, x: drag.x, y: drag.y };
            return { ...candidate, invalid: Boolean(canPlace(room.layout, draft.items, byId, candidate)), key: p.key };
        }
        if (selected?.kind === 'new' && cursor) {
            const candidate = { key: '__new', itemId: selected.itemId, x: cursor.x, y: cursor.y, rotation };
            return { ...candidate, invalid: Boolean(canPlace(room.layout, draft.items, byId, candidate)) };
        }
        return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftItem reads draft
    }, [building, room, drag, selected, cursor, rotation, draft, byId]);
    const draftProblem = building ? validateDraft(room.layout, draft.items, byId) : null;
    const dirty = building ? isDirty(draft) : false;
    useEffect(() => { onBuildDirtyChange?.(dirty); return () => onBuildDirtyChange?.(false); }, [dirty, onBuildDirtyChange]);

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !shown) return;
        const width = cols * renderTile;
        const height = Math.round(rows * renderTile);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const now = performance.now();
        let cat = null;
        if (!building && engine.current && companion) {
            const queued = engine.current.reaction ? react({ ...engine.current, reaction: null }, engine.current.reaction, now) : engine.current;
            const s = step(queued, now);
            engine.current = s;
            if (s.arrived) actions.current.arrive?.(s.arrived);
            if (s.activity !== actions.current.lastActivity) { actions.current.lastActivity = s.activity; setActivity(s.activity); }
            const { pose, lift, effect, breathe } = poseOf(s, now);
            cat = { x: s.drawX ?? s.x, y: s.drawY ?? s.y, appearance: companion.appearance, equipped: companion.equipped, name: companion.name,
                pose, lift, effect, breathe };
        }
        // While dragging, the dragged item is drawn only as the preview.
        const roomToDraw = drag ? { ...shown, items: shown.items.filter(p => p.placementId !== drag.key) } : shown;
        drawRoom(canvas.getContext('2d'), { room: roomToDraw, theme: themeWithInvalid(), tileSize: renderTile,
            selectedPlacementId: building ? selected?.key : null, imageFor, preview, cat, grid: Boolean(building),
            hoverPlacementId: null,
            treat: treat && cat ? imageFor(`food-${treat.itemId}`) : null, now });
    }, [shown, cols, rows, renderTile, building, companion, drag, selected, preview, treat]);
    useEffect(() => { paint(); }, [paint, assetTick]);
    useEffect(() => {
        let frame = 0;
        let last = 0;
        const loop = time => {
            if (time - last > 33) { last = time; paint(); }
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [paint]);
    useEffect(() => {
        if (!treat) return undefined;
        const timer = setTimeout(() => setTreat(null), TREAT_MS);
        return () => clearTimeout(timer);
    }, [treat]);

    const saveCompanion = async patch => {
        try {
            const next = await mochiWorldApi.updateCompanion({ expectedVersion: companion.version, ...patch });
            setCompanion(next);
            setName(next.name);
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.companion;
            if (latest) setCompanion(latest);
            toast.error(errorMessage(error));
        }
    };
    const feed = async item => {
        try {
            const next = await mochiWorldApi.feedCompanion({ itemId: item.id, expectedVersion: companion.version });
            setCompanion(next);
            setTreat({ itemId: item.id });
            // The animation loop applies the reaction with its own frame time.
            if (engine.current) engine.current = { ...engine.current, reaction: 'eating' };
            toast.success(`${next.name} enjoyed the ${item.name.toLowerCase()}.`);
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.companion;
            if (latest) setCompanion(latest);
            toast.error(errorMessage(error));
        }
    };
    const unblock = async id => {
        try {
            await mochiWorldApi.unblock(id);
            setTick(t => t + 1);
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };

    // ---- Live mode: contextual interactions ----
    const placementItem = placementId => {
        const p = room?.items.find(i => i.placementId === placementId);
        return p ? { p, item: byId.get(p.itemId) } : null;
    };
    const say = text => setAnnounce(text);
    

    // Runs once when the companion reaches the object it was sent to.
    useEffect(() => { actions.current.arrive = ({ interaction, placementId }) => {
        const target = placementItem(placementId);
        if (!interaction || !target) return;
        const pet = companion?.name ?? 'Your companion';
        if (interaction === 'feed') {
            setTab('feed');
            say(`${pet} is at the feeding station. Choose a treat.`);
        } else if (interaction === 'sleep') {
            // Curl up on the bed itself.
            const { w, h } = footprint(target.item, target.p.rotation);
            engine.current = { ...engine.current, restFrom: { x: engine.current.x, y: engine.current.y },
                x: target.p.x + Math.floor((w - 1) / 2), y: target.p.y + h - 1, drawX: undefined, drawY: undefined };
            say(`${pet} is napping. Click the bed or ${pet} to wake them.`);
        } else if (interaction === 'wardrobe') { setTab('wardrobe'); say('Wardrobe open.'); }
        else if (interaction === 'library') { say('Opening the Learning Library.'); onNavigate?.('library'); }
        else if (interaction === 'focus') { say('Opening the Study planner focus timer.'); onNavigate?.('planner'); }
        else if (interaction === 'play') say(`${pet} is playing.`);
    }; });

    const wakeUp = () => {
        const s = engine.current;
        if (!s?.sleeping) return false;
        const back = s.restFrom ?? catTile(room, byId);
        engine.current = react({ ...s, x: back.x, y: back.y, restFrom: null }, 'happy', performance.now());
        say(`${companion.name} woke up.`);
        return true;
    };

    const interactWith = placementId => {
        const target = placementItem(placementId);
        if (!target || !engine.current || !grid) return;
        const meta = INTERACTIONS[target.item.interaction];
        if (!meta) { say(`${target.item.name}.`); return; }
        if (target.item.interaction === 'sleep' && engine.current.sleeping) { wakeUp(); return; }
        if (engine.current.sleeping) wakeUp();
        const goals = approachTiles(grid, target.item, target.p);
        const { w, h } = footprint(target.item, target.p.rotation);
        const centre = { x: target.p.x + (w - 1) / 2, y: target.p.y + (h - 1) / 2 };
        const next = goTo(engine.current, grid, goals, performance.now(),
            { activity: target.item.interaction === 'feed' ? 'sitting' : meta.activity, target: centre, interaction: target.item.interaction, placementId });
        if (!next) { toast.info(`${companion.name} cannot reach the ${target.item.name.toLowerCase()}. Move some furniture in Build mode.`); return; }
        engine.current = next;
        // Already next to it: act now. Otherwise announce the walk; the action runs on arrival.
        if (next.arrived) { const pending=next.arrived; engine.current={...next,arrived:null}; actions.current.arrive(pending); }
        else say(`${companion.name} is heading to the ${target.item.name.toLowerCase()}.`);
    };
    const pet = () => {
        if (!engine.current) return;
        if (wakeUp()) return;
        engine.current = react(engine.current, 'petted', performance.now());
        say(`${companion.name} purrs happily.`);
    };
    const walkTo = (x, y) => {
        if (!engine.current || !grid?.[y]?.[x]) return;
        if (engine.current.sleeping) wakeUp();
        const next = goTo(engine.current, grid, [{ x, y }], performance.now());
        if (next) engine.current = next;
    };

    // ---- Build mode ----
    const enterBuild = () => {
        if (!room) return;
        if (engine.current?.sleeping) wakeUp();
        setDraft(createDraft(room));
        setMode('build');
        setTab('decorate');
        setSelected(null);
        setHover(null);
        say('Build mode. Choose furniture from the catalogue, then place it on the grid.');
    };
    const leaveBuild = () => {
        setMode('live');
        setTab(null);
        setDraft(null);
        setSelected(null);
        setDrag(null);
        setCursor(null);
    };
    const cancelBuild = () => { leaveBuild(); say('Changes discarded.'); };
    const saveBuild = async () => {
        if (!draft || draftProblem) return;
        setBusy(true);
        try {
            const next = await mochiWorldApi.saveRoomLayout(savePayload(draft));
            setRoom(next);
            leaveBuild();
            toast.success('Room saved.');
            say('Room saved.');
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.room;
            if (latest) { setRoom(latest); setDraft(createDraft(latest)); }
            toast.error(errorMessage(error, 'That layout could not be saved.'));
        } finally {
            setBusy(false);
        }
    };
    const update = next => setDraft(next);
    const selectCatalogue = item => {
        if (!item.owned) return;
        const inRoom = draft.items.find(p => p.itemId === item.id);
        if (inRoom) { setSelected({ kind: 'placed', key: inRoom.key }); setRotation(inRoom.rotation); return; }
        setSelected({ kind: 'new', itemId: item.id });
        setRotation(0);
        // Start the keyboard cursor near the middle of the room.
        setCursor(snapToGrid(item, 0, room.layout.width / 2, room.layout.height / 2));
        say(`${item.name} selected. Move the pointer or use the arrow keys, then click or press Enter to place it.`);
    };
    const placeNew = (x, y) => {
        const item = byId.get(selected.itemId);
        const candidate = { key: '__new', itemId: item.id, x, y, rotation };
        const problem = canPlace(room.layout, draft.items, byId, candidate);
        if (problem) { say(problem.message); toast.error(problem.message); return; }
        const next = draftOps.add(draft, item, { itemId: item.id, x, y, rotation });
        update(next);
        const added = next.items.at(-1);
        setSelected({ kind: 'placed', key: added.key });
        setCursor(null);
        say(`${item.name} placed. Save to keep your changes.`);
    };
    const nudgeSelected = (dx, dy) => {
        if (selected?.kind === 'new') {
            // Keep the keyboard preview inside the room's interior.
            const { w, h } = footprint(byId.get(selected.itemId), rotation);
            const clamp = (v, max) => Math.max(1, Math.min(max, v));
            setCursor(c => (c ? { x: clamp(c.x + dx, room.layout.width - 1 - w), y: clamp(c.y + dy, room.layout.height - 1 - h) } : c));
            return;
        }
        if (!selectedDraft) return;
        const candidate = { ...selectedDraft, x: selectedDraft.x + dx, y: selectedDraft.y + dy };
        const problem = canPlace(room.layout, draft.items, byId, candidate);
        if (problem) { say(problem.message); return; }
        update(draftOps.move(draft, selectedDraft.key, candidate.x, candidate.y));
    };
    const rotateSelected = () => {
        if (selected?.kind === 'new') { setRotation(r => (r === 90 ? 0 : 90)); return; }
        if (!selectedDraft) return;
        const candidate = { ...selectedDraft, rotation: selectedDraft.rotation === 90 ? 0 : 90 };
        const problem = canPlace(room.layout, draft.items, byId, candidate);
        if (problem) { say(problem.message); toast.error(problem.message); return; }
        update(draftOps.rotate(draft, selectedDraft.key));
        setRotation(candidate.rotation);
    };
    const storeSelected = () => {
        if (!selectedDraft) return;
        update(draftOps.store(draft, selectedDraft.key));
        say(`${byId.get(selectedDraft.itemId)?.name ?? 'Item'} stored.`);
        setSelected(null);
    };
    const undo = () => { setDraft(d => (d ? draftOps.undo(d) : d)); setSelected(null); };
    const redo = () => { setDraft(d => (d ? draftOps.redo(d) : d)); setSelected(null); };
    // Undo and redo shortcuts work anywhere on the page in Build mode, except in text fields.
    useEffect(() => {
        if (mode !== 'build') return undefined;
        const onKey = event => {
            if (!(event.ctrlKey || event.metaKey)) return;
            const tag = event.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
            const key = event.key.toLowerCase();
            if (key !== 'z' && key !== 'y') return;
            event.preventDefault();
            setDraft(d => (d ? (key === 'y' || event.shiftKey ? draftOps.redo(d) : draftOps.undo(d)) : d));
            setSelected(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [mode]);

    // ---- pointer and keyboard on the canvas ----
    const pointerTile = event => {
        const rect = event.currentTarget.getBoundingClientRect();
        const fx = ((event.clientX - rect.left) / rect.width) * cols;
        const py = ((event.clientY - rect.top) / rect.height) * rows;
        const logical = paintedRoom(room.layout) ? roomUnproject(fx,py) : {fx,fy:py-band};
        return { ...logical, px:fx,py, x:Math.floor(logical.fx),y:Math.floor(logical.fy) };
    };
    const onPointerDown = event => {
        if (!building) return;
        const { fx, fy, x, y, px, py } = pointerTile(event);
        if (selected?.kind === 'new') return; // placed on click
        const hit = (paintedRoom(room.layout) ? roomArtHit(shown,byId,px,py,imageFor) : null) ?? tileAt(shown, x, y, byId);
        if (!hit) { setSelected(null); return; }
        const p = draftItem(hit.placementId);
        setSelected({ kind: 'placed', key: p.key });
        setRotation(p.rotation);
        setDrag({ key: p.key, dx: fx - p.x, dy: fy - p.y, x: p.x, y: p.y, moved: false });
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = event => {
        const { fx, fy, x, y, px, py } = pointerTile(event);
        if (building) {
            if (drag) {
                const nx = Math.round(fx - drag.dx);
                const ny = Math.round(fy - drag.dy);
                if (nx !== drag.x || ny !== drag.y) setDrag(d => ({ ...d, x: nx, y: ny, moved: true }));
            } else if (selected?.kind === 'new') {
                const next = snapToGrid(byId.get(selected.itemId), rotation, fx, fy);
                if (next.x !== cursor?.x || next.y !== cursor?.y) setCursor(next);
            }
            return;
        }
        const hit = (paintedRoom(room.layout) ? roomArtHit(room,byId,px,py,imageFor) : null) ?? tileAt(room, x, y, byId);
        const s = engine.current;
        // The cat's sprite also covers the tile above it, but an object there takes priority.
        const usable = hit && byId.get(hit.itemId)?.interaction;
        const catX = Math.round(s?.drawX ?? s?.x);
        const catY = Math.round(s?.drawY ?? s?.y);
        const onCat = s && (paintedRoom(room.layout) ? !usable && roomCatHit(s,px,py) : x === catX && (y === catY || (y === catY - 1 && !usable)));
        const next = onCat ? { kind: 'cat' } : usable ? { kind: 'item', placementId: hit.placementId }
            : grid?.[y]?.[x] ? { kind: 'floor', x, y } : null;
        if (JSON.stringify(next) !== JSON.stringify(hover)) setHover(next);
    };
    const onPointerUp = event => {
        if (!building) return;
        if (drag) {
            const p = draftItem(drag.key);
            if (drag.moved && p) {
                const candidate = { ...p, x: drag.x, y: drag.y };
                const problem = canPlace(room.layout, draft.items, byId, candidate);
                if (problem) { say(`${problem.message} The item went back.`); toast.error(problem.message); }
                else update(draftOps.move(draft, p.key, drag.x, drag.y));
            }
            setDrag(null);
            return;
        }
        if (selected?.kind === 'new' && cursor) {
            const { fx, fy } = pointerTile(event);
            const at = snapToGrid(byId.get(selected.itemId), rotation, fx, fy);
            placeNew(at.x, at.y);
        }
    };
    const onCanvasClick = event => {
        if (building) return;
        const { x, y, px, py } = pointerTile(event);
        const hit = (paintedRoom(room.layout) ? roomArtHit(room,byId,px,py,imageFor) : null) ?? tileAt(room, x, y, byId);
        if (hit && byId.get(hit.itemId)?.interaction) { interactWith(hit.placementId); return; }
        const s=engine.current;
        if(s&&(paintedRoom(room.layout)?roomCatHit(s,px,py):x===Math.round(s.drawX??s.x)&&(y===Math.round(s.drawY??s.y)||y===Math.round(s.drawY??s.y)-1))){pet();return;}
        walkTo(x, y);
    };
    const onKeyDown = event => {
        const delta = ARROWS[event.key];
        if (building) {
            if (event.key === 'Escape') { setSelected(null); setCursor(null); return; }
            if (delta) { event.preventDefault(); nudgeSelected(...delta); return; }
            if (event.key === 'r' || event.key === 'R') { rotateSelected(); return; }
            if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); storeSelected(); return; }
            if ((event.key === 'Enter' || event.key === ' ') && selected?.kind === 'new' && cursor) { event.preventDefault(); placeNew(cursor.x, cursor.y); }
            return;
        }
        const s = engine.current;
        if (!s) return;
        if (delta) { event.preventDefault(); walkTo(s.x + delta[0], s.y + delta[1]); return; }
        if (event.key === 'p' || event.key === 'P') { pet(); return; }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            // Use the object the companion is standing next to (the one it faces first).
            const order = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
            const dirs = [order[s.facing], ...Object.values(order)];
            for (const [dx, dy] of dirs) {
                const hit = tileAt(room, s.x + dx, s.y + dy, byId);
                if (hit && byId.get(hit.itemId)?.interaction) { interactWith(hit.placementId); return; }
            }
            say('Nothing to use here. Walk next to an object with the arrow keys, or choose one from the room menu.');
        }
    };

    if (!companion || !options || !room) {
        // First visit only: the room's own heading and painting, without its
        // furniture, so the room settles in place instead of changing layout.
        return (
            <div className="mochi-split mochi-split--fill mochi-home-workspace" data-controls="false" data-placeholder="true">
                <div className="mochi-stage min-w-0">
                    <div className="mochi-stage__heading">
                        <div><p className="mochi-stage__eyebrow">Your winter hideaway</p><h2>{companion ? `${companion.name}'s room` : 'Your room'}</h2></div>
                    </div>
                    <MochiSkeleton variant="room" label="Loading Mochi's home" />
                </div>
            </div>
        );
    }

    const { next } = companion.progress;
    const span = next ? next.pointsRequired - next.fromPoints : 1;
    const done = next ? Math.min(span, Math.max(0, companion.points - next.fromPoints)) : 1;
    const toGo = required => `${Math.max(0, required - companion.points)} pts to go`;

    // The goal shown under the panel: an unmet daily goal first, then any goal.
    const goal = goals.find(g => g.period === 'DAILY' && !g.met) ?? goals.find(g => !g.met) ?? goals[0] ?? null;
    const treatItem = companion.food.find(f => f.id === treatId && f.unlocked && f.quantity > 0) ?? null;
    const interactive = room.items.map(p => ({ p, item: byId.get(p.itemId) })).filter(e => e.item?.interaction);
    const hoverText = (() => {
        if (building) {
            if (drag) return preview?.invalid ? 'That spot is not free. Release to put it back.' : 'Release to place.';
            if (selected?.kind === 'new') return preview?.invalid ? `The ${byId.get(selected.itemId)?.name.toLowerCase()} does not fit there.` : `Click to place the ${byId.get(selected.itemId)?.name.toLowerCase()}. R rotates.`;
            if (selectedDraft) return `${byId.get(selectedDraft.itemId)?.name}: drag, arrows to move, R to rotate, Delete to store.`;
            return 'Drag furniture to move it, or pick an item from the catalogue.';
        }
        if (hover?.kind === 'cat') return activity === 'sleeping' ? `Wake ${companion.name}` : `Pet ${companion.name}`;
        if (hover?.kind === 'item') {
            const target = placementItem(hover.placementId);
            const meta = target && INTERACTIONS[target.item.interaction];
            if (meta) return `${target.item.name}: ${target.item.interaction === 'sleep' && activity === 'sleeping' ? 'Wake up' : meta.verb}`;
        }
        if (hover?.kind === 'floor') return `Walk here`;
        return treat ? `${companion.name} is eating…` : `${companion.name} is ${activity === 'idle' ? 'relaxing' : poseOf({ activity, facing: 'down' }, 0).label}.`;
    })();
    const furnishStarter = () => {
        const starter=styledRoomDraft(room);
        if(!starter){say('This room cannot use the suggested arrangement.');return;}
        setDraft(starter);setMode('build');setTab('decorate');setSelected(null);setHover(null);
        say('Suggested arrangement preview. Save to keep it, or cancel to keep your current room.');
    };
    const canvasCursor = building ? (drag ? 'grabbing' : selected?.kind === 'new' ? (preview?.invalid ? 'not-allowed' : 'copy') : 'grab')
        : hover?.kind === 'item' || hover?.kind === 'cat' ? 'pointer' : 'default';

    return (
        <div className={`mochi-split mochi-split--fill mochi-home-workspace${arrives ? ' mochi-arrive' : ''}`} data-building={Boolean(building)} data-panel={tab??"closed"} data-controls={Boolean(controlsOpen || tab || building)}>
            <div className="mochi-stage min-w-0">
                <div className="mochi-stage__heading">
                    <div><p className="mochi-stage__eyebrow">{building ? 'Build mode' : 'Your winter hideaway'}</p><h2>{companion.name}&apos;s room</h2></div>
                    <div className="flex flex-wrap items-center gap-2">
                        {!building && <button type="button" className="mochi-room-profile" aria-expanded={Boolean(controlsOpen || tab)} aria-controls="mochi-room-controls" onClick={() => { if (controlsOpen || tab) { setControlsOpen(false); setTab(null); } else setControlsOpen(true); }}><CatPreview appearance={companion.appearance} equipped={companion.equipped} size={46} state="sit" /><span><strong>{companion.name}</strong><small>{activity === 'idle' ? 'Relaxing' : poseOf({ activity, facing: 'down' }, 0).label}</small></span><ChevronDown aria-hidden="true" /></button>}
                        <div className="mochi-segmented" role="group" aria-label="Room mode">
                            <button type="button" className="mochi-segment" aria-pressed={!building} disabled={building && dirty}
                                title={building && dirty ? 'Save or cancel your changes first' : undefined} onClick={() => building && leaveBuild()}>
                                <PawPrint aria-hidden="true" /><span>Live</span>
                            </button>
                            <button type="button" className="mochi-segment" aria-pressed={Boolean(building)} onClick={() => !building && enterBuild()}>
                                <Hammer aria-hidden="true" /><span>Build</span>
                            </button>
                        </div>
                        {!building && room.items.length===0 && <Button size="sm" variant="outline" disabled={busy} onClick={furnishStarter}>Furnish starter room</Button>}
                        <span className="mochi-chip" data-tone="pine"><Gift aria-hidden="true" />{companion.points} points</span>
                    </div>
                </div>
                <div ref={wrapRef} className="mochi-world-fit">
                    <div className="mochi-world-frame mochi-world-frame--fit">
                        <canvas ref={canvasRef} tabIndex={0} onClick={onCanvasClick} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
                            onPointerUp={onPointerUp} onPointerLeave={() => { setHover(null); if (!drag && selected?.kind === 'new') setCursor(c => c); }}
                            onKeyDown={onKeyDown} style={{ width: cols * cssTile, height: rows * cssTile, cursor: canvasCursor, touchAction: 'none' }}
                            className="mochi-canvas" data-mode={mode}
                            aria-label={building
                                ? `${companion.name}'s room, Build mode. Arrow keys move the selected item, R rotates, Delete stores it, Enter places a new item, Control Z undoes.`
                                : `${companion.name}'s room. Click an object to use it, ${companion.name} to pet, or the floor to walk. Keyboard: arrow keys walk, Enter uses the object next to ${companion.name}, P pets.`} />
                        {!building && paintedRoom(room.layout) && <>
                            <div className="mochi-scene-props" aria-label="Places to visit">
                                {[["cafe", "Café", "nav-cafe.webp"], ["relax", "Games", "game-words.png"], ["progress", "Journal", "nav-journal.png"]].map(([id, text, art]) => <button key={id} type="button" data-place={id} onClick={() => onNavigate?.(id)} title={`Open ${text}`} aria-label={`Open ${text}`}><img src={`/mochi-world/illustrated/${art}`} alt="" draggable={false}/><span>{text}</span></button>)}
                            </div>
                            {interactive.filter(({p,item}) => discover || hover?.placementId === p.placementId || ['focus','library'].includes(item.interaction)).map(({p,item}) => {
                                const art = imageFor(roomArtKey(item,p));
                                if (!art) return null;
                                const r = roomArtRect(item,p,art);
                                const Icon = INTERACTION_ICON[item.interaction] ?? Package;
                                const text = {focus:'Study desk',library:'Library',feed:'Feed',sleep:'Nap',wardrobe:'Wardrobe',play:'Play'}[item.interaction] ?? item.name;
                                return <button key={p.placementId} type="button" className="mochi-object-sign" style={{left:`${Math.max(9,Math.min(91,(r.x+r.w/2)/cols*100))}%`,top:`${Math.max(19,Math.min(92,(r.y+r.h*.2)/rows*100))}%`}} onClick={() => interactWith(p.placementId)} title={`${item.name}: ${INTERACTIONS[item.interaction]?.verb}`}><Icon aria-hidden="true" />{text}</button>;
                            })}
                        </>}
                    </div>
                </div>
                {/* Keyboard and screen-reader alternative to clicking objects; visible only when focused. */}
                {!building && interactive.length > 0 && (
                    <nav aria-label="Room objects" className="mochi-room-menu">
                        {interactive.map(({ p, item }) => {
                            const Icon = INTERACTION_ICON[item.interaction] ?? Package;
                            return (
                                <button key={p.placementId} type="button" className="mochi-room-menu__item" onClick={() => interactWith(p.placementId)}>
                                    <Icon aria-hidden="true" />{item.name}: {item.interaction === 'sleep' && activity === 'sleeping' ? 'Wake up' : INTERACTIONS[item.interaction].verb}
                                </button>
                            );
                        })}
                        <button type="button" className="mochi-room-menu__item" onClick={pet}><Heart aria-hidden="true" />Pet {companion.name}</button>
                    </nav>
                )}
                <div className="mochi-world-bar">
                    <p className="mochi-muted" aria-hidden="true">{hoverText}</p>
                    <p className="sr-only" role="status" aria-live="polite">{announce}</p>
                    {!building && <div className="mochi-study-ribbon">
                        <button type="button" className="mochi-study-ribbon__goal" onClick={() => onNavigate?.('planner')}><Target aria-hidden="true"/><span><strong>{goal ? goal.title : 'Set a study goal'}</strong><small>{goal ? `${formatMinutes(goal.progressMinutes)} / ${formatMinutes(goal.targetMinutes)} · ${goal.period === 'DAILY' ? 'Today' : 'This week'}` : 'Study together'}</small></span>{goal && <span className="mochi-progress" role="progressbar" aria-label="Study goal progress" aria-valuemin={0} aria-valuemax={goal.targetMinutes} aria-valuenow={Math.min(goal.progressMinutes,goal.targetMinutes)}><span style={{width:`${Math.min(100,100*goal.progressMinutes/Math.max(1,goal.targetMinutes))}%`}}/></span>}</button>
                        <button type="button" className="mochi-study-ribbon__reward" onClick={() => onNavigate?.('progress')}><Gift aria-hidden="true"/><span><strong>{next ? label(next.name) : 'Collection complete'}</strong><small>{next ? `${next.pointsToGo} points to go` : 'Open study journal & collection'}</small></span></button>
                        <Button size="sm" variant="outline" aria-pressed={discover} onClick={() => setDiscover(v => !v)}><Compass />{discover ? 'Hide hints' : 'Show hints'}</Button>
                    </div>}
                    {building && (
                        <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Build controls">
                            <Button size="icon" variant="outline" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!draft.past.length} onClick={undo}><Undo2 /></Button>
                            <Button size="icon" variant="outline" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!draft.future.length} onClick={redo}><Redo2 /></Button>
                            {selected && <>
                                <Button size="icon" variant="outline" aria-label="Rotate" title="Rotate (R)" onClick={rotateSelected}><RotateCw /></Button>
                                {selectedDraft && <>
                                    <Button size="icon" variant="outline" aria-label="Move left" onClick={() => nudgeSelected(-1, 0)}><ArrowLeft /></Button>
                                    <Button size="icon" variant="outline" aria-label="Move up" onClick={() => nudgeSelected(0, -1)}><ArrowUp /></Button>
                                    <Button size="icon" variant="outline" aria-label="Move down" onClick={() => nudgeSelected(0, 1)}><ArrowDown /></Button>
                                    <Button size="icon" variant="outline" aria-label="Move right" onClick={() => nudgeSelected(1, 0)}><ArrowRight /></Button>
                                    <Button size="sm" variant="outline" onClick={storeSelected}><Package /> Store</Button>
                                </>}
                            </>}
                            <Button size="sm" variant="ghost" onClick={cancelBuild}><X /> Cancel</Button>
                            <Button size="sm" disabled={busy || !dirty || Boolean(draftProblem)} onClick={saveBuild}><Save /> Save room</Button>
                        </div>
                    )}
                </div>
            </div>

            <aside id="mochi-room-controls" aria-label="Wardrobe, furniture and food" hidden={!controlsOpen && !tab && !building}><div className="mochi-split__scroll">
                {!building && <div className="mochi-home-companion"><CatPreview appearance={companion.appearance} equipped={companion.equipped} size={108} state="sit" /><div><p className="mochi-journal-kicker">At home</p><h3>{companion.name}</h3><p className="mochi-muted">{activity === 'idle' ? 'Relaxing' : poseOf({ activity, facing: 'down' }, 0).label}</p></div><Button size="sm" variant="outline" onClick={pet}><Heart /> {activity === 'sleeping' ? 'Wake up' : 'Pet'}</Button></div>}
                {!building && <p className="mochi-room-hint">Click an object to interact, or the floor to walk.</p>}
                {!building && <div className="mochi-home-actions" role="group" aria-label="Room actions">
                    {TABS.filter(([id])=>id!=='decorate').map(([id,text,Icon])=><Button key={id} size="sm" variant={tab===id?'default':'outline'} onClick={()=>setTab(tab===id?null:id)}><Icon />{text}</Button>)}
                    <Button size="sm" variant="default" onClick={()=>onNavigate?.('planner')}><Timer />Study together</Button>
                    {paintedRoom(room.layout) && room.items.length>0 && <Button className="mochi-arrange-room" size="sm" variant="outline" disabled={busy} onClick={furnishStarter}><Armchair />Preview suggested arrangement</Button>}
                </div>}
                {(tab || building) && <section className="mochi-panel mochi-home-context">
                    <div className="mochi-panel__header">
                        <div>
                            <h2 className="mochi-panel__title">Make it yours</h2>
                            <p className="mochi-panel__subtitle">{building ? "Arrange your owned furniture." : "Care, dress up and decorate."}</p>
                        </div>
                        {!building && <Button size="icon" variant="ghost" aria-label="Close room controls" onClick={()=>{setTab(null);setControlsOpen(false);}}><X /></Button>}
                    </div>
                    <div className="mochi-panel__body">
                        <div className="mochi-segmented" role="tablist" aria-label="Home panel">
                            {TABS.map(([id, text, Icon]) => (
                                <button key={id} type="button" role="tab" className="mochi-segment" aria-selected={tab === id} onClick={() => setTab(id)}>
                                    <Icon aria-hidden="true" /><span className="max-sm:sr-only">{text}</span>
                                </button>
                            ))}
                        </div>

                        {tab === 'feed' && (
                            <div className="grid gap-3" role="tabpanel" aria-label="Food">
                                <div className="flex flex-wrap gap-1.5" aria-label="Food you own">
                                    {companion.food.filter(f => f.unlocked).map(f => (
                                        <span key={f.id} className="mochi-chip" data-tone={f.quantity > 0 ? 'gold' : 'muted'}>
                                            <img src={assetSrc(`food-${f.id}`)} alt="" width={16} height={16} />× {f.quantity}<span className="sr-only"> {f.name}</span>
                                        </span>
                                    ))}
                                </div>
                                <div className="mochi-tiles">
                                    {companion.food.map(item => {
                                        const state = !item.unlocked ? 'locked' : item.quantity < 1 ? 'unavailable' : treatId === item.id ? 'selected' : undefined;
                                        return (
                                            <ItemTile key={item.id} title={item.name} state={state} requirement={toGo(item.pointsRequired)} pressed={treatId === item.id}
                                                note={item.unlocked ? (item.quantity > 0 ? `× ${item.quantity}` : 'None left') : null} onClick={() => setTreatId(item.id)}
                                                ariaLabel={item.unlocked ? `${item.name}, ${item.quantity} left` : `${item.name}, unlocks at ${item.pointsRequired} points`}>
                                                <Pixel src={assetSrc(`food-${item.id}`)} />
                                            </ItemTile>
                                        );
                                    })}
                                </div>
                                <Button disabled={!treatItem || Boolean(treat)} onClick={() => feed(treatItem)}>
                                    <UtensilsCrossed /> {treatItem ? `Feed ${treatItem.name.toLowerCase()}` : 'Choose a treat to feed'}
                                </Button>
                                <p className="mochi-muted">Each focus session of 15 minutes or more earns food. {companion.name} never goes hungry. Click the feeding station to choose a treat.</p>
                            </div>
                        )}

                        {tab === 'wardrobe' && (
                            <div className="grid gap-4" role="tabpanel" aria-label="Wardrobe">
                                {Object.entries(options.appearance).map(([trait, values]) => (
                                    <fieldset key={trait} className="grid gap-1.5">
                                        <legend className="mochi-section__title mb-1.5">{trait === 'coat' ? 'Coat' : trait === 'eyes' ? 'Eyes' : label(trait)}</legend>
                                        <div className="mochi-tiles mochi-tiles--compact">
                                            {values.map(value => {
                                                const skin = companion.skins.find(s => s.trait === trait && s.value === value);
                                                const current = companion.appearance[trait] === value;
                                                const locked = Boolean(skin && !skin.unlocked && !current);
                                                const appearance = { ...companion.appearance, [trait]: value };
                                                return (
                                                    <ItemTile key={value} title={label(value)} state={current ? 'equipped' : locked ? 'locked' : undefined} pressed={current}
                                                        requirement={skin ? `${skin.pointsRequired} pts` : ''} onClick={() => saveCompanion({ appearance: { [trait]: value } })}
                                                        ariaLabel={`${label(value)} ${trait}${current ? ', wearing' : ''}${locked ? `, locked until ${skin.pointsRequired} points` : ''}`}>
                                                        <CatPreview appearance={appearance} size={52} facing={trait === 'eyes' ? 'down' : 'right'} state={trait === 'eyes' ? 'sit' : 'idle'} crop={trait === 'eyes' ? 'face' : 'full'} />
                                                    </ItemTile>
                                                );
                                            })}
                                        </div>
                                    </fieldset>
                                ))}
                                {options.slots.map(slot => {
                                    const items = companion.inventory.filter(i => i.slot === slot);
                                    return (
                                        <fieldset key={slot} className="grid gap-1.5">
                                            <legend className="mochi-section__title mb-1.5">{label(slot)}</legend>
                                            <div className="mochi-tiles mochi-tiles--compact">
                                                <ItemTile title="Nothing" state={!companion.equipped[slot] ? 'equipped' : undefined} pressed={!companion.equipped[slot]}
                                                    onClick={() => saveCompanion({ equipped: { [slot]: null } })} ariaLabel={`Nothing on ${slot}`}>
                                                    <CatPreview appearance={companion.appearance} size={52} equipped={{ ...companion.equipped, [slot]: null }} facing={SLOT_FACING[slot] ?? 'down'} />
                                                </ItemTile>
                                                {items.map(item => {
                                                    const wearing = companion.equipped[slot] === item.id;
                                                    return (
                                                        <ItemTile key={item.id} title={item.name} state={wearing ? 'equipped' : !item.unlocked ? 'locked' : undefined} pressed={wearing}
                                                            requirement={`${item.pointsRequired} pts`} onClick={() => saveCompanion({ equipped: { [slot]: item.id } })}
                                                            ariaLabel={`${item.name}${wearing ? ', wearing' : ''}${item.unlocked ? '' : `, locked until ${item.pointsRequired} points`}`}>
                                                            <CatPreview appearance={companion.appearance} size={52} equipped={{ ...companion.equipped, [slot]: item.id }} facing={SLOT_FACING[slot] ?? 'down'} />
                                                        </ItemTile>
                                                    );
                                                })}
                                            </div>
                                        </fieldset>
                                    );
                                })}
                            </div>
                        )}

                        {tab === 'decorate' && (
                            <div className="grid gap-3" role="tabpanel" aria-label="Furniture catalogue">
                                {!building ? (
                                    <div className="grid gap-2">
                                        <p className="mochi-muted">Build mode lets you arrange your room: place, drag, rotate and store furniture, with undo. Nothing changes until you save.</p>
                                        <Button onClick={enterBuild}><Hammer /> Enter Build mode</Button>
                                    </div>
                                ) : (
                                    <>
                                        {draftProblem && <p className="text-sm font-medium text-destructive" role="alert">{draftProblem.message}</p>}
                                        <div className="mochi-tiles">
                                            {room.furniture.map(item => {
                                                const inRoom = draft.items.find(p => p.itemId === item.id);
                                                const size = footprint(item, 0);
                                                const isSelected = (selected?.kind === 'new' && selected.itemId === item.id) || (selectedDraft && selectedDraft.itemId === item.id);
                                                return (
                                                    <ItemTile key={item.id} title={item.name} state={!item.owned ? 'locked' : isSelected ? 'selected' : undefined}
                                                        placed={Boolean(inRoom)} pressed={Boolean(isSelected)} disabled={busy} requirement={toGo(item.pointsRequired)}
                                                        note={item.owned ? (inRoom ? 'In your room' : `${size.w}×${size.h} · Stored`) : null}
                                                        ariaLabel={`${item.name}, ${size.w} by ${size.h}${!item.owned ? `, unlocks at ${item.pointsRequired} points` : inRoom ? ', in your room' : ', stored, ready to place'}`}
                                                        onClick={() => selectCatalogue(item)}>
                                                        <FurnitureArt item={item} />
                                                    </ItemTile>
                                                );
                                            })}
                                        </div>
                                        <p className="mochi-muted">Drag to move · R rotates · Delete stores · Ctrl+Z undo · Ctrl+Y redo. Locked items unlock with study points. Seasonal decorations are part of the room.</p>
                                    </>
                                )}
                            </div>
                        )}

                        {tab === 'collection' && (
                            <div role="tabpanel" aria-label="Collection"><RewardCollection companion={companion} room={room} compact /></div>
                        )}
                    </div>
                </section>}

                <section className="mochi-panel" aria-label="Study progress">
                    <div className="mochi-panel__body">
                        {goal ? (
                            <div className="grid gap-1.5">
                                <div className="flex items-baseline justify-between gap-2 text-sm">
                                    <span className="mochi-section__title"><Target aria-hidden="true" />{goal.title}</span>
                                    <span className="tabular-nums font-semibold whitespace-nowrap">{formatMinutes(goal.progressMinutes)} / {formatMinutes(goal.targetMinutes)}</span>
                                </div>
                                <div className="mochi-progress" role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin={0}
                                    aria-valuemax={goal.targetMinutes} aria-valuenow={Math.min(goal.progressMinutes, goal.targetMinutes)}>
                                    <span style={{ width: `${Math.min(100, (goal.progressMinutes / goal.targetMinutes) * 100)}%` }} />
                                </div>
                                <p className="mochi-muted">{goal.period === 'DAILY' ? 'Today' : 'This week'}{goal.courseCode ? ` · ${goal.courseCode}` : ''}{goal.met ? ' · Goal met' : ''}</p>
                            </div>
                        ) : <p className="mochi-muted"><Target className="mr-1 inline size-4" aria-hidden="true" />Set a study goal in the Study planner to track it here.</p>}
                        <div className="grid gap-1.5 border-t pt-3">
                            {next?.kind === 'clothing' && <img className="mochi-home-reward-art" src={`/mochi-world/illustrated/reward-${next.id}.png`} alt="" />}
                            {next && ['furniture','food'].includes(next.kind) && <img className="mochi-home-reward-art" src={assetSrc(`${next.kind}-${next.id}`)} alt="" />}
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                                <span className="mochi-section__title"><Gift aria-hidden="true" />{next ? `Next reward: ${label(next.name)}` : 'Every reward unlocked'}</span>
                                {next && <span className="tabular-nums font-semibold">{next.pointsToGo} pts to go</span>}
                            </div>
                            {next && (
                                <div className="mochi-progress" data-tone="gold" role="progressbar" aria-label={`Progress to ${label(next.name)}`}
                                    aria-valuemin={0} aria-valuemax={span} aria-valuenow={done}>
                                    <span style={{ width: `${(done / span) * 100}%` }} />
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                <details className="mochi-panel">
                    <summary className="mochi-panel__body mochi-section__title cursor-pointer"><Shield aria-hidden="true" />Name and safety</summary>
                    <div className="mochi-panel__body pt-0">
                        <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); saveCompanion({ name }); }}>
                            <label className="grid flex-1 gap-1 text-sm">
                                Name
                                <Input maxLength={24} value={name} onChange={e => setName(e.target.value)} />
                            </label>
                            <Button type="submit" disabled={name.trim() === companion.name}>Save name</Button>
                        </form>
                        <p className="text-sm font-medium">Blocked students</p>
                        {blocks.length === 0 ? <p className="mochi-muted">You have not blocked anyone.</p> : (
                            <ul className="mochi-list">
                                {blocks.map(b => (
                                    <li key={b.id} className="mochi-row justify-between text-sm">
                                        <span>{b.name}</span>
                                        <Button size="sm" variant="ghost" onClick={() => unblock(b.id)}>Unblock</Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </details>
            </div></aside>
        </div>
    );
}

