import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { CalendarDays, Check, Clock3, Info, Settings2, Sparkles } from 'lucide-react';
import MochiSkeleton from './MochiSkeleton.jsx';
import { useMochiResource } from './mochiData.js';
import Panel from './Panel.jsx';
import { Input } from '../../components/ui/input.jsx';
import { clockToMinutes, errorMessage, formatMinutes, minutesToClock, mochiWorldApi } from '../../api/mochiWorld.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const selectClass = 'h-8 rounded-lg border bg-background px-2';
const readableDate = date => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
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

function SuggestionRow({ suggestion, onDone, as: Tag = 'li' }) {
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
        <Tag className="mochi-row flex-wrap justify-between">
            <div>
                <p className="font-medium">{readableDate(suggestion.date)} · {range(suggestion.startMinute, suggestion.endMinute)}</p>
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
        </Tag>
    );
}

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const shortDate = date => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
const SLEEP_COATS = ['ginger', 'grey', 'black', 'white', 'calico', 'tabby'];
const STATUS_ICON = { completed: Check, suggested: Sparkles };

// The status key is shown once below the week instead of on every entry.
function Legend() {
    return (
        <ul className="mochi-desk-legend" aria-label="Key">
            {[['planned', 'Planned'], ['completed', 'Completed'], ['past', 'Past, not completed'], ['suggested', 'Suggested']].map(([status, label]) => (
                <li key={status}><span className="mochi-desk-legend__swatch" data-status={status} aria-hidden="true" />{label}</li>
            ))}
        </ul>
    );
}

// The week agenda: every planned session at its day and time, with dashed
// suggestions beside them. Selecting an entry opens its real actions below
// the week (accept, modify, dismiss, start focus, remove). The plan API
// serves the current Cairo week only, so there is no week navigation.
const loadWeek = () => Promise.all([mochiWorldApi.suggestions(), mochiWorldApi.plan()]).then(([suggestions, plan]) => ({ suggestions, plan }));
const NO_PLAN = [];

