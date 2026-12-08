import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, Clock, Plus } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import AdminDatePicker from '../../components/shared/AdminDatePicker.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CategoryIcon, Confirm, Field, Formation, LinkButton, Panel, State } from './shared.jsx';
import { MyRecruitment } from './MyRecruitment.jsx';
import VillageFacade from './VillageFacade.jsx';
import calendarArt from './calendar.svg';
import { base, formatDate, teamUp, toCairoInput, useTeamUp, errorMessage, discoverPath } from './resources.js';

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
const nextBookableMinute = now => (Math.floor(now / 60000) + 1) * 60000;
const fitsMeeting = (interval, now) => +new Date(interval.end) - Math.max(+new Date(interval.start), nextBookableMinute(now)) >= 60000;
const calendarDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Cairo' });
const minuteOfDay = (value, date) => {
    const parts = Object.fromEntries(calendarDate.formatToParts(new Date(value)).map(part => [part.type, part.value]));
    const localDay = `${parts.year}-${parts.month}-${parts.day}`;
    if (localDay > date) return 1440;
    if (localDay < date) return 0;
    const [hour, minute] = time(value).split(':').map(Number);
    return hour * 60 + minute;
};
const clockLabel = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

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
    const [query, setQuery] = useSearchParams();
    const result = useTeamUp('/teams', refresh);
    const applications = useTeamUp('/applications/me', refresh);
    const invitations = useTeamUp('/invitations/me', refresh);
    const section = ['invitations', 'applications'].includes(query.get('section')) ? query.get('section') : 'teams';
    const reload = () => setRefresh(value => value + 1);
    const tabs = [
        ['teams', 'Teams', result.data?.length],
        ['invitations', 'Received invitations', invitations.data?.filter(item => item.status === 'PENDING').length],
        ['applications', 'My applications', applications.data?.filter(item => item.status === 'PENDING').length],
    ];
    return <Panel className="teamup-my-teams">
        <VillageFacade room="cabin" />
        <header><div className="village-room-sign"><span className="village-eyebrow">{section === 'invitations' ? 'The Christmas Post Office' : 'Winter Cabins'}</span><h2>My Teams</h2><p>Collaborate with your teams and track your recruitment requests.</p></div></header>
        <nav className="teamup-my-teams-tabs" aria-label="My teams sections">
            {tabs.map(([key, label, count]) => <button key={key} type="button" aria-current={section === key ? 'page' : undefined}
                onClick={() => setQuery(previous => { const next = new URLSearchParams(previous); if (key === 'teams') next.delete('section'); else next.set('section', key); return next; })}>
                {label}{Boolean(count) && <span className="teamup-my-teams-count">{count}</span>}
            </button>)}
        </nav>
        {section === 'teams' ? (!result.data ? <State result={result} retry={reload} label="Loading your teams" skeleton="teams" /> : !result.data.length ? <CalendarEmpty title="Make room for your first team">
            <p>Start a team around your own idea or explore projects other students are building. Accepted teams appear here.</p>
            <div className="teamup-actions"><LinkButton to={discoverPath}>Explore projects</LinkButton>
                <LinkButton to={`${base}/projects/new`} variant="default">Create a project</LinkButton></div>
        </CalendarEmpty> : <div className="teamup-membership-list">
            {[false, true].map(owner => {
                const teams = result.data.filter(team => Boolean(team.isOwner) === owner);
                return teams.length > 0 && <section key={String(owner)}>
                    <h3>{owner ? 'Teams you lead' : 'Teams you joined'} <span>{teams.length}</span></h3>
                    {teams.map(team => <Link className="teamup-membership-row" key={team.id}
                        to={`${base}/my-teams/${team.id}?tab=team`} state={{ fromTeams: true }}>
                        <span className="teamup-detail-icon"><CategoryIcon category={team.category} /></span>
                        <div className="teamup-membership-identity"><strong>{team.title}</strong><p>{team.isOwner ? 'Project owner' : 'Team member'}</p>
                            {team.nextMeeting && <p>Next meeting: {team.nextMeeting.title} · {meetingTimes(team.nextMeeting)}</p>}
                            <span className="village-cabin-entry">Enter Cabin · View Team</span></div>
                        <Formation accepted={team.acceptedCount} maximum={team.maxTeamSize} initials={team.memberInitials} />
                        <ChevronRight size={19} aria-hidden="true" />
                    </Link>)}
                </section>;
            })}
        </div>) : <MyRecruitment key={section} section={section} result={section === 'invitations' ? invitations : applications} onDecision={reload} />}
    </Panel>;
}

