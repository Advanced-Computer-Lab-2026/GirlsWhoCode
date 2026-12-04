import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Users } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { CategoryArt, Confirm, Field, Formation, LinkButton, Panel, State, SuccessMark } from './shared.jsx';
import { MyRecruitment } from './MyRecruitment.jsx';
import calendarArt from './calendar.svg';
import { base, formatDate, fromCairoInput, teamUp, toCairoInput, useTeamUp, errorMessage } from './resources.js';

const dayLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeLabel = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' });
const dayDate = value => new Date(`${value}T12:00:00Z`);
const time = value => timeLabel.format(new Date(value));
const dayText = value => dayLabel.format(dayDate(value));
const meetingTimes = meeting => `${formatDate(meeting.start)}–${time(meeting.end)} · Cairo`;
const shiftDay = (value, offset) => {
    const date = dayDate(value);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
};
const states = { AVAILABLE: 'Everyone free', UNAVAILABLE: 'No common time', UNKNOWN: 'Availability not confirmed' };
const minuteOfDay = value => {
    const [hour, minute] = time(value).split(':').map(Number);
    return hour * 60 + minute;
};

function useCalendarClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
}

function CalendarEmpty({ title, children }) {
    return <div className="teamup-calendar-empty"><img src={calendarArt} alt="" />
        <div><h3>{title}</h3>{children}</div>
    </div>;
}

export function MyTeamsPage() {
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp('/teams', refresh);
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><h2>Better together.</h2><p>Your teams, shared ideas and upcoming collaboration sessions.</p></Panel>
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading your teams" /> : !result.data.length ? <Panel><CalendarEmpty title="Make room for your first team">
            <p>Start a team around your own idea or explore projects other students are building. Accepted teams appear here.</p>
            <div className="teamup-actions"><LinkButton to={base}>Explore projects</LinkButton>
                <LinkButton to={`${base}/projects/new`} variant="default">Create a project</LinkButton></div>
        </CalendarEmpty></Panel> : <>
            <div className="teamup-plan"><CalendarDays aria-hidden="true" /><div><h3>Plan your next team session</h3><p>Find a time that works for everyone without back-and-forth messages.</p></div></div>
            <div className="teamup-grid">{result.data.map(team => <article className="teamup-panel teamup-card" key={team.id}>
                <CategoryArt category={team.category} />
                <h3>{team.title}</h3>
                <p className="teamup-inline"><Users size={16} aria-hidden="true" />{team.isOwner ? 'Project owner' : 'Team member'}</p>
                <Formation accepted={team.acceptedCount} maximum={team.maxTeamSize} />
                {team.nextMeeting && <div className="teamup-next-meeting"><strong>{team.nextMeeting.title}</strong><p>{meetingTimes(team.nextMeeting)}</p></div>}
                <div className="teamup-actions"><LinkButton to={`${base}/projects/${team.id}?tab=members`}>Team members</LinkButton><LinkButton to={`${base}/teams/${team.id}/availability`}>Find a meeting time</LinkButton>
                    <LinkButton to={`${base}/teams/${team.id}/meetings`}>Team meetings</LinkButton><LinkButton to={`${base}/projects/${team.id}?tab=work`}>Tasks & milestones</LinkButton></div>
            </article>)}</div>
        </>}
        <MyRecruitment onDecision={() => setRefresh(value => value + 1)} />
    </div>;
}

function WeeklyCalendar({ calendar, selected, onSelect, now }) {
    const verified = calendar.days.flatMap(day => day.intervals);
    const firstHour = verified.length ? Math.floor(Math.min(...verified.map(interval => minuteOfDay(interval.start))) / 60) : 8;
    const lastHour = verified.length ? Math.max(firstHour + 1, Math.ceil(Math.max(...verified.map(interval => minuteOfDay(interval.end))) / 60)) : 18;
    const tickCount = Math.min(6, lastHour - firstHour + 1);
    const hours = Array.from({ length: tickCount }, (_, index) => Math.round(firstHour + index * (lastHour - firstHour) / Math.max(1, tickCount - 1)));
    const position = value => ((minuteOfDay(value) / 60 - firstHour) / (lastHour - firstHour)) * 100;
    return <div className="teamup-calendar" role="region" aria-label="Weekly team calendar">
        <div className="teamup-calendar-axis" aria-hidden="true"><span>Day</span>
            <div>{hours.map(hour => <span key={hour} style={{ left: `${(hour - firstHour) / (lastHour - firstHour) * 100}%` }}>{String(hour).padStart(2, '0')}:00</span>)}</div>
        </div>
        {calendar.days.map(day => <article className="teamup-day" key={day.date}>
            <div><h3>{dayText(day.date)}</h3><span className="teamup-status" data-status={day.status}>{states[day.status]}</span></div>
            <div className="teamup-time-lane" data-status={day.status} aria-hidden="true">
                {day.intervals.map(interval => <span key={interval.start} style={{ left: `${position(interval.start)}%`, width: `${position(interval.end) - position(interval.start)}%` }} />)}
            </div>
            {day.intervals.length > 0 && <ul className="teamup-day-times">{day.intervals.map(interval => <li key={interval.start}>
                {onSelect && +new Date(interval.end) > now ? <Button size="sm" variant={selected?.start === interval.start ? 'default' : 'outline'}
                    aria-pressed={selected?.start === interval.start} onClick={() => onSelect(interval)}>{time(interval.start)}–{time(interval.end)}</Button>
                    : <span>{time(interval.start)}–{time(interval.end)}</span>}
            </li>)}</ul>}
        </article>)}
    </div>;
}

