import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Coffee, Flag, Headphones, HeadphoneOff, LogOut, Mail, Mic, MicOff, PhoneOff,
    Settings2, Timer, UserPlus, Users, UserX, Volume2, X } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import { useFocusSession } from '../useFocusSession.js';
import { onAssetLoaded, readTheme } from './assets.js';
import { createCafeClient } from './cafeClient.js';
import { createGeometry, findPath } from './geometry.js';
import { paintedCafe, cafeViewRows, cafePick, cafeTableRect } from './paintedCafe.js';
import { drawCafe } from './renderer.js';
import { useTableVoice } from './useTableVoice.js';
import { bandOf, tableAtTile, tableBounds, tableNear } from './sprites.js';
import { useTileFit } from './useTileFit.js';
import './cafe-layout.css';
import FocusTimer, { TimerChip } from './FocusTimer.jsx';
import CatPreview from '../home/CatPreview.jsx';
import MochiSkeleton from '../MochiSkeleton.jsx';
import { useMochiResource } from '../mochiData.js';

const loadCafeMap = () => mochiWorldApi.cafeMap();
// Voice counts as unavailable when its status cannot be read.
const loadVoice = () => mochiWorldApi.voiceStatus().then(status => Boolean(status.available), () => false);

const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const STEP_MS = 140;
const REASONS = [['HARASSMENT', 'Harassment'], ['SPAM', 'Spam'], ['INAPPROPRIATE_NAME', 'Inappropriate name'], ['DISRUPTIVE', 'Disruptive'], ['OTHER', 'Other']];
const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';
const PROMPT_HEIGHT = 64;
const VOICE_STATUS = { idle: 'Not connected', connecting: 'Connecting…', connected: 'Connected', error: 'Not connected' };

const tableType = table => (table.mode === 'COURSE' ? 'Course table' : table.mode === 'PRIVATE' ? 'Private table' : 'General table');
const isFull = table => table.seatsTaken >= table.capacity;

function TableFacts({ table }) {
    return (
        <span className="mochi-row__meta">
            <span>{tableType(table)}</span>
            {table.courseCode && <span>{table.courseCode}</span>}
            {table.sharedSession?.participants > 0 && (
                <span className="inline-flex items-center gap-1"><span className="mochi-dot" data-tone="busy" aria-hidden="true" />
                    Focusing together ({table.sharedSession.participants})</span>
            )}
            {table.invited && <span className="inline-flex items-center gap-1"><Mail className="size-3" aria-hidden="true" />Invited</span>}
        </span>
    );
}