function WeeklyCalendar({ calendar, selected, onSelect, now }) {
    const days = calendar.days;
    const windows = days.flatMap(day => day.intervals.map(interval => ({
        start: minuteOfDay(interval.start, day.date), end: minuteOfDay(interval.end, day.date),
    })));
    const first = windows.length ? Math.floor(Math.min(...windows.map(item => item.start)) / 120) * 120 : 480;
    const last = windows.length ? Math.min(1440, Math.max(first + 120, Math.ceil(Math.max(...windows.map(item => item.end)) / 120) * 120)) : 1080;
    const rows = Array.from({ length: Math.ceil((last - first) / 120) }, (_, index) => first + index * 120);
    return <div className="teamup-availability-grid-scroll" role="region" aria-label="Weekly team calendar" tabIndex={0}>
        <div className="teamup-availability-grid so-calendar" role="table" aria-label="Common availability by day and time" style={{ "--availability-days": days.length }}>
            <div className="so-calendar-head" role="row"><span role="columnheader">Time</span>{days.map(day => <span key={day.date} role="columnheader">{dayText(day.date)}</span>)}</div>
            {rows.map(start => {
                const end = Math.min(start + 120, last);
                return <div className="so-calendar-row" role="row" key={start}><span className="so-calendar-time" role="rowheader">{clockLabel(start)}–{clockLabel(end)}</span>
                    {days.map(day => {
                        const intervals = day.intervals.filter(item => minuteOfDay(item.start, day.date) < end && minuteOfDay(item.end, day.date) > start);
                        return <div role="cell" className={`so-calendar-cell so-calendar-cell--${day.status === "UNKNOWN" ? "avoid" : intervals.length ? "preferred" : "none"}`} key={day.date} data-status={day.status === 'UNKNOWN' ? 'UNKNOWN' : intervals.length ? 'AVAILABLE' : 'UNAVAILABLE'}>
                            {day.status === 'UNKNOWN' ? <span className="sr-only">{states.UNKNOWN}</span> : !intervals.length ? <span className="sr-only">{states.UNAVAILABLE}</span> : intervals.map(interval => {
                                const exact = `${clockLabel(Math.max(start, minuteOfDay(interval.start, day.date)))}–${clockLabel(Math.min(end, minuteOfDay(interval.end, day.date)))}`;
                                const active = selected?.start === interval.start && selected?.end === interval.end;
                                const bookable = fitsMeeting(interval, now);
                                return onSelect && bookable ? <button type="button" key={interval.start}
                                    aria-label={`Select full window ${meetingTimes(interval)}`} title={`Full window: ${time(interval.start)}–${time(interval.end)}`} aria-pressed={active}
                                    onClick={() => onSelect(interval)}><strong>{exact}</strong><span>Everyone free</span></button>
                                    : <span key={interval.start} className="teamup-availability-range"><strong>{exact}</strong><span>{bookable ? 'Everyone free' : 'Past'}</span></span>;
                            })}
                        </div>;
                    })}
                </div>;
            })}
        </div>
    </div>;
}

