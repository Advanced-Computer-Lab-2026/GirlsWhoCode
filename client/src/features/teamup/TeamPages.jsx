import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, Clock, Plus } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { CategoryIcon, Confirm, Field, Formation, LinkButton, Panel, State, SuccessMark } from './shared.jsx';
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
const nextBookableMinute = now => (Math.floor(now / 60000) + 1) * 60000;
const fitsMeeting = (interval, now) => +new Date(interval.end) - Math.max(+new Date(interval.start), nextBookableMinute(now)) >= 60000;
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
        <header><h2>My teams</h2><p>Collaborate with your teams and track your recruitment requests.</p></header>
        <nav className="teamup-my-teams-tabs" aria-label="My teams sections">
            {tabs.map(([key, label, count]) => <button key={key} type="button" aria-current={section === key ? 'page' : undefined}
                onClick={() => setQuery(previous => { const next = new URLSearchParams(previous); if (key === 'teams') next.delete('section'); else next.set('section', key); return next; })}>
                {label}{Boolean(count) && <span className="teamup-my-teams-count">{count}</span>}
            </button>)}
        </nav>
        {section === 'teams' ? (!result.data ? <State result={result} retry={reload} label="Loading your teams" /> : !result.data.length ? <CalendarEmpty title="Make room for your first team">
            <p>Start a team around your own idea or explore projects other students are building. Accepted teams appear here.</p>
            <div className="teamup-actions"><LinkButton to={base}>Explore projects</LinkButton>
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
                            {team.nextMeeting && <p>Next meeting: {team.nextMeeting.title} · {meetingTimes(team.nextMeeting)}</p>}</div>
                        <Formation accepted={team.acceptedCount} maximum={team.maxTeamSize} initials={team.memberInitials} />
                        <ChevronRight size={19} aria-hidden="true" />
                    </Link>)}
                </section>;
            })}
        </div>) : <MyRecruitment key={section} section={section} result={section === 'invitations' ? invitations : applications} onDecision={reload} />}
    </Panel>;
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
            <div className="teamup-time-lane" data-status={day.status}>
                {day.intervals.map(interval => {
                    const style = { left: `${position(interval.start)}%`, width: `${position(interval.end) - position(interval.start)}%` };
                    return onSelect && fitsMeeting(interval, now)
                        ? <button type="button" key={interval.start} style={style} aria-label={`Select ${meetingTimes(interval)}`}
                            aria-pressed={selected?.start === interval.start} onClick={() => onSelect(interval)} />
                        : <span key={interval.start} style={style} aria-hidden="true" />;
                })}
            </div>
            {day.intervals.length > 0 && <ul className="teamup-day-times">{day.intervals.map(interval => <li key={interval.start}>
                {onSelect && fitsMeeting(interval, now) ? <Button size="sm" variant={selected?.start === interval.start ? 'default' : 'outline'}
                    aria-pressed={selected?.start === interval.start} onClick={() => onSelect(interval)}>{time(interval.start)}–{time(interval.end)}</Button>
                    : <span>{time(interval.start)}–{time(interval.end)}</span>}
            </li>)}</ul>}
        </article>)}
    </div>;
}