function MeetingDetails({ selected, existing, submit, onBack, busy, error, heading }) {
    const [earliest] = useState(() => new Date(Math.max(+new Date(selected.start), (Math.floor(Date.now() / 60000) + 1) * 60000)));
    const [title, setTitle] = useState(existing?.title ?? '');
    const [start, setStart] = useState(toCairoInput(earliest));
    const [duration, setDuration] = useState(() => Math.min(30, Math.floor((+new Date(selected.end) - +earliest) / 60000)));
    const [validation, setValidation] = useState('');
    function confirm(event) {
        event.preventDefault();
        setValidation('');
        try {
            const startAt = fromCairoInput(start);
            const end = new Date(+new Date(startAt) + Number(duration) * 60000);
            if (!title.trim() || !Number.isInteger(Number(duration)) || Number(duration) < 1
                || +new Date(startAt) <= Date.now() || +new Date(startAt) < +new Date(selected.start) || end > new Date(selected.end)) {
                throw new Error('Enter a title and choose a future start and duration within the verified time.');
            }
            submit({ title: title.trim(), start: startAt, end: end.toISOString() });
        } catch (issue) { setValidation(errorMessage(issue)); }
    }
    return <form onSubmit={confirm}>
        <h3 ref={heading} tabIndex={-1}>Meeting details</h3><p className="teamup-inline"><Clock size={16} aria-hidden="true" />Verified period {meetingTimes(selected)}</p>
        <div className="teamup-fields">
            <Field label="Meeting title"><input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></Field>
            <Field label="Starts (Cairo time)"><input type="datetime-local" required min={toCairoInput(earliest)} max={toCairoInput(selected.end)}
                value={start} onChange={event => setStart(event.target.value)} /></Field>
            <Field label="Duration (minutes)"><input type="number" min="1" step="1" required value={duration} onChange={event => setDuration(event.target.value)} /></Field>
        </div>
        {(validation || error) && <p role="alert" className="teamup-error">{validation || error}</p>}
        <div className="teamup-actions"><Button type="button" variant="outline" onClick={onBack} disabled={busy}>Back to available times</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Checking availability…' : 'Confirm meeting'}</Button></div>
    </form>;
}

export function AvailabilityPage() {
    const { teamId } = useParams();
    const [query] = useSearchParams();
    const meetingId = query.get('meetingId') ?? '';
    const initialDate = query.get('from') ?? '';
    return <AvailabilityWorkflow key={`${teamId}/${meetingId}/${initialDate}`} teamId={teamId} meetingId={meetingId} initialDate={initialDate} />;
}

