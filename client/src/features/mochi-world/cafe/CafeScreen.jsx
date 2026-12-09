import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle } from '../../../components/ui/alert-dialog.jsx';
import { Badge } from '../../../components/ui/badge.jsx';
import { Textarea } from '../../../components/ui/textarea.jsx';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import { onAssetLoaded, readTheme } from './assets.js';
import { createCafeClient } from './cafeClient.js';
import { createGeometry, findPath } from './geometry.js';
import { drawCafe } from './renderer.js';
import { useTableVoice } from './useTableVoice.js';
import { SHEETS } from './sprites.js';

const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const STEP_MS = 140;
const REASONS = [['HARASSMENT', 'Harassment'], ['SPAM', 'Spam'], ['INAPPROPRIATE_NAME', 'Inappropriate name'], ['DISRUPTIVE', 'Disruptive'], ['OTHER', 'Other']];
const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';

export default function CafeScreen({ courses }) {
    const client = useMemo(() => createCafeClient(), []);
    const state = useSyncExternalStore(client.subscribe, client.getState);
    const [map, setMap] = useState(null);
    const canvasRef = useRef(null);
    const wrapRef = useRef(null);
    const walking = useRef(null);
    const [tileSize, setTileSize] = useState(32);
    const [assetTick, setAssetTick] = useState(0);
    useEffect(() => onAssetLoaded(() => setAssetTick(t => t + 1)), []);
    const [focusMinutes, setFocusMinutes] = useState(25);
    const [tableCourse, setTableCourse] = useState('');
    const [reporting, setReporting] = useState(null); // { participantId, name }
    const [reportReason, setReportReason] = useState('DISRUPTIVE');
    const [reportDetails, setReportDetails] = useState('');
    const [blocking, setBlocking] = useState(null); // { participantId, name }
    const [voiceConsent, setVoiceConsent] = useState(false);
    const [voiceAvailable, setVoiceAvailable] = useState(false);

    useEffect(() => {
        mochiWorldApi.cafeMap().then(setMap, error => toast.error(errorMessage(error, 'Could not load the cafe map.')));
        mochiWorldApi.voiceStatus().then(status => setVoiceAvailable(Boolean(status.available)), () => setVoiceAvailable(false));
        client.connect();
        return () => client.disconnect();
    }, [client]);

    const geometry = useMemo(() => (map ? createGeometry(map) : null), [map]);
    const seats = useMemo(() => map?.tables.flatMap(t => t.seats) ?? [], [map]);

    // Fit the configurable map to the available width (no fixed dimensions).
    useEffect(() => {
        if (!geometry || !wrapRef.current) return undefined;
        const observer = new ResizeObserver(([entry]) =>
            setTileSize(Math.max(16, Math.min(48, Math.floor(entry.contentRect.width / geometry.width)))));
        observer.observe(wrapRef.current);
        return () => observer.disconnect();
    }, [geometry]);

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

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !map || !geometry) return;
        const width = geometry.width * tileSize;
        const height = geometry.height * tileSize;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        drawCafe(canvas.getContext('2d'), { map, participants: state.participants, self: state.self,
            theme: readTheme(), tileSize, tableSeats: seats, motion: { now: performance.now(), lastMovedAt: lastMovedAt.current } });
    }, [map, geometry, state.participants, state.self, tileSize, seats]);

    useEffect(() => { paint(); }, [paint, assetTick]);

    // Art Pack V2 animates (idle/walk/sit); V1 is static, so no loop is needed.
    useEffect(() => {
        if (Object.keys(SHEETS).length === 0) return undefined;
        let frame = 0;
        let last = 0;
        const loop = time => {
            if (time - last > 80) { last = time; paint(); }
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [paint]);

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
        const self = client.getState().self;
        if (!self) return;
        try { await client.move(self.x + dx, self.y + dy); } catch (error) { if (error.code !== 'INVALID_MOVE') toast.error(error.message); }
    }, [client]);

    // Keyboard movement only while the cafe canvas has focus.
    const onKeyDown = event => {
        const delta = KEYS[event.key];
        if (!delta) return;
        event.preventDefault();
        walking.current = null;
        step(...delta);
    };

    // Click-to-move: walk a planned path one validated step at a time.
    const onCanvasClick = async event => {
        const self = state.self;
        if (!self || !geometry) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const target = { x: Math.floor(((event.clientX - rect.left) / rect.width) * geometry.width),
            y: Math.floor(((event.clientY - rect.top) / rect.height) * geometry.height) };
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

    const entered = Boolean(state.self);
    const myTable = state.tables.find(t => t.id === state.self?.tableId);
    const isHost = myTable && myTable.hostParticipantId === state.self?.participantId;
    const nameOf = id => state.participants.find(p => p.participantId === id)?.name ?? 'Student';

    const { voice, audioRef, join: joinVoice, leave: leaveVoice, mute, unmute, toggleDeafen } =
        useTableVoice({ client, tableId: myTable?.id ?? null, roomVersion: myTable?.voiceRoomVersion ?? null });

    const openReport = p => { setReportReason('DISRUPTIVE'); setReportDetails(''); setReporting(p); };
    const submitReport = async () => {
        const target = reporting;
        const sent = await run(() => client.report(target.participantId, reportReason, reportDetails.trim()), 'Report sent. Thank you.');
        if (sent !== null) setReporting(null);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Study cafe</CardTitle>
                <CardDescription>Others see only your companion&apos;s name and look. Use arrow keys or WASD on the map, click a tile, or the buttons below.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground" role="status">
                    {state.status === 'connected' ? `In the cafe · ${state.participants.length} other student${state.participants.length === 1 ? '' : 's'}`
                        : state.status === 'reconnecting' ? 'Reconnecting…' : state.error ?? (state.status === 'ready' ? 'Connected' : 'Connecting…')}
                </p>
                <div className="flex flex-wrap gap-2">
                    {!entered
                        ? <Button disabled={!['ready', 'connected'].includes(state.status)} onClick={() => run(() => client.enter())}>Enter cafe</Button>
                        : <Button variant="outline" onClick={() => run(() => client.leave())}>Leave cafe</Button>}
                </div>
                {state.invitations.map(invite => (
                    <div key={invite.tableId} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm" role="alert">
                        <span>{invite.from} invited you to {invite.label}.</span>
                        <Button size="sm" onClick={() => run(() => client.joinTable(invite.tableId))}>Join</Button>
                        <Button size="sm" variant="ghost" onClick={() => client.dismissInvitation(invite.tableId)}>Dismiss</Button>
                    </div>
                ))}
                <div ref={wrapRef} className="w-full overflow-auto rounded-lg border">
                    {map && (
                        <canvas ref={canvasRef} tabIndex={0} onKeyDown={onKeyDown} onClick={onCanvasClick}
                            className="block [image-rendering:pixelated] focus-visible:outline-2 focus-visible:outline-ring"
                            aria-label="Study cafe map. Use arrow keys or WASD to move one tile." />
                    )}
                </div>
                {entered && (
                    <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                            <p className="text-sm font-medium">Move</p>
                            <div className="grid w-36 grid-cols-3 gap-1" role="group" aria-label="Move your companion">
                                <span />
                                <Button size="sm" variant="outline" aria-label="Move up" onClick={() => step(0, -1)}>↑</Button>
                                <span />
                                <Button size="sm" variant="outline" aria-label="Move left" onClick={() => step(-1, 0)}>←</Button>
                                <span />
                                <Button size="sm" variant="outline" aria-label="Move right" onClick={() => step(1, 0)}>→</Button>
                                <span />
                                <Button size="sm" variant="outline" aria-label="Move down" onClick={() => step(0, 1)}>↓</Button>
                                <span />
                            </div>
                        </div>
                        <div className="space-y-2 md:col-span-2">
                            <p className="text-sm font-medium">Tables</p>
                            <ul className="divide-y rounded-lg border">
                                {state.tables.map(table => (
                                    <li key={table.id} className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
                                        <span>
                                            {table.label} · {table.seatsTaken}/{table.capacity}
                                            {table.mode === 'COURSE' && ` · ${table.courseCode} only`}
                                            {table.mode === 'PRIVATE' && ' · Invitation only'}
                                            {table.sharedSession && ` · Focusing together (${table.sharedSession.participants})`}
                                        </span>
                                        {state.self.tableId === table.id
                                            ? <Button size="sm" variant="outline" onClick={() => run(() => client.leaveTable())}>Leave table</Button>
                                            : <Button size="sm" disabled={table.seatsTaken >= table.capacity} onClick={() => run(() => client.joinTable(table.id))}>Sit here</Button>}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}
                {myTable && (
                    <div className="space-y-3 rounded-lg border p-3">
                        <p className="text-sm font-medium">At {myTable.label}</p>
                        {isHost && myTable.kind === 'FLEX' && myTable.seatsTaken === 1 && (
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span>Table type:</span>
                                <Button size="sm" variant="outline" onClick={() => run(() => client.configureTable('OPEN'), 'Table is open.')}>Open</Button>
                                <Button size="sm" variant="outline" onClick={() => run(() => client.configureTable('PRIVATE'), 'Table is invitation only.')}>Private</Button>
                                <select className={selectClass} aria-label="Course for this table" value={tableCourse} onChange={e => setTableCourse(e.target.value)}>
                                    <option value="">Choose course…</option>
                                    {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code}</option>)}
                                </select>
                                <Button size="sm" variant="outline" disabled={!tableCourse}
                                    onClick={() => run(() => client.configureTable('COURSE', tableCourse), 'Course table set.')}>Course only</Button>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            {myTable.sharedSession && state.self.focus?.shared ? (
                                <span>You are in this table&apos;s shared focus session ({myTable.sharedSession.plannedMinutes} min). Manage your timer in the Study planner tab.</span>
                            ) : myTable.sharedSession ? (
                                <Button size="sm" onClick={() => run(() => client.joinSharedFocus(),
                                    'Joined the shared focus session. Manage your timer in the Study planner tab.')}>
                                    Join shared focus ({myTable.sharedSession.plannedMinutes} min)
                                </Button>
                            ) : (
                                <>
                                    <label className="flex items-center gap-1">
                                        Minutes
                                        <input className="h-8 w-16 rounded-lg border bg-background px-2" type="number" min={5} max={180}
                                            value={focusMinutes} onChange={e => setFocusMinutes(Number(e.target.value))} />
                                    </label>
                                    <Button size="sm" onClick={() => run(() => client.startSharedFocus(focusMinutes),
                                        'Shared focus started. Your timer is in the Study planner tab.')}>Start shared focus</Button>
                                </>
                            )}
                        </div>
                        <div className="space-y-2 border-t pt-3" aria-label="Table voice chat">
                            <p className="text-sm font-medium">Table voice</p>
                            {!voiceAvailable ? (
                                <p className="text-sm text-muted-foreground">Voice chat is not set up on this server. Everything else in the cafe works as usual.</p>
                            ) : voice.status === 'connected' ? (
                                <>
                                    <div className="flex flex-wrap gap-2">
                                        {voice.micOn
                                            ? <Button size="sm" variant="outline" onClick={mute}>Mute microphone</Button>
                                            : <Button size="sm" disabled={voice.deafened} onClick={unmute}>Unmute microphone</Button>}
                                        <Button size="sm" variant="outline" aria-pressed={voice.deafened} onClick={toggleDeafen}>
                                            {voice.deafened ? 'Undeafen' : 'Deafen'}
                                        </Button>
                                        <Button size="sm" variant="ghost" onClick={leaveVoice}>Leave voice</Button>
                                    </div>
                                    <p className="text-sm text-muted-foreground" role="status">
                                        {voice.micOn ? 'Your microphone is on.' : 'You are muted.'}{voice.deafened ? ' You are deafened.' : ''}
                                    </p>
                                    <ul className="flex flex-wrap gap-2" aria-label="People in table voice">
                                        <li><Badge variant={voice.micOn && voice.speaking.includes(state.self.participantId) ? 'default' : 'outline'}>
                                            You{voice.micOn && voice.speaking.includes(state.self.participantId) ? ' · speaking' : ''}</Badge></li>
                                        {voice.members.map(id => (
                                            <li key={id}><Badge variant={voice.speaking.includes(id) ? 'default' : 'outline'}>
                                                {nameOf(id)}{voice.speaking.includes(id) ? ' · speaking' : ''}</Badge></li>
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button size="sm" variant="outline" disabled={voice.status === 'connecting'} onClick={() => setVoiceConsent(true)}>
                                        {voice.status === 'connecting' ? 'Connecting…' : 'Join table voice'}
                                    </Button>
                                    <span className="text-sm text-muted-foreground">Optional. You join muted.</span>
                                </div>
                            )}
                            {voice.notice && <p className="text-sm text-muted-foreground" role="status">{voice.notice}</p>}
                            <div ref={audioRef} hidden />
                        </div>
                    </div>
                )}
                {entered && state.participants.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-sm font-medium">Students here</p>
                        <ul className="divide-y rounded-lg border">
                            {state.participants.map(p => (
                                <li key={p.participantId} className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
                                    <span>{p.name}{p.connected === false ? ' (away)' : ''}{p.focus ? ' · focusing' : ''}</span>
                                    <span className="flex gap-1">
                                        {isHost && myTable.mode === 'PRIVATE' && (
                                            <Button size="sm" variant="outline" onClick={() => run(() => client.invite(p.participantId), `Invited ${nameOf(p.participantId)}.`)}>Invite</Button>
                                        )}
                                        <Button size="sm" variant="ghost" onClick={() => setBlocking({ participantId: p.participantId, name: p.name })}>Block</Button>
                                        <Button size="sm" variant="ghost" onClick={() => openReport({ participantId: p.participantId, name: p.name })}>Report</Button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardContent>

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
        </Card>
    );
}