function MeetingDetails({ selected, draft, title, setTitle, submit, onBack, busy, error, heading }) {
    const [earliest] = useState(() => new Date(Math.max(+new Date(selected.start), nextBookableMinute(Date.now()))));
    const [start, setStart] = useState(() => {
        const earliestInput = toCairoInput(earliest);
        return draft?.windowStart === selected.start && draft.start >= earliestInput && draft.start < toCairoInput(selected.end)
            ? draft.start : earliestInput;
    });
    const [duration, setDuration] = useState(() => Math.min(Number(draft?.duration) || 30,
        Math.floor((+new Date(selected.end) - +earliest) / 60000)));
    const changeTime = () => onBack({ windowStart: selected.start, start, duration });
    const [validation, setValidation] = useState('');
    let startsAt;
    try { startsAt = fromCairoInput(start); } catch { /* A partially entered date has no preview. */ }
    const minutes = startsAt ? Math.floor((+new Date(selected.end) - +new Date(startsAt)) / 60000) : 0;
    const endAt = startsAt && Number(duration) > 0 && Number(duration) <= minutes
        ? new Date(+new Date(startsAt) + Number(duration) * 60000) : null;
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
        <h3 ref={heading} tabIndex={-1}>Make it a meeting</h3><p className="teamup-inline"><Clock size={16} aria-hidden="true" />Verified period · {meetingTimes(selected)} <Button variant="ghost" type="button" onClick={changeTime} disabled={busy}>Change</Button></p>
        <div className="teamup-fields">
            <Field label="Meeting title"><input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></Field>
            <Field label="Starts (Cairo time)"><input type="datetime-local" required min={toCairoInput(earliest)} max={toCairoInput(selected.end)}
                value={start} onChange={event => setStart(event.target.value)} /></Field>
            <Field label="Duration (minutes)"><input type="number" min="1" max={Math.max(1, minutes)} step="1" required value={duration} onChange={event => setDuration(event.target.value)} /></Field>
        </div>
        <div className="teamup-actions" aria-label="Suggested durations">{[[30, '30 minutes'], [60, '1 hour'], [90, '1.5 hours']]
            .filter(([length]) => length <= minutes).map(([length, label]) => <Button key={length} size="sm" variant="outline" type="button"
                aria-pressed={Number(duration) === length} onClick={() => setDuration(length)}>{label}</Button>)}</div>
        {endAt && <p role="status">{meetingTimes({ start: startsAt, end: endAt })}</p>}
        {(validation || error) && <p role="alert" className="teamup-error">{validation || error}</p>}
        <div className="teamup-actions"><Button type="button" variant="outline" onClick={changeTime} disabled={busy}>Back to available times</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Checking availability…' : 'Confirm meeting'}</Button></div>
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
    const [from, setFrom] = useState(initialDate);
    const now = useCalendarClock();
    const [refresh, setRefresh] = useState(0);
    const [selected, setSelected] = useState(null);
    const [step, setStep] = useState(1);
    const [draftTitle, setDraftTitle] = useState(null);
    const [draftTiming, setDraftTiming] = useState(null);
    const [confirmed, setConfirmed] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = useRef(false);
    const heading = useRef(null);
    const dateInput = useRef(null);
    useEffect(() => {
        heading.current?.focus();
    }, [step]);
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
    const hasUnknown = calendar?.days.some(day => day.status === 'UNKNOWN');
    const validSelection = selected && eligiblePeriods.some(interval => interval.start === selected.start && interval.end === selected.end);
    function chooseWeek(value) {
        setSelected(null);
        if (value === from) setRefresh(previous => previous + 1);
        setFrom(value);
    }
    function back(draft) {
        setDraftTiming(draft);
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
        } catch (issue) {
            const message = errorMessage(issue);
            setError(issue?.response?.status === 409 ? `${message} Choose Change to check for another time.` : message);
        } finally { pending.current = false; setBusy(false); }
    }
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><div>
            <h2>{calendar?.isOwner === false ? 'Common availability' : 'Let’s plan your next meeting'}</h2>
            <p>TeamUp compares your team's declared availability and authorized academic schedules to suggest meeting times that work for everyone.</p>
            {calendar && <p>{calendar.title} · Cairo time · {calendar.memberCount} accepted {calendar.memberCount === 1 ? 'member' : 'members'}</p>}
        </div>{step !== 3 && <LinkButton to={agenda} state={state}>View team meetings</LinkButton>}</div></Panel>
        {owner && <ol className="teamup-milestones teamup-meeting-steps" aria-label="Meeting scheduling progress">
            {['Find a time', 'Meeting details', 'Confirmation'].map((label, index) =>
                <li key={label} aria-current={step === index + 1 ? 'step' : undefined} data-step={step === index + 1 ? 'current' : step > index + 1 ? 'completed' : 'pending'}>
                    <span>{step > index + 1 ? <Check size={16} aria-hidden="true" /> : index + 1}</span><strong>{label}</strong></li>)}
        </ol>}
        {!calendar && (result.error ? <Panel><CalendarEmpty title="We’re almost there!">
            <p role="alert" className="teamup-error">{result.error}</p>
            <div className="teamup-actions"><Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Try again</Button>
                <LinkButton to={embedded ? agenda : `${base}/my-teams`} state={state}>{embedded ? "Back to meetings" : "Return to My Teams"}</LinkButton></div>
        </CalendarEmpty></Panel> : <State result={result} label="Checking common availability" />)}
        {result.error && from && <div className="teamup-actions"><Button variant="outline" onClick={() => chooseWeek('')}>Choose the current week</Button></div>}
        {meetingId && <State result={meetings} label="Loading meeting to reschedule" />}
        {calendar && step === 1 && <Panel>
            <div className="teamup-section-head"><div><h3 ref={heading} tabIndex={-1}>Find a time that works for everyone</h3><p>{dayText(calendar.from)} – {dayText(calendar.to)}, {calendar.to.slice(0, 4)}</p></div>
                <div className="teamup-week-nav">
                    <Button variant="outline" aria-label="Previous week" disabled={calendar.from <= calendar.first}
                        onClick={() => chooseWeek([calendar.first, shiftDay(calendar.from, -7)].sort().at(-1))}><ChevronLeft aria-hidden="true" /></Button>
                    <Field label="Week starting"><input ref={dateInput} type="date" min={calendar.first} max={calendar.last ?? undefined} value={calendar.from}
                        onChange={event => { if (event.target.value >= calendar.first && (!calendar.last || event.target.value <= calendar.last)) chooseWeek(event.target.value); }} /></Field>
                    <Button variant="outline" aria-label="Next week" disabled={Boolean(calendar.last && calendar.to >= calendar.last)} onClick={() => chooseWeek(shiftDay(calendar.to, 1))}><ChevronRight aria-hidden="true" /></Button>
                </div>
            </div>
            <section className="teamup-readiness" aria-labelledby="teamup-readiness">
                <h3 id="teamup-readiness">Is your team ready?</h3>
                <ul>{[
                    ['Accepted team membership', calendar.memberCount > 0, 'Not confirmed'],
                    ['Declared availability', calendar.missingDeclarations === false, 'Needs attention'],
                    ['Academic term covers selected dates', calendar.outsideAcademicTerms === false, 'Not confirmed'],
                    ['Authorized academic schedules', calendar.missingSchedules === false && calendar.outsideAcademicTerms === false, 'Not confirmed'],
                ].map(([label, ready, unresolved]) => <li key={label} data-ready={ready}>
                    {ready ? <Check size={17} aria-hidden="true" /> : <CircleAlert size={17} aria-hidden="true" />}
                    <span>{label}</span><strong>{ready ? 'Ready' : unresolved}</strong>
                </li>)}</ul>
            </section>
            {hasUnknown && <CalendarEmpty title={allUnknown ? 'We’re almost there!' : 'Some dates need attention'}>
                <p>We need a little more information before we can suggest a meeting time for these dates.</p>
                {calendar.missingDeclarations && <p>At least one accepted member has not declared meeting availability. Ask teammates to complete their weekly availability.</p>}
                {calendar.missingSchedules && <p>TeamUp cannot verify an academic schedule for every member on these dates. Check your university schedule or contact university support if you expect it to be available.</p>}
                {calendar.outsideAcademicTerms && <p>Some selected dates fall outside the academic calendar.</p>}
                <div className="teamup-actions">
                    <Button variant="outline" onClick={() => dateInput.current?.focus()}>Choose another week</Button>
                    {calendar.missingDeclarations && <LinkButton to={`${base}/profile`}>Update my availability</LinkButton>}
                    {allUnknown && <LinkButton to={embedded ? agenda : `${base}/my-teams`} state={state}>{embedded ? "Back to meetings" : "Return to My Teams"}</LinkButton>}
                </div>
            </CalendarEmpty>}
            {!allUnknown && <>
                <ul className="teamup-calendar-legend" aria-label="Availability legend">
                    {Object.entries(states).map(([status, label]) => <li key={status}><span className="teamup-status" data-status={status}>{label}</span></li>)}
                </ul>
                <WeeklyCalendar calendar={calendar} selected={selected} now={now} onSelect={owner ? setSelected : undefined} />
                {!eligiblePeriods.length && <div className="teamup-actions">
                    <p role="status">{hasUnknown ? 'No common time could be verified this week.' : 'No common time this week. The team’s verified schedules and declared hours have no remaining overlap.'}</p>
                    <Button variant="outline" onClick={() => dateInput.current?.focus()}>Choose another week</Button>
                </div>}
            </>}
            {eligiblePeriods.length > 0 && <div className="teamup-suggestions"><h3>Suggested meeting times</h3>
                <ul>{eligiblePeriods.map(interval => <li key={interval.start}>{owner
                    ? <Button size="sm" variant="outline" aria-pressed={selected?.start === interval.start} onClick={() => setSelected(interval)}>{meetingTimes(interval)} · {Math.floor((+new Date(interval.end) - Math.max(nextBookableMinute(now), +new Date(interval.start))) / 60000)} min</Button>
                    : meetingTimes(interval)}</li>)}</ul></div>}
            {owner && !allUnknown && <div className="teamup-actions"><Button disabled={!validSelection} onClick={() => setStep(2)}>Continue to meeting details</Button>
                {selected && <span role="status">Selected: {meetingTimes(selected)}</span>}</div>}
        </Panel>}
        {calendar && step === 2 && owner && <Panel><MeetingDetails title={draftTitle ?? existing?.title ?? ''} setTitle={setDraftTitle} draft={draftTiming} selected={selected} submit={submit} onBack={back} busy={busy} error={error} heading={heading} /></Panel>}
        {confirmed && step === 3 && <Panel className="teamup-meeting-success">
            <SuccessMark /><h3 ref={heading} tabIndex={-1}>{meetingId ? 'Meeting rescheduled!' : 'Meeting scheduled!'}</h3>
            <p>Your next great team session is on the calendar.</p><p><strong>{confirmed.title}</strong></p><p>{meetingTimes(confirmed)}</p>
            <LinkButton to={agenda} state={state} variant="default">View team meetings</LinkButton>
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
                <LinkButton to={`${availability}${embedded ? "&" : "?"}meetingId=${encodeURIComponent(meeting.id)}&from=${toCairoInput(meeting.start).slice(0, 10)}`} state={state}>Reschedule</LinkButton>
                <Confirm title="Cancel this meeting?" button="Cancel meeting" busy={saving}
                    description="The meeting will remain in your team’s history as cancelled." onConfirm={() => cancel(meeting)} />
            </div>}
        </article>;
    }
    return <div className="teamup-stack">
        <Panel className="teamup-workspace-heading"><div className="teamup-section-head"><div><h2>{embedded ? 'Team meetings' : result.data.title ?? 'Team meetings'}</h2><p>Team agenda · Cairo time</p></div>
            <div className="teamup-actions">
                {result.data.isOwner ? <LinkButton to={availability} state={state} variant="default"><Plus aria-hidden="true" /> Schedule a meeting</LinkButton>
                    : <LinkButton to={availability} state={state}>View common availability</LinkButton>}</div>
        </div></Panel>
        {message && <p className="teamup-error" role="alert">{message}</p>}
        <Panel className="teamup-meeting-list">
            {upcoming.length > 0 ? <><h3>Next upcoming meeting</h3>{meetingCard(upcoming[0], true, true)}
                {upcoming.length > 1 && <><h3>Upcoming meetings</h3>{upcoming.slice(1).map(meeting => meetingCard(meeting, true))}</>}</>
                : <CalendarEmpty title="No upcoming meetings">
                    <p>{result.data.isOwner ? 'Choose Schedule a meeting above to find a verified time for your team.'
                        : 'Your project owner can schedule the next meeting. You can view the team’s common availability.'}</p>
                </CalendarEmpty>}
            {past.length > 0 && <section className="teamup-meeting-history"><h3>Past meetings</h3>{past.map(meeting => meetingCard(meeting, false))}</section>}
            {cancelled.length > 0 && <section className="teamup-meeting-history"><h3>Cancelled meetings</h3>{cancelled.map(meeting => meetingCard(meeting, false))}</section>}
        </Panel>
    </div>;
}
