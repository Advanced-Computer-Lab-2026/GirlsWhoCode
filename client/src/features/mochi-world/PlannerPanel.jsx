import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { CalendarDays, Settings2, ChevronLeft, ChevronRight } from 'lucide-react';
import Panel from './Panel.jsx';
import { Input } from '../../components/ui/input.jsx';
import { clockToMinutes, errorMessage, minutesToClock, mochiWorldApi } from '../../api/mochiWorld.js';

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
        <li className="mochi-row flex-wrap justify-between">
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
        </li>
    );
}

export default function PlannerPanel({ refreshKey, courses = [], onStartFromPlan }) {
    const [result, setResult] = useState(null);
    const [plan, setPlan] = useState([]);
    const [showPrefs, setShowPrefs] = useState(false);
    const [section, setSection] = useState('agenda');
    const [selectedDay, setSelectedDay] = useState(null);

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

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const monday = new Date(today + 'T12:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const dates = Array.from({length:7}, (_, i) => { const day = new Date(monday); day.setUTCDate(day.getUTCDate()+i); return day.toISOString().slice(0,10); });
    const activeDay = dates.includes(selectedDay) ? selectedDay : dates.includes(today) ? today : dates[0];
    const entries = plan.filter(item => item.date === activeDay).sort((a,b) => a.startMinute-b.startMinute);
    const suggestions = result?.suggestions ?? [];
    const activeIndex = dates.indexOf(activeDay);
    const nextDate = plan.filter(item => item.date > activeDay && item.date >= today && item.status !== 'COMPLETED').map(item => item.date).sort()[0];
    const upcoming = nextDate ? plan.filter(item => item.date === nextDate && item.status !== 'COMPLETED').sort((a,b) => a.startMinute-b.startMinute) : [];
    const courseName = item => courses.find(c => c.courseOfferingId === item.courseOfferingId || (item.courseCode && c.code === item.courseCode))?.name || item.courseCode || 'General study';
    return <Panel title="My study week" icon={CalendarDays}
        action={<Button size="sm" variant="outline" aria-expanded={showPrefs} onClick={() => setShowPrefs(v => !v)}><Settings2 /> Preferences</Button>}>
        <div className="mochi-plan-v10">
            <nav className="mochi-plan-tabs" aria-label="Planner views">
                <button type="button" aria-pressed={section==='agenda'} onClick={() => setSection('agenda')}>My agenda</button>
                <button type="button" aria-pressed={section==='suggestions'} onClick={() => setSection('suggestions')}>Find time to study ({suggestions.length})</button>
            </nav>
            {showPrefs && result && <Preferences initial={result.preferences} onSaved={() => {load();setShowPrefs(false);}} />}
            {section==='agenda' ? <>
                <div className="mochi-plan-week-heading"><Button type="button" size="sm" variant="outline" disabled={activeIndex === 0} aria-label="Previous day" onClick={() => setSelectedDay(dates[activeIndex-1])}><ChevronLeft /></Button><strong>This week · {readableDate(dates[0])} – {readableDate(dates[6])}</strong><Button type="button" size="sm" variant="outline" disabled={activeIndex === 6} aria-label="Next day" onClick={() => setSelectedDay(dates[activeIndex+1])}><ChevronRight /></Button></div>
                <div className="mochi-plan-calendar" aria-label="Select study day">{dates.map((date,i) => <button type="button" key={date} aria-label={`${readableDate(date)}, ${plan.filter(item=>item.date===date).length} scheduled sessions`} aria-current={date===today?'date':undefined} aria-pressed={date===activeDay} onClick={() => setSelectedDay(date)}><small>{DAYS[i].slice(0,3)}</small><strong>{Number(date.slice(-2))}</strong><span>{plan.filter(item=>item.date===date).length || '·'}</span></button>)}</div>
                <p className="mochi-muted">Numbers indicate scheduled sessions.</p><div className="mochi-plan-day-heading"><h3>{readableDate(activeDay)}</h3><small>{activeDay===today?'Today':activeDay<today?'Past date':''}</small></div>
                <p className="mochi-muted">{entries.filter(item=>item.status!=='COMPLETED').length} planned · {entries.filter(item=>item.status==='COMPLETED').length} completed</p>
                <div className="mochi-plan-page-scroll">
                {entries.length ? <ul className="mochi-list mochi-plan-agenda">{entries.map(item => <li key={item.id} className="mochi-plan-entry">
                    <time>{minutesToClock(item.startMinute)}</time><div><strong>{courses.find(c => c.courseOfferingId === item.courseOfferingId || (item.courseCode && c.code === item.courseCode))?.name || item.courseCode || 'General study'}</strong><p className="mochi-muted">Until {minutesToClock(item.endMinute)} · {item.endMinute-item.startMinute} min{item.courseCode ? ` · ${item.courseCode}` : ''}</p></div>
                    <div className="flex flex-wrap gap-1">{item.status==='COMPLETED' ? <span role="status" className="mochi-muted">Completed</span> : onStartFromPlan && <Button size="sm" variant="outline" onClick={() => onStartFromPlan(item)} aria-label={`Start focus for ${item.date} ${range(item.startMinute,item.endMinute)}`}>Start focus</Button>}{item.status!=='COMPLETED' && <Button size="sm" variant="ghost" onClick={() => remove(item.id)}>Remove</Button>}</div>
                </li>)}</ul> : <div className="grid gap-3 py-2">
                    <div className="flex items-center gap-4 rounded-xl border bg-muted/30 p-3">
                        <img src="/mochi-world/illustrated/cat-sleep-ginger.png" alt="" className="h-16 w-24 shrink-0 object-contain" />
                        <div><p className="font-medium">A little room in your day.</p><p className="mochi-muted">No study sessions planned for this date.</p></div>
                    </div>
                    {upcoming.length > 0 && <section aria-label="Upcoming planned sessions" className="grid gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Coming up · {readableDate(nextDate)}</h4><Button size="sm" variant="outline" onClick={() => setSelectedDay(nextDate)}>View day</Button></div>
                        <ul className="mochi-list">{upcoming.slice(0,3).map(item => <li key={item.id} className="flex items-center gap-3 p-2"><time className="shrink-0 font-medium">{minutesToClock(item.startMinute)}</time><div className="min-w-0"><p className="font-medium">{courseName(item)}</p><p className="mochi-muted">{item.endMinute-item.startMinute} min{item.courseCode ? ` · ${item.courseCode}` : ''}</p></div></li>)}</ul>
                        {upcoming.length > 3 && <p className="mochi-muted">{upcoming.length-3} more on this day</p>}
                    </section>}
                </div>}
                </div>{activeDay !== today && <button className="mochi-plan-today" type="button" onClick={() => {setSelectedDay(today);}}>Return to today</button>}
            </> : <><h3 className="mochi-plan-suggestion-title">Make time for what matters.</h3><p className="mochi-muted">{result?.disclaimer ?? 'Suggestions are based on your timetable and goals.'}</p><div className="mochi-plan-page-scroll">{result?.timetable?.status !== 'available' && result?.timetable && <p className="mochi-muted">Timetable not used: {result.timetable.reason}</p>}{result?.notes?.map(note => <p key={note} className="mochi-muted">{note}</p>)}{suggestions.length ? <ul className="mochi-list" aria-label="Suggestions">{suggestions.map(s => <SuggestionRow key={s.key} suggestion={s} onDone={load}/>)}</ul> : <p className="mochi-muted">No suggestions available right now.</p>}</div></>}
        </div>
    </Panel>;
}