export default function CafeScreen({ courses }) {
    const client = useMemo(() => createCafeClient(), []);
    const state = useSyncExternalStore(client.subscribe, client.getState);
    // The map and voice availability are kept between visits; presence (the
    // socket) and voice (LiveKit) still connect on entry and close on leaving.
    const mapResource = useMochiResource('cafeMap', loadCafeMap);
    const map = mapResource.value ?? null;
    useEffect(() => { if (mapResource.error) toast.error(errorMessage(mapResource.error, 'Could not load the cafe map.')); }, [mapResource.error]);
    const canvasRef = useRef(null);
    const wrapRef = useRef(null);
    const walking = useRef(null);
    const [assetTick, setAssetTick] = useState(0);
    useEffect(() => onAssetLoaded(() => setAssetTick(t => t + 1)), []);
    const [focusMinutes, setFocusMinutes] = useState(25);
    const [tableCourse, setTableCourse] = useState('');
    const [reporting, setReporting] = useState(null); // { participantId, name }
    const [reportReason, setReportReason] = useState('DISRUPTIVE');
    const [reportDetails, setReportDetails] = useState('');
    const [blocking, setBlocking] = useState(null); // { participantId, name }
    const [voiceConsent, setVoiceConsent] = useState(false);
    const voiceAvailable = useMochiResource('voice', loadVoice).value === true;
    // The table being inspected (chosen in the directory or in the world).
    const [selectedTableId, setSelectedTableId] = useState(null);
    const [hoverTableId, setHoverTableId] = useState(null);
    // Table details appear on hover; a short grace period lets the pointer reach the card.
    const hoverTimer = useRef(null);
    const holdHover = id => { clearTimeout(hoverTimer.current); setHoverTableId(id); };
    const releaseHover = () => { clearTimeout(hoverTimer.current); hoverTimer.current = setTimeout(() => setHoverTableId(null), 250); };
    useEffect(() => () => clearTimeout(hoverTimer.current), []);
    const focus = useFocusSession();

    useEffect(() => {
        client.connect();
        return () => client.disconnect();
    }, [client]);

    const geometry = useMemo(() => (map ? createGeometry(map) : null), [map]);
    const seats = useMemo(() => map?.tables.flatMap(t => t.seats) ?? [], [map]);
    const band = map ? bandOf(map.id) : 0;
    const rows = geometry ? cafeViewRows(map,band) : 0;
    const { cssTile, renderTile } = useTileFit(wrapRef, geometry?.width ?? 0, rows, { min: 20, max: 76, heightFraction: 0.64, bottomReserve: 44 });

    // Client-side motion timing for walk animation (presence data has no timing).
    const lastPositions = useRef(new Map());
    const lastMovedAt = useRef(new Map());
    useEffect(() => {
        const now = performance.now();
        for (const p of [...state.participants, ...(state.self ? [state.self] : [])]) {
            const key = `${p.x},${p.y}`;
            const previous = lastPositions.current.get(p.participantId);
            if (previous && previous !== key) lastMovedAt.current.set(p.participantId, now);
            lastPositions.current.set(p.participantId, key);
        }
    }, [state.participants, state.self]);

    const self = state.self;
    const entered = Boolean(self);
    const myTable = state.tables.find(t => t.id === self?.tableId);
    const nearTable = map && self && !self.tableId ? tableNear(map, self.x, self.y) : null;
    const inspected = state.tables.find(t => t.id === selectedTableId && t.id !== myTable?.id) ?? null;
    const actionTableId = selectedTableId ?? nearTable?.id ?? null;
    const promptTableId = selectedTableId ?? hoverTableId ?? nearTable?.id ?? null;
    const highlightId = hoverTableId ?? promptTableId;

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !map || !geometry) return;
        const width = geometry.width * renderTile;
        const height = Math.round(rows * renderTile);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        drawCafe(canvas.getContext('2d'), { map, participants: state.participants, self: state.self, theme: readTheme(),
            tileSize: renderTile, tableSeats: seats, highlight: highlightId ? { tableId: highlightId } : null, occupiedId: myTable?.id ?? null,
            motion: { now: performance.now(), lastMovedAt: lastMovedAt.current } });
    }, [map, geometry, rows, state.participants, state.self, renderTile, seats, highlightId, myTable?.id]);

    useEffect(() => { paint(); }, [paint, assetTick]);
    // Idle, walk and sit animations.
    useEffect(() => {
        let frame = 0;
        let last = 0;
        const loop = time => {
            if (time - last > 80) { last = time; paint(); }
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [paint]);

    // On narrow screens the world scrolls sideways: keep your cat in view.
    const selfX = self?.x;
    useEffect(() => {
        const wrap = wrapRef.current;
        if (!wrap || selfX == null || wrap.scrollWidth <= wrap.clientWidth) return;
        wrap.scrollTo({ left: Math.max(0, (selfX + 0.5) * cssTile - wrap.clientWidth / 2), behavior: 'smooth' });
    }, [selfX, cssTile]);

    const run = useCallback(async (task, success) => {
        try {
            const result = await task();
            if (success) toast.success(success);
            return result;
        } catch (error) {
            toast.error(error.message || 'Action failed.');
            return null;
        }
    }, []);

    const step = useCallback(async (dx, dy) => {
        const current = client.getState().self;
        if (!current) return;
        try { await client.move(current.x + dx, current.y + dy); } catch (error) { if (error.code !== 'INVALID_MOVE') toast.error(error.message); }
    }, [client]);

    const joinTable = useCallback(async id => {
        const result = await run(() => client.joinTable(id));
        if (result !== null) setSelectedTableId(null);
    }, [client, run]);
    const leaveTable = useCallback(() => run(() => client.leaveTable()), [client, run]);
    // Directory and world share one selection: choosing a table again clears it.
    const inspect = id => setSelectedTableId(current => (current === id || id === myTable?.id ? null : id));

    // Keyboard movement and table interaction while the world has focus.
    const onKeyDown = event => {
        if (event.key === 'Escape') { setSelectedTableId(null); return; }
        if ((event.key === 'e' || event.key === 'E' || event.key === 'Enter') && actionTableId && !self?.tableId) {
            event.preventDefault();
            joinTable(actionTableId);
            return;
        }
        const delta = KEYS[event.key];
        if (!delta) return;
        event.preventDefault();
        walking.current = null;
        setSelectedTableId(null);
        step(...delta);
    };

    const tileFromEvent = event => {
        const rect = event.currentTarget.getBoundingClientRect();
        if(paintedCafe(map))return cafePick(map,(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);
        return { x: Math.floor(((event.clientX - rect.left) / rect.width) * geometry.width),
            y: Math.floor(((event.clientY - rect.top) / rect.height) * rows) - band };
    };

    // Clicking a table inspects it (same as the directory); clicking the floor walks there.
    const onCanvasClick = async event => {
        if (!geometry) return;
        const target = tileFromEvent(event);
        const table = tableAtTile(map, target.x, target.y);
        if (table) { inspect(table.id); return; }
        setSelectedTableId(null);
        if (!self) return;
        const path = findPath(geometry, self, target);
        if (!path) return;
        const token = Symbol('walk');
        walking.current = token;
        for (const next of path) {
            if (walking.current !== token) return;
            try { await client.move(next.x, next.y); } catch { return; }
            await new Promise(resolve => setTimeout(resolve, STEP_MS));
        }
    };
    const onCanvasMove = event => {
        if (!geometry) return;
        const { x, y } = tileFromEvent(event);
        const id = tableAtTile(map, x, y)?.id ?? null;
        if (id) { if (id !== hoverTableId || hoverTimer.current) holdHover(id); } else if (hoverTableId) releaseHover();
    };

    const isHost = myTable && myTable.hostParticipantId === self?.participantId;
    const nameOf = id => state.participants.find(p => p.participantId === id)?.name ?? 'Student';

    const { voice, audioRef, join: joinVoice, leave: leaveVoice, mute, unmute, toggleDeafen } =
        useTableVoice({ client, tableId: myTable?.id ?? null, roomVersion: myTable?.voiceRoomVersion ?? null });

    const openReport = p => { setReportReason('DISRUPTIVE'); setReportDetails(''); setReporting(p); };
    const submitReport = async () => {
        const target = reporting;
        const sent = await run(() => client.report(target.participantId, reportReason, reportDetails.trim()), 'Report sent. Thank you.');
        if (sent !== null) setReporting(null);
    };
    const startShared = async () => {
        const done = await run(() => client.startSharedFocus(focusMinutes), 'Shared focus started.');
        if (done !== null) focus.sync();
    };
    const joinShared = async () => {
        const done = await run(() => client.joinSharedFocus(), 'Joined the shared focus session.');
        if (done !== null) focus.sync();
    };

    // The in-world prompt sits just above its table (or below it, near the top edge).
    const promptGeometry = map?.tables.find(t => t.id === promptTableId);
    const promptTable = state.tables.find(t => t.id === promptTableId);
    const promptBox = promptGeometry ? tableBounds(promptGeometry) : null;
    const paintedPrompt=promptGeometry&&paintedCafe(map)?cafeTableRect(promptGeometry):null;
    const promptAbove = paintedPrompt ? paintedPrompt.y*rows*cssTile>=PROMPT_HEIGHT : promptBox ? (promptBox.y + band) * cssTile >= PROMPT_HEIGHT : true;
    const promptStyle = paintedPrompt ? {left:(paintedPrompt.x+paintedPrompt.w/2)*geometry.width*cssTile,top:(paintedPrompt.y+(promptAbove?0:paintedPrompt.h))*rows*cssTile} : promptBox ? {
        left: (promptBox.x + promptBox.w / 2) * cssTile,
        top: promptAbove ? (promptBox.y + band) * cssTile - 4 : (promptBox.y + promptBox.h + band) * cssTile + 4,
    } : null;
    const presentCount = state.participants.length + (entered ? 1 : 0);
    const statusText = state.status === 'connected' ? `${presentCount} here`
        : state.status === 'reconnecting' ? 'Reconnecting…' : state.error ?? (state.status === 'ready' ? 'Ready to enter' : 'Connecting…');
    const canEnter = ['ready', 'connected'].includes(state.status);

    // People at your table (members are filtered per viewer, so blocked students never appear).
    const tablemates = myTable ? state.participants.filter(p => p.tableId === myTable.id) : [];
    const others = state.participants.filter(p => !myTable || p.tableId !== myTable.id);
    const inVoice = id => voice.status === 'connected' && voice.members.includes(id);
    const speaking = id => voice.status === 'connected' && voice.speaking.includes(id);
    const selfSpeaking = voice.status === 'connected' && voice.micOn && voice.speaking.includes(self?.participantId);

    const safetyButtons = p => (
        <span className="flex shrink-0 gap-0.5">
            {isHost && myTable.mode === 'PRIVATE' && p.tableId !== myTable.id && (
                <Button size="icon-sm" variant="ghost" aria-label={`Invite ${p.name}`} title="Invite to your table"
                    onClick={() => run(() => client.invite(p.participantId), `Invited ${nameOf(p.participantId)}.`)}><UserPlus /></Button>
            )}
            <Button size="icon-sm" variant="ghost" aria-label={`Block ${p.name}`} title="Block"
                onClick={() => setBlocking({ participantId: p.participantId, name: p.name })}><UserX /></Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Report ${p.name}`} title="Report"
                onClick={() => openReport({ participantId: p.participantId, name: p.name })}><Flag /></Button>
        </span>
    );

    return (
        <div className="mochi-cafe-workspace grid gap-3">
            <div className="mochi-heading mochi-cafe-heading">
                <div>
                    <h2 className="mochi-heading__title"><Coffee aria-hidden="true" />Study café</h2>
                    <p className="mochi-heading__text">Every table is a separate study and voice room.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="mochi-chip" role="status"><Users aria-hidden="true" />{statusText}</span>
                    <TimerChip focus={focus} />
                    {entered
                        ? <Button size="sm" variant="outline" onClick={() => run(() => client.leave())}><LogOut /> Leave cafe</Button>
                        : null}
                </div>
            </div>

            <div className="mochi-split mochi-split--fill mochi-cafe-split" data-entered={entered}>
                <div className="mochi-stage min-w-0">
                    <div className="mochi-world-frame">
                        <div ref={wrapRef} className="mochi-world-scroll">
                            {!(map && geometry) && <MochiSkeleton variant="cafe-scene" label="Loading the café" />}
                            {map && geometry && (
                                <div className={`relative mx-auto${mapResource.arrived ? ' mochi-arrive' : ''}`} style={{ width: geometry.width * cssTile, height: rows * cssTile }}>
                                    <canvas ref={canvasRef} tabIndex={0} onKeyDown={onKeyDown} onClick={onCanvasClick} onMouseMove={onCanvasMove}
                                        onMouseLeave={releaseHover}
                                        style={{ width: geometry.width * cssTile, height: rows * cssTile, cursor: hoverTableId ? 'pointer' : 'default' }}
                                        className="mochi-canvas"
                                        aria-label="Study cafe map. Arrow keys or WASD move one tile; E sits at the table next to you; hover or click a table to see it. Every action is also available in the table list." />
                                    {!entered && (
                                        <div className="mochi-world-entry">
                                            <div className="mochi-world-entry__panel">
                                                <Coffee aria-hidden="true" />
                                                <h3>Welcome to the Study Café</h3>
                                                <p>Find your classmates, choose a table and settle in.</p>
                                                <Button disabled={!canEnter} onClick={() => run(() => client.enter())}>Enter cafe</Button>
                                            </div>
                                        </div>
                                    )}
                                    {entered && (
                                        <p className="mochi-cafe-hint" role="status">
                                            {myTable ? `Seated at ${myTable.label}` : nearTable ? `Press E to sit at ${nearTable.label}` : 'Click the floor to walk · hover a table to see it'}
                                        </p>
                                    )}
                                    {entered && promptStyle && promptTable && promptTable.id !== myTable?.id && (
                                        <div role="dialog" aria-label={`${promptTable.label} details`} style={promptStyle}
                                            onMouseEnter={() => holdHover(promptTable.id)} onMouseLeave={releaseHover}
                                            className={`mochi-cafe-table-card absolute z-10 flex -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover py-1.5 pl-3 pr-1.5 text-sm text-popover-foreground shadow-md ${promptAbove ? '-translate-y-full' : ''}`}>
                                            <span className="grid leading-tight">
                                                <span className="flex items-baseline gap-2"><span className="font-semibold">{promptTable.label}</span>
                                                    <span className="text-xs text-muted-foreground tabular-nums">{promptTable.seatsTaken}/{promptTable.capacity} seats</span></span>
                                                <TableFacts table={promptTable} />
                                            </span>
                                            <Button size="sm" disabled={isFull(promptTable)} onClick={() => joinTable(promptTable.id)}>Sit here</Button>
                                            {selectedTableId && (
                                                <button type="button" className="rounded-full p-1 text-muted-foreground hover:text-foreground" aria-label="Close table details"
                                                    onClick={() => setSelectedTableId(null)}><X className="size-4" /></button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                </div>

                <aside aria-label="Cafe panel"><div className="mochi-split__scroll">
                    {state.invitations.map(invite => (
                        <div key={invite.tableId} className="mochi-panel flex flex-wrap items-center gap-2 p-3 text-sm" role="alert">
                            <Mail className="size-4 text-primary" aria-hidden="true" />
                            <span className="flex-1">{invite.from} invited you to {invite.label}.</span>
                            <Button size="sm" onClick={() => joinTable(invite.tableId)}>Join</Button>
                            <Button size="sm" variant="ghost" onClick={() => client.dismissInvitation(invite.tableId)}>Dismiss</Button>
                        </div>
                    ))}

                    {myTable ? (
                        <section className="mochi-panel" aria-label={`Your table: ${myTable.label}`}>
                            <div className="mochi-panel__header">
                                <div>
                                    <p className="mochi-muted">Your table</p>
                                    <h3 className="mochi-panel__title">{myTable.label}</h3>
                                </div>
                                <Button size="sm" variant="outline" onClick={leaveTable}><LogOut /> Leave table</Button>
                            </div>
                            <div className="mochi-panel__body">
                                <div className="flex flex-wrap gap-1.5">
                                    <span className="mochi-chip" data-tone="pine"><Users aria-hidden="true" />{myTable.seatsTaken}/{myTable.capacity} seats</span>
                                    <span className="mochi-chip">{tableType(myTable)}</span>
                                    {myTable.courseCode && <span className="mochi-chip">{myTable.courseCode}</span>}
                                </div>

                                {/* Table voice: isolated per table, explicit join, always muted on join. */}
                                <div className="mochi-voice" aria-label="Table voice chat">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="mochi-section__title"><Volume2 aria-hidden="true" />Table voice</p>
                                        {voiceAvailable && (
                                            <span className="mochi-voice__status">
                                                <span className="mochi-dot" data-tone={voice.status === 'connected' ? 'live' : voice.status === 'connecting' ? 'busy' : undefined} aria-hidden="true" />
                                                {VOICE_STATUS[voice.status] ?? 'Not connected'}
                                            </span>
                                        )}
                                    </div>
                                    {!voiceAvailable ? (
                                        <p className="mochi-muted">Voice chat is not set up on this server.</p>
                                    ) : voice.status === 'connected' ? (
                                        <>
                                            <div className="mochi-voice__controls">
                                                {voice.micOn
                                                    ? <Button variant="outline" onClick={mute}><Mic /> Mute</Button>
                                                    : <Button disabled={voice.deafened} onClick={unmute}><MicOff /> Unmute</Button>}
                                                <Button variant="outline" aria-pressed={voice.deafened} onClick={toggleDeafen}>
                                                    {voice.deafened ? <><HeadphoneOff /> Undeafen</> : <><Headphones /> Deafen</>}
                                                </Button>
                                                <Button variant="outline" onClick={leaveVoice}><PhoneOff /> Leave voice</Button>
                                            </div>
                                            <p className="mochi-muted" role="status">
                                                {voice.micOn ? 'Your microphone is on.' : 'You are muted.'}{voice.deafened ? ' You are deafened.' : ''}
                                            </p>
                                        </>
                                    ) : (
                                        <Button disabled={voice.status === 'connecting'} onClick={() => setVoiceConsent(true)}>
                                            <Mic /> {voice.status === 'connecting' ? 'Connecting…' : 'Join voice (muted)'}
                                        </Button>
                                    )}
                                    {voice.notice && <p className="mochi-muted" role="status">{voice.notice}</p>}
                                    <div ref={audioRef} hidden />

                                    <ul className="mochi-people" aria-label="People at this table">
                                        <li className="mochi-person" data-speaking={selfSpeaking}>
                                            <CatPreview appearance={self.appearance} equipped={self.equipped} size={34} /><span className="mochi-person__name">You</span>
                                            {voice.status === 'connected' && (
                                                <span className="mochi-person__state">
                                                    {voice.micOn ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
                                                    {selfSpeaking ? 'Speaking' : voice.micOn ? 'Mic on' : 'Muted'}{voice.deafened ? ' · Deafened' : ''}
                                                </span>
                                            )}
                                            {self.focus && <span className="mochi-chip" data-tone="pine">Focusing</span>}
                                        </li>
                                        {tablemates.map(p => (
                                            <li key={p.participantId} className="mochi-person" data-speaking={speaking(p.participantId)}>
                                                <CatPreview appearance={p.appearance} equipped={p.equipped} size={34} /><span className="mochi-person__name">{p.name}{p.connected === false ? ' (away)' : ''}</span>
                                                {inVoice(p.participantId) && (
                                                    <span className="mochi-person__state">
                                                        <Volume2 aria-hidden="true" />{speaking(p.participantId) ? 'Speaking' : 'In voice'}
                                                    </span>
                                                )}
                                                {p.focus && <span className="mochi-chip" data-tone="pine">Focusing</span>}
                                                {safetyButtons(p)}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="mochi-section">
                                    <p className="mochi-section__title"><Timer aria-hidden="true" />Shared focus</p>
                                    {focus.session ? <FocusTimer focus={focus} />
                                        : myTable.sharedSession ? (
                                            <Button className="w-full" onClick={joinShared}>Join shared focus ({myTable.sharedSession.plannedMinutes} min)</Button>
                                        ) : (
                                            <div className="flex items-center gap-1.5">
                                                <input className="h-8 w-16 rounded-lg border bg-background px-2 text-sm" type="number" min={5} max={180} aria-label="Shared focus minutes"
                                                    value={focusMinutes} onChange={e => setFocusMinutes(Number(e.target.value))} />
                                                <span className="mochi-muted">min</span>
                                                <Button size="sm" onClick={startShared}>Start shared focus</Button>
                                            </div>
                                        )}
                                    {myTable.sharedSession && <p className="mochi-muted">{myTable.sharedSession.participants} focusing together at this table.</p>}
                                </div>

                                {isHost && myTable.kind === 'FLEX' && myTable.seatsTaken === 1 && (
                                    <details className="mochi-section">
                                        <summary className="mochi-section__title cursor-pointer"><Settings2 aria-hidden="true" />Who can sit here</summary>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Button size="sm" variant={myTable.mode === 'OPEN' ? 'default' : 'outline'} onClick={() => run(() => client.configureTable('OPEN'), 'Table is open.')}>Open</Button>
                                            <Button size="sm" variant={myTable.mode === 'PRIVATE' ? 'default' : 'outline'} onClick={() => run(() => client.configureTable('PRIVATE'), 'Table is invitation only.')}>Private</Button>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <select className={selectClass} aria-label="Course for this table" value={tableCourse} onChange={e => setTableCourse(e.target.value)}>
                                                <option value="">Choose course…</option>
                                                {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code}</option>)}
                                            </select>
                                            <Button size="sm" variant="outline" disabled={!tableCourse}
                                                onClick={() => run(() => client.configureTable('COURSE', tableCourse), 'Course table set.')}>Course only</Button>
                                        </div>
                                    </details>
                                )}
                            </div>
                        </section>
                    ) : null}



                    {/* Inspection remains separate from the occupied table. Voice controls stay first. */}
                    {entered && inspected && (
                        <section className="mochi-panel" aria-label={`Inspecting ${inspected.label}`}>
                            <div className="mochi-panel__header">
                                <div>
                                    <p className="mochi-muted">Inspecting</p>
                                    <h3 className="mochi-panel__title">{inspected.label}</h3>
                                </div>
                                <Button size="icon-sm" variant="ghost" aria-label="Close table details" onClick={() => setSelectedTableId(null)}><X /></Button>
                            </div>
                            <div className="mochi-panel__body">
                                <div className="flex flex-wrap gap-1.5">
                                    <span className="mochi-chip" data-tone="gold"><Users aria-hidden="true" />{inspected.seatsTaken}/{inspected.capacity} seats</span>
                                    <span className="mochi-chip">{tableType(inspected)}</span>
                                    {inspected.courseCode && <span className="mochi-chip">{inspected.courseCode} only</span>}
                                    {inspected.sharedSession && <span className="mochi-chip" data-tone="pine"><Timer aria-hidden="true" />Shared focus · {inspected.sharedSession.plannedMinutes} min</span>}
                                    {inspected.invited && <span className="mochi-chip" data-tone="pine"><Mail aria-hidden="true" />You are invited</span>}
                                </div>
                                <p className="mochi-muted">
                                    {inspected.mode === 'PRIVATE' && !inspected.invited ? 'Only invited students can sit here.'
                                        : myTable ? `Sitting here moves you from ${myTable.label} and ends your voice connection there.` : 'Voice starts only when you choose to join it.'}
                                </p>
                                <div className="flex gap-2">
                                    <Button className="flex-1" disabled={isFull(inspected)} onClick={() => joinTable(inspected.id)}>Sit at {inspected.label}</Button>
                                    {myTable && <Button variant="outline" onClick={() => setSelectedTableId(null)}>Back to {myTable.label}</Button>}
                                </div>
                            </div>
                        </section>
                    )}
                    {entered && !myTable && focus.session && (
                        <section className="mochi-panel">
                            <div className="mochi-panel__body">
                                <p className="mochi-section__title"><Timer aria-hidden="true" />Focus timer</p>
                                <FocusTimer focus={focus} />
                            </div>
                        </section>
                    )}
                    {entered && (
                        <section className="mochi-panel">
                            <div className="mochi-panel__header"><h3 className="mochi-panel__title">{myTable ? 'Elsewhere in the café' : 'Students here'}</h3></div>
                            <div className="mochi-panel__body">
                                {others.length === 0 ? <p className="mochi-muted">No one else is here yet.</p> : (
                                    <ul className="mochi-people">
                                        {others.map(p => (
                                            <li key={p.participantId} className="mochi-person">
                                                <CatPreview appearance={p.appearance} equipped={p.equipped} size={34} /><span className="mochi-person__name">{p.name}{p.connected === false ? ' (away)' : ''}</span>
                                                {p.focus && <span className="mochi-chip" data-tone="pine">Focusing</span>}
                                                {safetyButtons(p)}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <p className="mochi-muted">Others see only your companion&apos;s name and look.</p>
                            </div>
                        </section>
                    )}
                </div></aside>
                <section className="mochi-channel-dock" aria-label="Cafe table directory">
                        <div className="mochi-panel__header">
                            <div>
                                <h3 className="mochi-panel__title">Tables</h3>
                                {entered && !myTable && <p className="mochi-panel__subtitle">Choose a table here or in the café. Voice starts only when you join it.</p>}
                            </div>
                            <span className="mochi-muted">{state.tables.length > 0 ? `${state.tables.length} tables` : ''}</span>
                        </div>
                        <div className="mochi-panel__body">
                            {state.tables.length === 0 ? <p className="mochi-muted">Enter the cafe to see the tables.</p> : (
                                <ul className="mochi-list mochi-channel-list" aria-label="Table directory">
                                    {state.tables.map(table => {
                                        const occupied = self?.tableId === table.id;
                                        const rowState = occupied ? 'occupied' : selectedTableId === table.id ? 'inspected' : undefined;
                                        return (
                                            <li key={table.id} className="mochi-row" data-state={rowState}
                                                onMouseEnter={() => setHoverTableId(table.id)} onMouseLeave={() => setHoverTableId(null)}>
                                                <button type="button" className="mochi-row__main" disabled={!entered} onClick={() => inspect(table.id)}
                                                    aria-pressed={selectedTableId === table.id} aria-current={occupied ? 'true' : undefined}
                                                    aria-label={`${table.label}, ${tableType(table)}, ${table.seatsTaken} of ${table.capacity} seats${occupied ? ', your table' : ''}`}>
                                                    <span className="mochi-row__title"><span>{table.label}</span><span className="tabular-nums">{table.seatsTaken}/{table.capacity}</span></span>
                                                    <TableFacts table={table} />
                                                </button>
                                                {occupied
                                                    ? <Button size="sm" variant="outline" onClick={leaveTable}>Leave</Button>
                                                    : <Button size="sm" variant="outline" disabled={!entered || isFull(table)} onClick={() => joinTable(table.id)}
                                                        aria-label={`Sit at ${table.label}`}>Sit</Button>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </section>
            </div>

            <Dialog open={voiceConsent} onOpenChange={setVoiceConsent}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Join voice at {myTable?.label ?? 'this table'}?</DialogTitle>
                        <DialogDescription>
                            Only students seated at this table can hear you, and only after you unmute. You join with your microphone off,
                            and your browser asks for permission the first time you unmute. Voice is never recorded. Leaving the table
                            or the cafe ends voice automatically.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                        <Button onClick={() => { setVoiceConsent(false); joinVoice(); }}>Join muted</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={Boolean(reporting)} onOpenChange={open => { if (!open) setReporting(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Report {reporting?.name}</DialogTitle>
                        <DialogDescription>Reports are stored for staff review. The student is not told who reported them.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <label className="grid gap-1 text-sm">
                            Reason
                            <select className={selectClass} value={reportReason} onChange={e => setReportReason(e.target.value)}>
                                {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            Details (optional)
                            <Textarea maxLength={500} value={reportDetails} onChange={e => setReportDetails(e.target.value)} />
                        </label>
                    </div>
                    <DialogFooter>
                        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                        <Button onClick={submitReport}>Send report</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog open={Boolean(blocking)} onOpenChange={open => { if (!open) setBlocking(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Block {blocking?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            You will no longer see each other in the cafe, share a table or hear each other in voice. You can unblock them from the Home tab.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => {
                            const target = blocking;
                            setBlocking(null);
                            run(() => client.block(target.participantId), `${target.name} is blocked.`);
                        }}>Block {blocking?.name}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