function AvailabilityWorkflow({ teamId, meetingId, initialDate }) {
    const [from, setFrom] = useState(initialDate);
    const now = useCalendarClock();
    const [refresh, setRefresh] = useState(0);
    const [selected, setSelected] = useState(null);
    const [step, setStep] = useState(1);
    const [confirmed, setConfirmed] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = useRef(false);
    const heading = useRef(null);
    useEffect(() => {
        if (step > 1) heading.current?.focus();
    }, [step]);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (meetingId) params.set('meetingId', meetingId);
    const path = `/teams/${teamId}`;
    const agenda = `${base}${path}/meetings`;
    const result = useTeamUp(`${path}/availability?${params}`, refresh);
    const meetings = useTeamUp(meetingId ? `${path}/meetings` : null);
    const calendar = result.data;
    const existing = meetings.data?.meetings.find(item => item.id === meetingId && item.status === 'CONFIRMED');
    const owner = calendar?.isOwner && (!meetingId || Boolean(existing));
    const eligiblePeriods = calendar?.days.flatMap(day => day.intervals).filter(interval => +new Date(interval.end) > now) ?? [];
    function chooseWeek(value) {
        setSelected(null);
        setFrom(value);
    }
    function back() {
        setStep(1);
        setSelected(null);
        setError('');
        setRefresh(value => value + 1);
    }
    async function submit(input) {
        if (pending.current || !owner) return;
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            const meeting = await teamUp(`${path}/meetings${meetingId ? `/${meetingId}` : ''}`, { method: meetingId ? 'patch' : 'post', data: input });
            setConfirmed(meeting);
            setStep(3);
        } catch (issue) { setError(errorMessage(issue)); }
        finally { pending.current = false; setBusy(false); }
    }
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><div>
            <h2>{calendar?.title ?? 'Common availability'}</h2>
            <p>TeamUp compares your team's declared availability and authorized academic schedules to suggest meeting times that work for everyone.</p>
            {calendar && <p>Cairo time · {calendar.memberCount} accepted {calendar.memberCount === 1 ? 'member' : 'members'}</p>}
        </div><LinkButton to={agenda}>Team meetings</LinkButton></div></Panel>
        {owner && <ol className="teamup-milestones teamup-meeting-steps" aria-label="Meeting scheduling progress">
            {['Find a time', 'Meeting details', 'Confirmation'].map((label, index) =>
                <li key={label} aria-current={step === index + 1 ? 'step' : undefined} data-step={step === index + 1 ? 'current' : step > index + 1 ? 'completed' : 'pending'}>
                    <span>{index + 1}</span><strong>{label}</strong></li>)}
        </ol>}
        {!calendar && <State result={result} retry={() => setRefresh(value => value + 1)} label="Checking common availability" />}
        {result.error && from && <div className="teamup-actions"><Button variant="outline" onClick={() => chooseWeek('')}>Use the project’s default week</Button></div>}
        {meetingId && <State result={meetings} label="Loading meeting to reschedule" />}
        {calendar && step === 1 && <Panel>
            <div className="teamup-section-head"><div><h3>Find a time</h3><p>{dayText(calendar.from)} – {dayText(calendar.to)}, {calendar.to.slice(0, 4)}</p></div>
                <div className="teamup-week-nav">
                    <Button variant="outline" aria-label="Previous week" disabled={calendar.from <= calendar.first}
                        onClick={() => chooseWeek([calendar.first, shiftDay(calendar.from, -7)].sort().at(-1))}><ChevronLeft aria-hidden="true" /></Button>
                    <Field label="Week starting"><input type="date" min={calendar.first} max={calendar.last} value={calendar.from}
                        onChange={event => { if (event.target.value >= calendar.first && event.target.value <= calendar.last) chooseWeek(event.target.value); }} /></Field>
                    <Button variant="outline" aria-label="Next week" disabled={calendar.to >= calendar.last} onClick={() => chooseWeek(shiftDay(calendar.to, 1))}><ChevronRight aria-hidden="true" /></Button>
                </div>
            </div>
            <p className="teamup-muted">Calendar dates follow the project term ({calendar.first} to {calendar.last}).</p>
            <ul className="teamup-calendar-legend" aria-label="Availability legend">
                {Object.entries(states).map(([status, label]) => <li key={status}><span className="teamup-status" data-status={status}>{label}</span></li>)}
            </ul>
            {calendar.days.some(day => day.status === 'UNKNOWN') && <CalendarEmpty title="We need a little more information.">
                <p>{calendar.missingDeclarations && 'At least one member has not declared meeting availability. '}
                    {calendar.missingSchedules && 'TeamUp cannot verify an academic schedule for every member in this term. '}
                    {!calendar.missingDeclarations && !calendar.missingSchedules && 'TeamUp could not verify common availability for the selected dates.'}</p>
                {calendar.missingDeclarations && <div className="teamup-actions"><LinkButton to={`${base}/profile`}>Update my availability</LinkButton>
                    <span className="teamup-muted">Ask teammates to check their availability too.</span></div>}
            </CalendarEmpty>}
            <WeeklyCalendar calendar={calendar} selected={selected} now={now} onSelect={owner ? setSelected : undefined} />
            {calendar.days.every(day => day.status === 'UNAVAILABLE') && <p role="status">No common time this week. Choose another week within the project term.</p>}
            {eligiblePeriods.length > 0 && <div className="teamup-suggestions"><h3>Suggested meeting times</h3>
                <ul>{eligiblePeriods.slice(0, 4).map(interval => <li key={interval.start}>{owner
                    ? <Button size="sm" variant="outline" aria-pressed={selected?.start === interval.start} onClick={() => setSelected(interval)}>{meetingTimes(interval)}</Button>
                    : meetingTimes(interval)}</li>)}</ul></div>}
            {owner && <div className="teamup-actions"><Button disabled={!selected} onClick={() => setStep(2)}>Continue to meeting details</Button>
                {selected && <span role="status">Selected: {meetingTimes(selected)}</span>}</div>}
        </Panel>}
        {calendar && step === 2 && owner && <Panel><MeetingDetails existing={existing} selected={selected} submit={submit} onBack={back} busy={busy} error={error} heading={heading} /></Panel>}
        {confirmed && step === 3 && <Panel className="teamup-meeting-success">
            <SuccessMark /><h3 ref={heading} tabIndex={-1}>{meetingId ? 'Meeting rescheduled!' : 'Meeting scheduled!'}</h3>
            <p><strong>{confirmed.title}</strong></p><p>{meetingTimes(confirmed)}</p>
            <LinkButton to={agenda} variant="default">View team meetings</LinkButton>
        </Panel>}
    </div>;
}