function MeetingDetails({ selected, title, setTitle, submit, onClose, busy, error, heading, now, rescheduling, existing }) {
    const [earliest] = useState(() => Math.max(+new Date(selected.start), nextBookableMinute(now)));
    const total = Math.max(1, Math.floor((+new Date(selected.end) - earliest) / 60000));
    const [offset, setOffset] = useState(0);
    const [duration, setDuration] = useState(() => Math.min(30, total));
    const [validation, setValidation] = useState('');
    const length = Math.min(duration, total);
    const startOffset = Math.min(offset, total - length);
    const start = new Date(earliest + startOffset * 60000);
    const end = new Date(+start + length * 60000);
    const presets = [...new Set([15, 30, 45, 60, 90, total])].filter(value => value <= total);
    function changeDuration(value) {
        setDuration(value);
        setOffset(previous => Math.min(previous, total - value));
    }
    function confirm(event) {
        event.preventDefault();
        if (!title.trim() || +start <= Date.now() || end > new Date(selected.end)) {
            setValidation('Enter a title and select a future time within the verified window.');
            return;
        }
        setValidation('');
        submit({ title: title.trim(), start: start.toISOString(), end: end.toISOString() });
    }
    return <form className="teamup-meeting-editor" onSubmit={confirm}>
        <div className="teamup-section-head"><div><h3 ref={heading} tabIndex={-1}>{rescheduling ? 'Reschedule meeting' : 'Schedule meeting'}</h3>
            <p className="teamup-muted">{dayText(toCairoInput(selected.start).slice(0, 10))} · Cairo time</p></div>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button></div>
        {existing && <p className="teamup-muted"><strong>Current time:</strong> {meetingTimes(existing)}</p>}
        <Field label={<>Meeting title <span className="teamup-meeting-required" aria-hidden="true">*</span></>}><input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} disabled={busy} /></Field>
        <div className="teamup-meeting-window">
            <div className="teamup-section-head"><strong>Available window</strong><span>{time(earliest)}–{time(selected.end)}</span></div>
            <div className="teamup-meeting-track" aria-hidden="true"><span style={{left: `${startOffset / total * 100}%`, width: `${length / total * 100}%`}} /></div>
            <div className="teamup-section-head"><strong>{rescheduling && 'New time · '}{time(start)}–{time(end)}</strong><span>{length} min</span></div>
            <label className="teamup-field">Start time<input type="range" min="0" max={total - length} step="1" value={startOffset} aria-valuetext={time(start)} onChange={event => setOffset(Number(event.target.value))} disabled={busy || total === length} /></label>
            <label className="teamup-field">Duration<input type="range" min="1" max={total} step="1" value={length} aria-valuetext={`${length} minutes`} onChange={event => changeDuration(Number(event.target.value))} disabled={busy || total === 1} /></label>
            <div className="teamup-actions" aria-label="Suggested durations">{presets.map(value => <Button key={value} size="sm" variant={length === value ? 'default' : 'outline'} type="button" aria-pressed={length === value} disabled={busy} onClick={() => changeDuration(value)}>{value === total ? 'Full window' : `${value} min`}</Button>)}</div>
        </div>
        {(validation || error || +start <= now) && <p role="alert" className="teamup-error">{validation || error || 'This start time has passed. Adjust the start time or select another window.'}</p>}
        <div className="teamup-actions teamup-meeting-submit"><Button type="submit" disabled={busy || +start <= now}>{busy ? 'Checking availability…' : rescheduling ? 'Save new time' : 'Schedule meeting'}</Button></div>
    </form>;
}

export function AvailabilityPage({ teamId: suppliedId, embedded = false } = {}) {
    const { teamId: routeId } = useParams();
    const teamId = suppliedId ?? routeId;
    const [query] = useSearchParams();
    const meetingId = query.get('meetingId') ?? '';
    const initialDate = query.get('from') ?? '';
    return <AvailabilityWorkflow key={`${teamId}/${meetingId}/${initialDate}`} teamId={teamId} meetingId={meetingId} initialDate={initialDate} embedded={embedded} />;
}

