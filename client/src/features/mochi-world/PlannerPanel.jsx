import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { Input } from '../../components/ui/input.jsx';
import { clockToMinutes, errorMessage, minutesToClock, mochiWorldApi } from '../../api/mochiWorld.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const selectClass = 'h-8 rounded-lg border bg-background px-2';
const range = (start, end) => `${minutesToClock(start)}–${minutesToClock(end)}`;

function Preferences({ initial, onSaved }) {
    const [prefs, setPrefs] = useState(initial);
    const [busy, setBusy] = useState(false);
    const setWindow = (index, patch) => setPrefs({ ...prefs,
        availability: prefs.availability.map((w, i) => (i === index ? { ...w, ...patch } : w)) });
    const save = async event => {
        event.preventDefault();
        setBusy(true);
        try {
            await mochiWorldApi.savePreferences({
                preferredSessionMinutes: Number(prefs.preferredSessionMinutes), breakMinutes: Number(prefs.breakMinutes),
                bufferMinutes: Number(prefs.bufferMinutes), availability: prefs.availability,
            });
            toast.success('Study preferences saved.');
            onSaved();
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };
    const numberField = (key, label, min, max) => (
        <label className="grid gap-1 text-sm">
            {label}
            <Input type="number" min={min} max={max} required value={prefs[key]} onChange={e => setPrefs({ ...prefs, [key]: e.target.value })} />
        </label>
    );
    return (
        <form className="space-y-3 rounded-lg border p-3" onSubmit={save}>
            <div className="grid gap-3 sm:grid-cols-3">
                {numberField('preferredSessionMinutes', 'Preferred session (min)', 15, 120)}
                {numberField('breakMinutes', 'Break between sessions (min)', 0, 30)}
                {numberField('bufferMinutes', 'Buffer around classes (min)', 0, 60)}
            </div>
            <div className="space-y-2">
                <p className="text-sm font-medium">My study availability</p>
                <p className="text-sm text-muted-foreground">Days without classes are only used if you add availability here.</p>
                {prefs.availability.map((window, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2">
                        <select className={selectClass} aria-label="Day" value={window.day} onChange={e => setWindow(index, { day: Number(e.target.value) })}>
                            {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
                        </select>
                        <Input className="w-28" type="time" aria-label="From" value={minutesToClock(window.startMinute)}
                            onChange={e => setWindow(index, { startMinute: clockToMinutes(e.target.value) ?? window.startMinute })} />
                        <Input className="w-28" type="time" aria-label="To" value={minutesToClock(window.endMinute)}
                            onChange={e => setWindow(index, { endMinute: clockToMinutes(e.target.value) ?? window.endMinute })} />
                        <Button type="button" size="sm" variant="ghost"
                            onClick={() => setPrefs({ ...prefs, availability: prefs.availability.filter((_, i) => i !== index) })}>Remove</Button>
                    </div>
                ))}
                <Button type="button" size="sm" variant="outline" disabled={prefs.availability.length >= 21}
                    onClick={() => setPrefs({ ...prefs, availability: [...prefs.availability, { day: 6, startMinute: 600, endMinute: 720 }] })}>
                    Add availability
                </Button>
            </div>
            <Button type="submit" disabled={busy}>Save preferences</Button>
        </form>
    );
}

function SuggestionRow({ suggestion, onDone }) {
    const [editing, setEditing] = useState(false);
    const [times, setTimes] = useState({ start: minutesToClock(suggestion.startMinute), end: minutesToClock(suggestion.endMinute) });
    const accept = async modified => {
        try {
            const startMinute = modified ? clockToMinutes(times.start) : suggestion.startMinute;
            const endMinute = modified ? clockToMinutes(times.end) : suggestion.endMinute;
            await mochiWorldApi.acceptPlan({ suggestionKey: suggestion.key, date: suggestion.date, startMinute, endMinute,
                goalId: suggestion.goalId, modified });
            toast.success('Added to your study plan.');
            onDone();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };
    const dismiss = async () => {
        try {
            await mochiWorldApi.dismissSuggestion({ suggestionKey: suggestion.key, date: suggestion.date,
                startMinute: suggestion.startMinute, endMinute: suggestion.endMinute, goalId: suggestion.goalId });
            onDone();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };
    return (
        <li className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div>
                <p className="font-medium">{suggestion.dayName} {suggestion.date} · {range(suggestion.startMinute, suggestion.endMinute)}</p>
                <p className="text-sm text-muted-foreground">
                    {suggestion.goalTitle}{suggestion.courseCode ? ` · ${suggestion.courseCode}` : ''} ·{' '}
                    {suggestion.source === 'TIMETABLE_GAP' ? 'Gap between classes' : 'Your declared availability'}
                </p>
            </div>
            {editing ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Input className="w-28" type="time" aria-label="Start" value={times.start} onChange={e => setTimes({ ...times, start: e.target.value })} />
                    <Input className="w-28" type="time" aria-label="End" value={times.end} onChange={e => setTimes({ ...times, end: e.target.value })} />
                    <Button size="sm" onClick={() => accept(true)}>Save to plan</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                </div>
            ) : (
                <div className="flex gap-2">
                    <Button size="sm" onClick={() => accept(false)}>Accept</Button>
                    <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Modify</Button>
                    <Button size="sm" variant="ghost" onClick={dismiss}>Dismiss</Button>
                </div>
            )}
        </li>
    );
}

export default function PlannerPanel({ refreshKey }) {
    const [result, setResult] = useState(null);
    const [plan, setPlan] = useState([]);
    const [showPrefs, setShowPrefs] = useState(false);

    const [reloadTick, setReloadTick] = useState(0);
    const load = useCallback(() => setReloadTick(t => t + 1), []);
    useEffect(() => {
        let live = true;
        Promise.all([mochiWorldApi.suggestions(), mochiWorldApi.plan()]).then(([suggestions, items]) => {
            if (!live) return;
            setResult(suggestions);
            setPlan(items);
        }, error => toast.error(errorMessage(error, 'Could not load study suggestions.')));
        return () => { live = false; };
    }, [refreshKey, reloadTick]);

    const remove = async id => {
        try {
            await mochiWorldApi.removePlan(id);
            load();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Study planner</CardTitle>
                <CardDescription>{result?.disclaimer ?? 'Suggestions are built from your timetable gaps and remaining goals.'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <Button variant="outline" size="sm" onClick={() => setShowPrefs(v => !v)}>
                    {showPrefs ? 'Hide preferences' : 'Study preferences and availability'}
                </Button>
                {showPrefs && result && <Preferences initial={result.preferences} onSaved={load} />}
                {result && (
                    <>
                        {result.timetable.status !== 'available' && (
                            <p className="text-sm text-muted-foreground">Timetable not used: {result.timetable.reason}</p>
                        )}
                        {result.notes.map(note => <p key={note} className="text-sm text-muted-foreground">{note}</p>)}
                        {result.suggestions.length > 0 && (
                            <ul className="divide-y rounded-lg border">
                                {result.suggestions.map(s => <SuggestionRow key={s.key} suggestion={s} onDone={load} />)}
                            </ul>
                        )}
                    </>
                )}
                <div className="space-y-2">
                    <p className="text-sm font-medium">My plan this week</p>
                    {plan.length === 0 ? <p className="text-sm text-muted-foreground">Nothing planned yet.</p> : (
                        <ul className="divide-y rounded-lg border">
                            {plan.map(item => (
                                <li key={item.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                                    <span>{item.date} · {range(item.startMinute, item.endMinute)}{item.courseCode ? ` · ${item.courseCode}` : ''}</span>
                                    <Button size="sm" variant="ghost" onClick={() => remove(item.id)}>Remove</Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