export function MeetingsPage() {
    const { teamId } = useParams();
    const now = useCalendarClock();
    const [refresh, setRefresh] = useState(0);
    const [saving, setSaving] = useState(false);
    const pending = useRef(false);
    const [message, setMessage] = useState('');
    const path = `/teams/${teamId}`;
    const availability = `${base}${path}/availability`;
    const result = useTeamUp(`${path}/meetings`, refresh);
    async function cancel(meeting) {
        if (pending.current) return;
        pending.current = true;
        setMessage('');
        setSaving(true);
        try {
            await teamUp(`${path}/meetings/${meeting.id}/cancel`, { method: 'post' });
            toast.success('Meeting cancelled.');
            setRefresh(value => value + 1);
        } catch (error) { setMessage(errorMessage(error)); }
        finally { pending.current = false; setSaving(false); }
    }
    if (!result.data) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading team meetings" />;
    const upcoming = result.data.meetings.filter(meeting => meeting.status === 'CONFIRMED' && +new Date(meeting.end) > now)
        .sort((a, b) => +new Date(a.start) - +new Date(b.start));
    const past = result.data.meetings.filter(meeting => meeting.status === 'CONFIRMED' && !upcoming.includes(meeting));
    const cancelled = result.data.meetings.filter(meeting => meeting.status === 'CANCELLED');
    function meetingCard(meeting, editable, featured = false) {
        return <article className="teamup-meeting" data-featured={featured} key={meeting.id}>
            <div className="teamup-date-tile" aria-hidden="true"><CalendarDays size={18} />{dayText(toCairoInput(meeting.start).slice(0, 10))}</div>
            <div><h3>{meeting.title}</h3><p className="teamup-inline"><Clock size={16} aria-hidden="true" />{meetingTimes(meeting)}</p></div>
            <span className="teamup-status" data-status={meeting.status}>{meeting.status.toLowerCase()}</span>
            {editable && result.data.isOwner && <div className="teamup-actions">
                <LinkButton to={`${availability}?meetingId=${encodeURIComponent(meeting.id)}&from=${toCairoInput(meeting.start).slice(0, 10)}`}>Reschedule</LinkButton>
                <Confirm title="Cancel this meeting?" button="Cancel meeting" busy={saving}
                    description="The meeting will remain in your team’s history as cancelled." onConfirm={() => cancel(meeting)} />
            </div>}
        </article>;
    }
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><div><h2>{result.data.title ?? 'Team meetings'}</h2><p>Team agenda · Cairo time</p></div>
            <div className="teamup-actions"><LinkButton to={availability}>Find available times</LinkButton>
                {result.data.isOwner && <LinkButton to={availability} variant="default"><CalendarDays aria-hidden="true" /> Schedule a meeting</LinkButton>}</div>
        </div></Panel>
        {message && <p className="teamup-error" role="alert">{message}</p>}
        <Panel className="teamup-meeting-list">
            {upcoming.length > 0 ? <><h3>Next upcoming meeting</h3>{meetingCard(upcoming[0], true, true)}
                {upcoming.length > 1 && <><h3>Upcoming meetings</h3>{upcoming.slice(1).map(meeting => meetingCard(meeting, true))}</>}</>
                : <CalendarEmpty title="No upcoming meetings"><p>Find verified common time for your next team session.</p>
                    <LinkButton to={availability}>Find available times</LinkButton></CalendarEmpty>}
            {past.length > 0 && <section className="teamup-meeting-history"><h3>Past meetings</h3>{past.map(meeting => meetingCard(meeting, false))}</section>}
            {cancelled.length > 0 && <section className="teamup-meeting-history"><h3>Cancelled meetings</h3>{cancelled.map(meeting => meetingCard(meeting, false))}</section>}
        </Panel>
    </div>;
}