function AvailabilityWorkflow({ teamId, meetingId, initialDate, embedded }) {
    const { state } = useLocation();
    const navigate = useNavigate();
    const [from, setFrom] = useState(initialDate);
    const now = useCalendarClock();
    const [refresh, setRefresh] = useState(0);
    const [selected, setSelected] = useState(null);
    const [draftTitle, setDraftTitle] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = useRef(false);
    const heading = useRef(null);
    const dateInput = useRef(null);
    useEffect(() => {
        heading.current?.focus();
    }, [selected]);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (meetingId) params.set('meetingId', meetingId);
    const path = `/teams/${teamId}`;
    const agenda = embedded ? "?tab=team&section=meetings" : `${base}${path}/meetings`;
    const result = useTeamUp(`${path}/availability?${params}`, refresh);
    const meetings = useTeamUp(meetingId ? `${path}/meetings` : null);
    const calendar = result.data;
    const existing = meetings.data?.meetings.find(item => item.id === meetingId && item.status === 'CONFIRMED');
    const owner = calendar?.isOwner && (!meetingId || Boolean(existing));
    const eligiblePeriods = calendar?.days.flatMap(day => day.intervals).filter(interval => fitsMeeting(interval, now)) ?? [];
    const allUnknown = calendar?.days.every(day => day.status === 'UNKNOWN');
    const checks = calendar ? [
        ['Accepted team membership', calendar.memberCount > 0],
        ['Declared availability', calendar.missingDeclarations === false],
        ['Academic term covers selected dates', calendar.outsideAcademicTerms === false],
        ['Authorized academic schedules', calendar.missingSchedules === false && calendar.outsideAcademicTerms === false],
    ] : [];
    const ready = checks.length > 0 && checks.every(([, passed]) => passed);
    const hasUnknown = calendar?.days.some(day => day.status === 'UNKNOWN');
    const validSelection = selected && eligiblePeriods.some(interval => interval.start === selected.start && interval.end === selected.end);
    function chooseWeek(value) {
        if (pending.current) return;
        setSelected(null);
        setError('');
        if (value === from) setRefresh(previous => previous + 1);
        setFrom(value);
    }
    async function submit(input) {
        if (pending.current || !owner || !validSelection) return;
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            await teamUp(`${path}/meetings${meetingId ? `/${meetingId}` : ''}`, { method: meetingId ? 'patch' : 'post', data: input });
            toast.success(meetingId ? 'Meeting rescheduled.' : 'Meeting scheduled.');
            navigate(agenda, { state, replace: true });
        } catch (issue) {
            const message = errorMessage(issue);
            setError(issue?.response?.status === 409 ? `${message} Select another window or retry.` : message);
        } finally { pending.current = false; setBusy(false); }
    }
    return <div className="teamup-stack teamup-availability-workflow" data-embedded={embedded}>
        {!embedded && <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><h2>Common availability</h2><LinkButton to={agenda} state={state}>View team meetings</LinkButton></div></Panel>}
        {!calendar && (result.error ? <Panel><CalendarEmpty title="We’re almost there!">
            <p role="alert" className="teamup-error">{result.error}</p>
            <div className="teamup-actions"><Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Try again</Button>
                <LinkButton to={embedded ? agenda : `${base}/my-teams`} state={state}>{embedded ? "Back to meetings" : "Return to My Teams"}</LinkButton></div>
        </CalendarEmpty></Panel> : <State result={result} label="Checking common availability" skeleton="availability" />)}
        {result.error && from && <div className="teamup-actions"><Button variant="outline" onClick={() => chooseWeek('')}>Choose the current week</Button></div>}
        {meetingId && <State result={meetings} label="Loading meeting to reschedule" skeleton="reschedule" />}
        {calendar && <Panel className="teamup-availability-panel">
            <div className="teamup-section-head"><div><h3>{dayText(calendar.from)} – {dayText(calendar.to)}, {calendar.to.slice(0, 4)}</h3><p className="teamup-muted">Cairo time · Weekly availability</p></div>
                <div className="teamup-week-nav">
                    <Button variant="outline" aria-label="Previous week" disabled={busy || calendar.from <= calendar.first}
                        onClick={() => chooseWeek([calendar.first, shiftDay(calendar.from, -7)].sort().at(-1))}><ChevronLeft aria-hidden="true" /></Button>
                    <div className="teamup-field"><label htmlFor="teamup-week-date">Week starting</label><AdminDatePicker id="teamup-week-date" ref={dateInput} disabled={busy} min={calendar.first} max={calendar.last ?? undefined} value={calendar.from}
                        onChange={event => { if (event.target.value >= calendar.first && (!calendar.last || event.target.value <= calendar.last)) chooseWeek(event.target.value); }} /></div>
                    <Button variant="outline" aria-label="Next week" disabled={busy || Boolean(calendar.last && calendar.to >= calendar.last)} onClick={() => chooseWeek(shiftDay(calendar.to, 1))}><ChevronRight aria-hidden="true" /></Button>
                </div>
            </div>
            {existing && <aside className="teamup-current-meeting" aria-label="Current meeting time">
                <CalendarDays size={22} aria-hidden="true" />
                <div><strong>Rescheduling: {existing.title}</strong><p>Current time · {meetingTimes(existing)}</p></div>
                <span className="teamup-muted">Select a new time below</span>
            </aside>}
            <details className="teamup-availability-readiness">
                <summary data-ready={ready}>{ready ? <Check size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
                    <strong>{ready ? 'Team availability verified' : 'Availability needs attention'}</strong>
                    <span>{checks.filter(([, passed]) => passed).length} of {checks.length} checks passed</span>
                </summary>
                <ul>{checks.map(([label, passed]) => <li key={label} data-ready={passed}>
                    {passed ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}
                    <span>{label}</span><strong>{passed ? 'Ready' : 'Not confirmed'}</strong>
                </li>)}</ul>
            </details>
            {hasUnknown && <section className="teamup-availability-issues" aria-label="Availability issues">
                <h3>{allUnknown ? 'Availability could not be verified' : 'Some dates need attention'}</h3>
                <p>We need a little more information before we can suggest a meeting time for these dates.</p>
                {calendar.missingDeclarations && <p>At least one accepted member has not declared meeting availability. Ask teammates to complete their weekly availability.</p>}
                {calendar.missingSchedules && <p>TeamUp cannot verify an academic schedule for every member on these dates. Check your university schedule or contact university support if you expect it to be available.</p>}
                {calendar.outsideAcademicTerms && <p>Some selected dates fall outside the academic calendar.</p>}
                <div className="teamup-actions">
                    <Button variant="outline" onClick={() => dateInput.current?.focus()}>Choose another week</Button>
                    {calendar.missingDeclarations && <LinkButton to={`${base}/profile`}>Update my availability</LinkButton>}
                    {allUnknown && <LinkButton to={embedded ? agenda : `${base}/my-teams`} state={state}>{embedded ? "Back to meetings" : "Return to My Teams"}</LinkButton>}
                </div>
            </section>}
            <WeeklyCalendar calendar={calendar} selected={selected} now={now} onSelect={owner && !busy ? interval => { setError(''); setSelected(interval); } : undefined} />
            <ul className="teamup-availability-legend" aria-label="Availability legend">
                {Object.entries(states).map(([status, label]) => <li key={status}><i data-status={status} aria-hidden="true" />{label}</li>)}
            </ul>
            {!eligiblePeriods.length && !allUnknown && <p role="status" className="teamup-muted">
                {calendar.days.some(day => day.intervals.length) ? 'No upcoming meeting times remain this week. Choose another week.'
                    : hasUnknown ? 'No common time could be verified this week.' : 'No common time this week. Choose another week.'}
            </p>}
            {owner && !allUnknown && (validSelection ? <MeetingDetails key={selected.start + selected.end} selected={selected} title={draftTitle ?? existing?.title ?? ''} setTitle={setDraftTitle} submit={submit} onClose={() => { setSelected(null); setError(''); }} busy={busy} error={error} heading={heading} now={now} rescheduling={Boolean(meetingId)} existing={existing} />
                : <p className="teamup-muted">{meetingId ? 'Select an available time in the calendar to reschedule this meeting.' : 'Select an available time in the calendar to schedule a meeting.'}</p>)}
        </Panel>}
    </div>;
}

