import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3, BookOpen, CalendarDays, Coffee, CreditCard, Clock, Gamepad2, House, MessageCircle, ShieldAlert } from 'lucide-react';
import { getAcademicHistory } from '../api/advisingStudents.js';
import { getStudentExtraHours } from '../api/studentExtraHours.js';
import { ac } from '../api/advisingConnect.js';
import { mochiWorldApi, formatMinutes } from '../api/mochiWorld.js';
import { displayStatus, displayValue } from '../features/advising-directory/presentation.js';
import { SkeletonRows, SkeletonLine } from '../components/shared/ApprovedSkeletons.jsx';
import { deskRequestTime } from '../features/staff-home/deskPresentation.js';
import StaffNotebook from '../features/staff-home/StaffNotebook.jsx';
import StaffAcademicCalendar from '../features/staff-home/StaffAcademicCalendar.jsx';
import useStaffDesk from '../features/staff-home/useStaffDesk.js';
import '../features/staff-home/staff-home.css';
import './student-home.css';

const connectPath = conversationId => `/student/advising-connect${conversationId ? `?conversation=${encodeURIComponent(conversationId)}` : ''}`;
const extraHoursPath = id => `/student/extra-hours/${encodeURIComponent(id)}`;

// Builds the student's attention list from data they already own; nothing here changes state.
function attentionItems({ conversations, appointments, extraHours }) {
  const items = [];
  for (const c of conversations ?? []) {
    if (c.unreadCount > 0) items.push({ key: `msg-${c.id}`, icon: MessageCircle, title: `${c.unreadCount} new message${c.unreadCount === 1 ? '' : 's'} from your advisor`, detail: c.peerName, at: c.updatedAt, to: connectPath(c.id) });
  }
  const now = Date.now();
  for (const a of appointments ?? []) {
    if (+new Date(a.end) <= now) continue;
    if (a.status === 'pending') items.push({ key: `appt-${a._id}`, icon: CalendarDays, title: 'Appointment request awaiting your advisor', detail: a.advisorName, at: a.start, to: connectPath(a.conversationId) });
    if (a.status === 'confirmed') items.push({ key: `appt-${a._id}`, icon: CalendarDays, title: 'Upcoming advising appointment', detail: a.advisorName, at: a.start, to: connectPath(a.conversationId) });
  }
  for (const r of extraHours ?? []) {
    const courses = r.courses.map(c => c.code).filter(Boolean).join(', ');
    if (r.paymentReviewRequired) items.push({ key: `eh-${r.requestId}`, icon: ShieldAlert, title: 'Extra-hours payment under review', detail: courses, at: r.submittedAt, to: extraHoursPath(r.requestId) });
    else if (r.choiceAvailable && !r.choiceConfirmed) items.push({ key: `eh-${r.requestId}`, icon: CreditCard, title: 'Choose your extra-hours payment timing', detail: courses, at: r.submittedAt, to: `${extraHoursPath(r.requestId)}/payment-choice` });
    else if (r.requestStatus === 'SUBMITTED' && r.coordinatorDecision === 'PENDING') items.push({ key: `eh-${r.requestId}`, icon: Clock, title: 'Extra-hours request awaiting approval', detail: courses, at: r.submittedAt, to: extraHoursPath(r.requestId) });
  }
  return items.sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')));
}


const mochiPath = view => `/student/mochi-world${view ? `?view=${view}` : ''}`;
const mochiPlaces = [['home', 'My room', House], ['planner', 'Planner', CalendarDays], ['cafe', 'Study café', Coffee], ['library', 'Library', BookOpen], ['relax', 'Games', Gamepad2], ['progress', 'Progress', BarChart3]];
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow', timeZone: 'UTC' });

// The single, prominent way into Mochi's World for advising students (it is not in their sidebar).
function MochiWorldCard({ stats, error }) {
  const days = stats?.byDay ?? [];
  const peak = Math.max(1, ...days.map(d => d.minutes));
  return <section className="student-home-mochi" aria-labelledby="mochi-card-title">
    <div className="student-home-mochi-art" aria-hidden="true" />
    <div className="student-home-mochi-body">
      <p className="student-home-mochi-eyebrow">The Winter Study Club</p>
      <h2 id="mochi-card-title">Mochi's World</h2>
      <p>Focus with Mochi, study with classmates in the café and turn notes into study aids.</p>
      <div className="student-home-week" aria-label="Focus time this week">
        {error ? <small>Study time unavailable.</small> : !stats ? <SkeletonLine width="100%" height={64} /> : <>
          <div className="student-home-week-total"><strong>{formatMinutes(stats.weekMinutes)}</strong><small>focus this week · {stats.weekCompletedSessions} sessions</small></div>
          <ol className="student-home-week-bars">{days.map(d => <li key={d.date} title={`${d.date}: ${formatMinutes(d.minutes)}`} aria-label={`${d.date}: ${formatMinutes(d.minutes)}`} data-today={d.date === stats.today || undefined}><span style={{ height: `${Math.max(4, d.minutes / peak * 100)}%` }} /><small>{weekday.format(new Date(`${d.date}T12:00:00Z`))}</small></li>)}</ol>
        </>}
      </div>
      <Link className="student-home-mochi-cta" to={mochiPath()}>Enter Mochi's World <ArrowUpRight size={16} /></Link>
      <nav className="student-home-mochi-places" aria-label="Go straight to a part of Mochi's World">
        {mochiPlaces.map(([view, label, Icon]) => <Link key={view} to={mochiPath(view)}><Icon size={15} aria-hidden="true" />{label}</Link>)}
      </nav>
    </div>
  </section>;
}

