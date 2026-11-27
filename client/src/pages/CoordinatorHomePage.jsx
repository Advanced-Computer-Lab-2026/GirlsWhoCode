import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, ClipboardList, Clock, CalendarDays, GraduationCap, FileMinus } from 'lucide-react';
import { deskRequestTime, uniquePendingRequests } from '../features/staff-home/deskPresentation.js';
import { getPendingWork } from '../api/pendingWork.js';
import { getStudentDirectoryOptions } from '../api/students.js';
import { pendingRequestPath } from '../features/student-management/coordinatorNavigation.js';
import { orderWorkloadGroups } from '../features/student-management/pendingWorkPresentation.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { SkeletonRows, SkeletonLine } from '../components/shared/ApprovedSkeletons.jsx';
import StaffNotebook from '../features/staff-home/StaffNotebook.jsx';
import useStaffDesk from '../features/staff-home/useStaffDesk.js';
import StaffAcademicCalendar from '../features/staff-home/StaffAcademicCalendar.jsx';
import '../features/staff-home/staff-home.css';

const labels = { extra_hours: 'Extra hours', group_swap: 'Group swaps', slot_change: 'Slot changes', mandatory_course_removal: 'Mandatory removal', exit_exam: 'Exit exams', NORMAL: 'Normal students', ADVISING: 'Advising students', unassigned: 'Unassigned' };
const requestPages = {
  extra_hours: '/coordinator/extra-hours',
  slot_change: '/coordinator/slot-change-requests',
  mandatory_course_removal: '/coordinator/mandatory-course-removals',
  exit_exam: '/coordinator/exit-exams',
  group_swap: '/coordinator/students?studentType=NORMAL',
};
function RequestDestinations({ requests, label, advisorId, studentType, upward = false }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const counts = new Map();
  for (const r of requests) if (requestPages[r.requestType]) counts.set(r.requestType, (counts.get(r.requestType) ?? 0) + 1);
  const destinations = [...counts].map(([type, count]) => {
    const url = new URL(requestPages[type], 'https://portal.invalid');
    if (type === 'extra_hours' && advisorId && advisorId !== 'unassigned') url.searchParams.set('advisorId', advisorId);
    if (type === 'group_swap') {
      if (studentType) url.searchParams.set('studentType', studentType);
      if (advisorId && advisorId !== 'unassigned') url.searchParams.set('advisorId', advisorId);
    }
    return { type, count, to: url.pathname + url.search };
  });
  return <div className={`staff-destinations${upward ? ' staff-destinations-up' : ''}`} ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
    <button ref={trigger} type="button" className="staff-destinations-trigger" aria-expanded={open} disabled={!destinations.length} onClick={()=>setOpen(v=>!v)}>{label}<ChevronDown size={15}/></button>
    {open && <div className="staff-destinations-popup" role="group" aria-label="Existing request pages">
      <strong>Open request management</strong>
      {destinations.map(({type,count,to})=><Link key={type} to={to} onClick={()=>setOpen(false)}><span>{type==='group_swap'?'Student schedules':labels[type]}<small>{count} {type==='group_swap'?'swap requests':'matching requests'} in overview</small></span><ArrowUpRight size={15}/></Link>)}
      <small>Use the destination's existing filters to narrow results.</small>
    </div>}
  </div>;
}
function attentionDestination(request, student) {
  const path = pendingRequestPath(request, student.id, '/coordinator/home');
  if (!path) return null;
  if (['mandatory_course_removal', 'exit_exam'].includes(request.requestType) && student.studentNumber) {
    const url = new URL(path, 'https://portal.invalid');
    url.searchParams.set('search', student.studentNumber);
    return url.pathname + url.search;
  }
  return path;
}