export function MeetingsPage({ teamId: suppliedId, embedded = false } = {}) {
    const { teamId: routeId } = useParams();
    const teamId = suppliedId ?? routeId;
    const { state } = useLocation();
    const now = useCalendarClock();
    const [refresh, setRefresh] = useState(0);
    const [saving, setSaving] = useState(false);
    const pending = useRef(false);
    const [message, setMessage] = useState('');
    const path = `/teams/${teamId}`;
    const availability = embedded ? "?tab=team&section=availability" : `${base}${path}/availability`;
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
    if (!result.data) return <State result={result} retry={() => setRefresh(refresh + 1)} label="Loading team meetings" skeleton="meetings" />;
    const upcoming = result.data.meetings.filter(meeting => meeting.status === 'CONFIRMED' && +new Date(meeting.end) > now)
        .sort((a, b) => +new Date(a.start) - +new Date(b.start));
    const past = result.data.meetings.filter(meeting => meeting.status === 'CONFIRMED' && !upcoming.includes(meeting));
    const cancelled = result.data.meetings.filter(meeting => meeting.status === 'CANCELLED');
    function meetingCard(meeting, editable, featured = false) {
        return <article className="teamup-meeting" data-featured={featured} key={meeting.id}>
            <div className="teamup-date-tile"><CalendarDays size={18} aria-hidden="true" />{dayText(toCairoInput(meeting.start).slice(0, 10))}<small>{toCairoInput(meeting.start).slice(0, 4)}</small></div>
            <div className="teamup-meeting-identity">{featured && <small className="teamup-next-meeting">Next meeting</small>}<h3>{meeting.title}</h3><p className="teamup-inline"><Clock size={16} aria-hidden="true" />{time(meeting.start)}–{time(meeting.end)} · {Math.round((+new Date(meeting.end) - +new Date(meeting.start)) / 60000)} min</p></div>
            {meeting.status === 'CANCELLED' && <span className="teamup-status" data-status="CANCELLED">Cancelled</span>}
            {editable && result.data.isOwner && <div className="teamup-actions">
                <LinkButton to={`${availability}${embedded ? "&" : "?"}meetingId=${encodeURIComponent(meeting.id)}&from=${toCairoInput(meeting.start).slice(0, 10)}`} state={state}>Reschedule</LinkButton>
                <Confirm title="Cancel this meeting?" button="Cancel meeting" busy={saving}
                    description="The meeting will remain in your team’s history as cancelled." icon={CalendarDays} onConfirm={() => cancel(meeting)}>
                    <div className="action-dialog-context"><h3>{meeting.title}</h3><p>{meetingTimes(meeting)}</p></div>
                </Confirm>
            </div>}
        </article>;
    }
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><div><span className="village-eyebrow">The Fireside Lounge</span><h2>{embedded ? 'Team meetings' : result.data.title ?? 'Team meetings'}</h2><p>Team agenda · Cairo time</p></div>
            <div className="teamup-actions">
                {result.data.isOwner ? <LinkButton to={availability} state={state} variant="default"><Plus aria-hidden="true" /> Schedule a meeting</LinkButton>
                    : !embedded && <LinkButton to={availability} state={state}>View common availability</LinkButton>}</div>
        </div></Panel>
        {message && <p className="teamup-error" role="alert">{message}</p>}
        <Panel className="teamup-meeting-list">
            {upcoming.length > 0 ? <section className="teamup-meeting-group"><h3>Upcoming meetings</h3><div className="teamup-meeting-rows">{upcoming.map((meeting, index) => meetingCard(meeting, true, index === 0))}</div></section>
                : <CalendarEmpty title="No upcoming meetings">
                    <p>{result.data.isOwner ? 'Choose Schedule a meeting above to find a verified time for your team.'
                        : 'Your project owner can schedule the next meeting. You can view the team’s common availability.'}</p>
                </CalendarEmpty>}
            {past.length > 0 && <section className="teamup-meeting-history"><h3>Past meetings</h3><div className="teamup-meeting-rows">{past.map(meeting => meetingCard(meeting, false))}</div></section>}
            {cancelled.length > 0 && <section className="teamup-meeting-history"><h3>Cancelled meetings</h3><div className="teamup-meeting-rows">{cancelled.map(meeting => meetingCard(meeting, false))}</div></section>}
        </Panel>
    </div>;
}