function Facts({ profile, error }) {
  if (error) return null;
  if (!profile) return <SkeletonLine width={420} height={20} />;
  const facts = [
    ['GPA', displayValue(profile.gpa)],
    ['Completed', profile.completedHours == null ? displayValue(profile.completedHours) : `${profile.completedHours} Cr`],
    ['Semester', profile.currentSemester == null ? displayValue(profile.currentSemester) : String(profile.currentSemester)],
    ['Standing', displayStatus(profile.academicStanding)],
    ['Advisor', profile.advisor?.fullName || 'Unassigned'],
  ];
  return <dl className="student-home-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export default function StudentHomePage() {
  const desk = useStaffDesk();
  const [term, setTerm] = useState('');
  const [profile, setProfile] = useState(null);
  const [conversations, setConversations] = useState(null);
  const [appointments, setAppointments] = useState(null);
  const [extraHours, setExtraHours] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState({});
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    const fail = key => () => { if (!c.signal.aborted) setError(old => ({ ...old, [key]: true })); };
    getAcademicHistory('me', { signal: c.signal, overview: true }).then(r => { if (!c.signal.aborted) setProfile(r.data); }).catch(fail('profile'));
    getStudentExtraHours({ signal: c.signal }).then(r => { if (!c.signal.aborted) setExtraHours(r.items); }).catch(fail('extraHours'));
    mochiWorldApi.stats().then(r => { if (!c.signal.aborted) setStats(r); }).catch(fail('stats'));
    return () => c.abort();
  }, [retry]);

  // Advisor messages and appointments refresh like the advisor home does.
  useEffect(() => {
    let active = true, running = false;
    const c = new AbortController();
    const refresh = async () => {
      if (running || !active) return;
      running = true;
      try {
        const list = await ac('/conversations', 'get', undefined, { signal: c.signal });
        const perConversation = await Promise.all(list.map(conv => ac(`/conversations/${encodeURIComponent(conv.id)}/appointments`, 'get', undefined, { signal: c.signal })
          .then(rows => rows.map(a => ({ ...a, advisorName: conv.peerName })))));
        if (active) { setConversations(list); setAppointments(perConversation.flat()); setError(old => ({ ...old, connect: false })); }
      } catch { if (active) setError(old => ({ ...old, connect: true })); }
      finally { running = false; }
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { active = false; c.abort(); clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  const loading = (conversations === null && !error.connect) || (extraHours === null && !error.extraHours);
  const items = attentionItems({ conversations, appointments, extraHours });
  // The shared calendar shows confirmed appointments; label them with the advisor's name.
  const calendarAppointments = appointments === null ? (error.connect ? [] : null) : appointments.map(a => ({ ...a, studentName: `With ${a.advisorName}` }));

  return <main className="staff-desk student-home" data-winter-protect-controls>
    <header className="student-home-header">
      <div><h1>Home</h1><time>{new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'full' }).format(new Date())}{term && ` · ${term}`}</time></div>
      <Facts profile={profile} error={error.profile} />
    </header>
    <div className="student-home-grid">
      <MochiWorldCard stats={stats} error={error.stats} />
      <div className="student-home-column">
        <section className="staff-desk-panel student-home-attention" aria-labelledby="attention-title"><div className="staff-desk-heading"><h2 id="attention-title">Needs your attention</h2><Link className="staff-destinations-trigger" to="/student/schedule">My schedule <ArrowUpRight size={15} /></Link></div>
          {(error.connect || error.extraHours) && <p role="alert">Some updates could not be loaded. <button type="button" onClick={() => { setError({}); setRetry(n => n + 1); }}>Retry</button></p>}
          <div className="student-home-scroll">{loading ? <SkeletonRows count={3} label="Loading your updates" /> : items.length ? items.map(({ key, icon: Icon, title, detail, at, to }) => <Link key={key} to={to} className="staff-inbox-row"><span className="staff-inbox-icon"><Icon size={19} /></span><span><strong>{title}</strong>{detail && <small>{detail}</small>}</span><small>{at ? deskRequestTime(at) : ''}</small><ArrowUpRight size={15} /></Link>) : <p className="student-home-empty">You're all caught up.</p>}</div>
        </section>
        <StaffNotebook desk={desk} />
      </div>
      <StaffAcademicCalendar desk={desk} onActiveTerm={setTerm} advisingPath="/student/schedule" swapPath={null} appointments={calendarAppointments} appointmentError={Boolean(error.connect)} appointmentPath={connectPath} />
    </div>
  </main>;
}