function groupRequests(students, coordinatorOnly) {
  const groups = {byRequestType: new Map(), byStudentType: new Map(), byAdvisor: new Map()};
  const seen = new Set();
  for (const { student, ...request } of uniquePendingRequests(students)) {
    if (!request.isPending || (coordinatorOnly && request.requestType === 'group_swap')) continue;
    const identity = `${request.requestType}:${request.id}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    for (const [dimension, key] of Object.entries({byRequestType:request.requestType,byStudentType:student.studentType,byAdvisor:student.assignedAdvisor?.id ?? 'unassigned'})) {
      const map = groups[dimension];
      const row = map.get(key) ?? {key,pendingRequestCount:0,students:new Set()};
      row.pendingRequestCount++; row.students.add(student.id); map.set(key,row);
    }
  }
  return Object.fromEntries(Object.entries(groups).map(([dimension,map]) => [dimension,[...map.values()].map(({key,pendingRequestCount,students})=>({key,pendingRequestCount,studentCount:students.size}))]));
}
function Workload({ groups, advisors, students }) {
  const [scope,setScope] = useState('all');
  const localGroups = groupRequests(students, scope === 'coordinator');
  const consistent = scope !== 'all' || (groups?.byRequestType ?? []).every(r => (localGroups.byRequestType.find(x => x.key === r.key)?.pendingRequestCount ?? 0) === r.pendingRequestCount) && localGroups.byRequestType.every(r => (groups?.byRequestType ?? []).some(x => x.key === r.key));
  const [group, setGroup] = useState('byRequestType');
  const [selected, setSelected] = useState(null);
  const rows = orderWorkloadGroups(localGroups[group] ?? []).filter(r => r.pendingRequestCount > 0);
  const total = rows.reduce((sum, row) => sum + row.pendingRequestCount, 0);
  const active = rows.find(r => r.key === selected);
  const color = i => `var(--staff-chart-${i % 6 + 1})`;
  const circumference = 2 * Math.PI * 55;
  const matchingRequests = uniquePendingRequests(students).filter(r =>
    (scope !== 'coordinator' || r.requestType !== 'group_swap') &&
    (!active || (group === 'byRequestType' ? r.requestType === active.key : group === 'byStudentType' ? r.student.studentType === active.key : (r.student.assignedAdvisor?.id ?? 'unassigned') === active.key)));

  return <section className="staff-desk-panel staff-workload" aria-labelledby="staff-workload-title">
    <div className="staff-desk-heading"><div><h2 id="staff-workload-title">Workload distribution</h2><p>Outstanding requests in supported workflows</p></div><div className="staff-workload-controls"><select aria-label="Workload scope" value={scope} onChange={e=>{setScope(e.target.value);setSelected(null);}}><option value="all">All outstanding</option><option value="coordinator">Non-swap requests</option></select><select aria-label="Group workload" value={group} onChange={e => { setGroup(e.target.value); setSelected(null); }}><option value="byRequestType">By request type</option><option value="byStudentType">By student type</option><option value="byAdvisor">By Advisor</option></select></div></div>
    {!consistent && <p role="status">Requests changed during loading. Refresh to reconcile the overview.</p>}
    {total === 0 ? <p className="staff-empty">No outstanding requests in this overview.</p> : <div className="staff-distribution">
      <svg viewBox="0 0 150 150" role="img" aria-label={`${total} outstanding requests; select a category in the breakdown`}>
        {rows.map((r, i) => <circle key={r.key} cx="75" cy="75" r="55" fill="none" stroke={color(i)} strokeWidth={active?.key === r.key ? 23 : 19} strokeDasharray={`${Math.max(0, r.pendingRequestCount / total * circumference - (rows.length > 1 ? 1.5 : 0))} ${circumference}`} strokeDashoffset={-rows.slice(0, i).reduce((sum, x) => sum + x.pendingRequestCount, 0) / total * circumference} transform="rotate(-90 75 75)" opacity={!active || active.key === r.key ? 1 : .25} onClick={() => setSelected(active?.key === r.key ? null : r.key)} className="staff-chart-slice" />)}
        <text x="75" y="74" textAnchor="middle" className="staff-chart-number">{active?.pendingRequestCount ?? total}</text><text x="75" y="88" textAnchor="middle" className="staff-chart-caption">{active ? `${Math.round(active.pendingRequestCount / total * 100)}% of total` : 'Requests'}</text>
      </svg>
      <div className="staff-breakdown">{rows.map((r,i) => <button type="button" key={r.key} aria-pressed={active?.key === r.key} onClick={() => setSelected(active?.key === r.key ? null : r.key)}><span className="staff-swatch" style={{ background: color(i) }} /><span>{labels[r.key] ?? advisors.get(r.key) ?? 'Advisor (name unavailable)'}</span><strong>{r.pendingRequestCount}</strong></button>)}</div>
    </div>}
    {active && <div className="staff-desk-footer"><RequestDestinations key={`${group}:${active.key}`} requests={matchingRequests} label="Open matching requests" advisorId={group==='byAdvisor'?active.key:undefined} studentType={group==='byStudentType'?active.key:undefined} upward /></div>}
  </section>;
}

export default function CoordinatorHomePage() {
  const desk=useStaffDesk();
  const [term,setTerm]=useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [advisors, setAdvisors] = useState(new Map());
  const revision = useStudentWorkflowRevision();
  useEffect(() => {
    const controller = new AbortController();
    getStudentDirectoryOptions({ signal: controller.signal }).then(r => { if (!controller.signal.aborted) setAdvisors(new Map((r.data?.advisors ?? []).map(a => [a.value,a.label]))); }).catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    (async()=>{const first=await getPendingWork({requestType:'any',page:1,pageSize:100},{signal:controller.signal}); const students=[...first.data];for(let page=2;page<=first.meta.totalPages;page++){const next=await getPendingWork({requestType:'any',page,pageSize:100},{signal:controller.signal});students.push(...next.data);}return {...first,data:students};})().then(r => { if (!controller.signal.aborted) setData(r); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [revision, retry]);
  // Read every page before ordering; groups remain server-derived.
  const requests = uniquePendingRequests(data?.data ?? []).filter(r => r.requestType !== 'group_swap').map(r => ({ ...r, to: attentionDestination(r, r.student) })).filter(r => r.to).sort((a,b) => String(b.submittedAt ?? '').localeCompare(String(a.submittedAt ?? ''))).slice(0,4);
  return <main className="staff-desk" data-winter-protect-controls>
    <header className="staff-desk-page-heading"><h1>Home</h1><time>{new Intl.DateTimeFormat('en-GB',{ timeZone:'Africa/Cairo', dateStyle:'full' }).format(new Date())}{term && ` · ${term}`}</time></header>
    <div className="staff-desk-layout"><div className="staff-desk-main">
      <div className="staff-desk-top"><section className="staff-desk-panel"><div className="staff-desk-heading"><h2>Needs your attention</h2><RequestDestinations requests={uniquePendingRequests(data?.data ?? []).filter(r=>r.requestType!=='group_swap')} label="View all"/></div>
      {error ? <p role="alert">Unable to load requests. <button type="button" onClick={() => setRetry(n => n+1)}>Retry</button></p> : !data ? <SkeletonRows count={4} label="Loading pending requests"/> : <>{requests.length ? requests.map(r => <Link key={`${r.requestType}-${r.id}`} to={r.to} className="staff-inbox-row"><span className="staff-inbox-icon">{r.requestType==='extra_hours'?<Clock size={19}/>:r.requestType==='slot_change'?<CalendarDays size={19}/>:r.requestType==='mandatory_course_removal'?<FileMinus size={19}/>:r.requestType==='exit_exam'?<GraduationCap size={19}/>:<ClipboardList size={19}/>}</span><span><strong>{labels[r.requestType] ?? r.requestType}</strong><small>{r.student.fullName ?? r.student.studentNumber}</small></span><small>{r.submittedAt ? deskRequestTime(r.submittedAt) : "Date unavailable"}</small><ArrowUpRight size={15}/></Link>) : <p>No pending requests in this overview.</p>}</>}
      </section><StaffNotebook desk={desk}/></div>
      {data ? <Workload groups={data.groups} advisors={advisors} students={data.data}/> : <section className="staff-desk-panel"><h2>Workload distribution</h2>{error?<p role="alert">Workload unavailable.</p>:<div className="staff-distribution" role="status" aria-label="Loading workload"><SkeletonLine width={180} height={180} style={{borderRadius:'50%'}}/><SkeletonRows count={3} label="Loading categories"/></div>}</section>}
    </div><StaffAcademicCalendar desk={desk} onActiveTerm={setTerm}/></div>
  </main>;
}