export default function PlannerPanel({ courses = [], companion = null, onStartFromPlan }) {
    const [showPrefs, setShowPrefs] = useState(false);
    const [selected, setSelected] = useState(null);
    const weekRef = useRef(null);

    // The week is kept between visits and revalidated quietly; after a change
    // it is marked out of date, so the current week stays visible while it reloads.
    const weekData = useMochiResource('planner', loadWeek);
    const result = weekData.value?.suggestions ?? null;
    const plan = weekData.value?.plan ?? NO_PLAN;
    const load = weekData.reload;
    useEffect(() => { if (weekData.error) toast.error(errorMessage(weekData.error, 'Could not load study suggestions.')); }, [weekData.error]);

    const remove = async id => {
        try {
            await mochiWorldApi.removePlan(id);
            setSelected(null);
            load();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const monday = new Date(today + 'T12:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const dates = Array.from({ length: 7 }, (_, i) => { const day = new Date(monday); day.setUTCDate(day.getUTCDate() + i); return day.toISOString().slice(0, 10); });

    // On narrow screens the week is a horizontal strip: bring today into view within the strip.
    const loaded = Boolean(result);
    useEffect(() => {
        const strip = weekRef.current;
        const column = strip?.querySelector('[data-today="true"]');
        if (strip && column && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = column.offsetLeft - 8;
    }, [loaded]);

    const suggestions = result?.suggestions ?? [];
    const courseName = item => courses.find(c => c.courseOfferingId === item.courseOfferingId || (item.courseCode && c.code === item.courseCode))?.name || item.courseCode || 'General study';
    const entriesFor = date => [
        ...plan.filter(item => item.date === date).map(item => ({ kind: 'plan', key: item.id, item })),
        ...suggestions.filter(s => s.date === date).map(item => ({ kind: 'suggestion', key: item.key, item })),
    ].sort((a, b) => a.item.startMinute - b.item.startMinute);
    const statusOf = ({ kind, item }) => (kind === 'suggestion' ? 'Suggested'
        : item.status === 'COMPLETED' ? 'Completed' : item.date < today ? 'Past' : 'Planned');
    const later = suggestions.filter(s => !dates.includes(s.date));
    const weekSuggestions = suggestions.filter(s => dates.includes(s.date));
    const week = plan.filter(item => dates.includes(item.date));
    const completed = week.filter(item => item.status === 'COMPLETED').length;
    const upcoming = week.filter(item => item.status !== 'COMPLETED' && item.date >= today).length;
    const chosen = selected && (selected.kind === 'plan' ? plan.find(i => i.id === selected.key) : suggestions.find(s => s.key === selected.key));
    const unmet = result?.unmetMinutes ?? 0;
    const firstSuggestion = weekSuggestions[0];
    const coat = SLEEP_COATS.includes(companion?.appearance?.coat) ? companion.appearance.coat : null;

    let detail;
    if (!result) detail = <MochiSkeleton variant="lines" label="Loading your study week" />;
    else if (chosen && selected.kind === 'suggestion') {
        detail = <SuggestionRow as="div" key={chosen.key} suggestion={chosen} onDone={() => { setSelected(null); load(); }} />;
    } else if (chosen) {
        const done = chosen.status === 'COMPLETED';
        detail = (
            <div className="mochi-row flex-wrap justify-between">
                <div>
                    <p className="font-medium">{readableDate(chosen.date)} · {range(chosen.startMinute, chosen.endMinute)}</p>
                    <p className="mochi-muted">{courseName(chosen)}{chosen.courseCode ? ` · ${chosen.courseCode}` : ''} · {chosen.endMinute - chosen.startMinute} min · {statusOf({ kind: 'plan', item: chosen })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {!done && onStartFromPlan && <Button size="sm" onClick={() => onStartFromPlan(chosen)} aria-label={`Start focus for ${chosen.date} ${range(chosen.startMinute, chosen.endMinute)}`}>Start focus</Button>}
                    {!done && <Button size="sm" variant="ghost" onClick={() => remove(chosen.id)}>Remove</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Close</Button>
                </div>
            </div>
        );
    } else {
        // One summary of the week, then the single most useful next step.
        const notes = (result.notes ?? []).filter(note => !/could not be scheduled/.test(note));
        detail = <>
            {week.length === 0 && suggestions.length === 0 ? (
                <div className="mochi-desk-week__empty">
                    {coat && <img src={`/mochi-world/illustrated/cat-sleep-${coat}.png`} alt="" />}
                    <div><p className="font-medium">A little room in your week.</p><p className="mochi-muted">No study sessions planned yet. Add availability in Preferences to receive suggestions.</p></div>
                </div>
            ) : (
                <div className="mochi-desk-summary">
                    <p className="mochi-desk-summary__counts">
                        <span><strong>{upcoming}</strong> planned</span>
                        <span><strong>{completed}</strong> completed</span>
                        <span><strong>{weekSuggestions.length}</strong> {weekSuggestions.length === 1 ? 'suggestion' : 'suggestions'} to review</span>
                    </p>
                    <p className="mochi-desk-summary__next">
                        {unmet > 0
                            ? <><Clock3 aria-hidden="true" /> <span><strong>{formatMinutes(unmet)}</strong> of your goals are not scheduled yet.</span></>
                            : <><Check aria-hidden="true" /> <span>Your goal time for this week is covered.</span></>}
                        {firstSuggestion
                            ? <Button size="sm" onClick={() => setSelected({ kind: 'suggestion', key: firstSuggestion.key })}>Review next suggestion</Button>
                            : unmet > 0 && <Button size="sm" variant="outline" onClick={() => setShowPrefs(true)}>Add availability</Button>}
                    </p>
                </div>
            )}
            <p className="mochi-desk-disclaimer"><Info aria-hidden="true" /> {result.disclaimer ?? 'Suggestions are based on your timetable and goals.'}{result.timetable && result.timetable.status !== 'available' ? ` Timetable not used: ${result.timetable.reason}` : ''}</p>
            {notes.map(note => <p key={note} className="mochi-muted">{note}</p>)}
            {later.length > 0 && <details className="mochi-desk-later"><summary>{later.length} more {later.length === 1 ? 'suggestion' : 'suggestions'} after this week</summary>
                <ul className="mochi-list" aria-label="Later suggestions">{later.map(s => <SuggestionRow key={s.key} suggestion={s} onDone={load} />)}</ul></details>}
        </>;
    }

    return (
        <Panel className="mochi-desk-week" title="My study week" icon={CalendarDays} subtitle={`${shortDate(dates[0])} – ${shortDate(dates[6])} · Cairo time`}
            action={<Button size="sm" variant="outline" aria-expanded={showPrefs} onClick={() => setShowPrefs(v => !v)}><Settings2 /> Preferences</Button>}>
            {showPrefs && result && <Preferences initial={result.preferences} onSaved={() => { load(); setShowPrefs(false); }} />}
            <div className="mochi-desk-sheet">
                <div ref={weekRef} className="mochi-desk-week__grid" role="group" aria-label="Study sessions this week">
                    {dates.map((date, i) => {
                        const entries = entriesFor(date);
                        return (
                            <section key={date} className="mochi-desk-day" data-today={date === today} data-past={date < today}
                                aria-label={`${readableDate(date)}${date === today ? ', today' : ''}: ${entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'nothing planned'}`}>
                                <h3 aria-hidden="true">
                                    <span className="mochi-desk-day__name">{SHORT_DAYS[i]}</span>
                                    <span className="mochi-desk-day__date">{Number(date.slice(-2))}</span>
                                    {date === today && <span className="mochi-desk-day__today">Today</span>}
                                </h3>
                                {entries.length > 0 && <ul>
                                    {entries.map(entry => {
                                        const status = statusOf(entry);
                                        const title = entry.kind === 'plan' ? (entry.item.courseCode || courseName(entry.item)) : (entry.item.courseCode || entry.item.goalTitle || 'Study time');
                                        const pressed = selected?.kind === entry.kind && selected.key === entry.key;
                                        const Icon = STATUS_ICON[status.toLowerCase()];
                                        return (
                                            <li key={`${entry.kind}-${entry.key}`}>
                                                <button type="button" className="mochi-desk-event" data-kind={entry.kind} data-status={status.toLowerCase()} aria-pressed={pressed}
                                                    aria-label={`${range(entry.item.startMinute, entry.item.endMinute)}, ${title}, ${status}`}
                                                    onClick={() => setSelected(pressed ? null : { kind: entry.kind, key: entry.key })}>
                                                    <span className="mochi-desk-event__time">{range(entry.item.startMinute, entry.item.endMinute)}{Icon && <Icon aria-hidden="true" />}</span>
                                                    <strong>{title}</strong>
                                                    <small>{entry.item.endMinute - entry.item.startMinute} min</small>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>}
                            </section>
                        );
                    })}
                </div>
                <Legend />
            </div>
            <div className="mochi-desk-week__detail" aria-live="polite">{detail}</div>
        </Panel>
    );
}
