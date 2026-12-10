import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ClipboardList, CalendarDays, FileText } from 'lucide-react';
import { listAdvisingStudents, listMyAdvisorAttention } from '../api/advisingStudents.js';
import { workflowStatusView, workflowNextStep } from '../features/advising-directory/workflowGuidance.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { SkeletonRows, SkeletonLine } from '../components/shared/ApprovedSkeletons.jsx';
import { deskRequestTime } from '../features/staff-home/deskPresentation.js';
import StaffNotebook from '../features/staff-home/StaffNotebook.jsx';
import StaffAcademicCalendar from '../features/staff-home/StaffAcademicCalendar.jsx';
import {ac} from '../api/advisingConnect.js';
import AdvisorOfficeHours from '../features/staff-home/AdvisorOfficeHours.jsx';
import useStaffDesk from '../features/staff-home/useStaffDesk.js';
import '../features/staff-home/staff-home.css';

const mine = '/advisor/students?scope=mine';
const actionCopy = {
  ADVISOR_DRAFT_REQUIRED: 'Create draft',
  ADVISOR_REVIEW_REQUIRED: 'Review schedule',
  ADVISOR_CHANGE_REVIEW_REQUIRED: 'Review requested changes',
};
const studentPath = student => `/advisor/students/${encodeURIComponent(student.id)}`;

function Workload({ students }) {
  const [scope,setScope] = useState('all');
  const [group,setGroup] = useState('status');
  const [selected,setSelected] = useState(null);
  const counts = new Map();
  for (const s of students) {
    if (scope === 'open' && s.scheduleStatus === 'processed') continue;
    const key = (group === 'major' ? s.major : s.scheduleStatus) || '';
    counts.set(key,(counts.get(key) ?? 0)+1);
  }
  const rows = [...counts].map(([key,count])=>({key,count})).sort((a,b)=>b.count-a.count||a.key.localeCompare(b.key));
  const total = rows.reduce((n,r)=>n+r.count,0);
  const active = rows.find(r=>r.key===selected);
  const circumference = 2*Math.PI*55;
  const color = i=>`var(--staff-chart-${i%6+1})`;
  const destination = new URLSearchParams({scope:'mine'});
  if (active?.key) destination.set(group==='major'?'major':'workflowStatus',active.key);
  // A major-only filter cannot enforce an open-only status; don't imply it can.
  const canDrill = Boolean(active?.key) && (scope==='all'||group==='status');
  const toggle = key=>setSelected(old=>old===key?null:key);
  return <section className="staff-desk-panel staff-workload" aria-labelledby="advisor-workload-title">
    <div className="staff-desk-heading"><div><h2 id="advisor-workload-title">Workload distribution</h2><p>My assigned advising students</p></div><div className="staff-workload-controls">
      <select aria-label="Workload scope" value={scope} onChange={e=>{setScope(e.target.value);setSelected(null);}}><option value="all">All assigned students</option><option value="open">Not yet processed</option></select>
      <select aria-label="Group workload" value={group} onChange={e=>{setGroup(e.target.value);setSelected(null);}}><option value="status">By schedule status</option><option value="major">By major</option></select>
    </div></div>
    {!total?<p className="staff-empty">No assigned students in this overview.</p>:<div className="staff-distribution">
      <svg viewBox="0 0 150 150" role="img" aria-label={`${total} assigned students; select a category in the breakdown`}>
        {rows.map((r,i)=><circle key={r.key} cx="75" cy="75" r="55" fill="none" stroke={color(i)} strokeWidth={active?.key===r.key?23:19} strokeDasharray={`${Math.max(0,r.count/total*circumference-(rows.length>1?1.5:0))} ${circumference}`} strokeDashoffset={-rows.slice(0,i).reduce((n,x)=>n+x.count,0)/total*circumference} transform="rotate(-90 75 75)" opacity={!active||active.key===r.key?1:.25} onClick={()=>toggle(r.key)} className="staff-chart-slice"/>)}
        <text x="75" y="74" textAnchor="middle" className="staff-chart-number">{active?.count??total}</text><text x="75" y="88" textAnchor="middle" className="staff-chart-caption">{active?`${Math.round(active.count/total*100)}% of total`:'Students'}</text>
      </svg>
      <div className="staff-breakdown">{rows.map((r,i)=><button type="button" key={r.key} aria-pressed={active?.key===r.key} onClick={()=>toggle(r.key)}><span className="staff-swatch" style={{background:color(i)}}/><span>{group==='major'?r.key||'Unknown major':workflowStatusView(r.key).label}</span><strong>{r.count}</strong></button>)}</div>
    </div>}
    {canDrill&&<div className="staff-desk-footer"><Link to={`/advisor/students?${destination}`}>View matching students <ArrowUpRight size={15}/></Link></div>}
  </section>;
}

async function loadAssigned(signal) {
  const first=await listAdvisingStudents({scope:'mine',page:1,pageSize:100},{signal});
  const students=[...first.data];
  for(let page=2;page<=first.meta.totalPages;page++) {
    const next=await listAdvisingStudents({scope:'mine',page,pageSize:100},{signal});
    students.push(...next.data);
  }
  return [...new Map(students.map(s=>[s.id,s])).values()];
}
export default function AdvisorHomePage() {
  const desk=useStaffDesk();
  const [meetings,setMeetings]=useState(null);
  const [meetingError,setMeetingError]=useState(false);
  useEffect(()=>{
    let active=true,running=false;
    const controller=new AbortController();
    const refresh=async()=>{if(running||!active)return;running=true;try{const data=await ac('/advisor-appointments','get',undefined,{signal:controller.signal});if(active){setMeetings(data);setMeetingError(false);}}catch{if(active)setMeetingError(true);}finally{running=false;}};
    refresh();const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);
    return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[]);
  const pending=(meetings??[]).filter(a=>a.status==='pending'&&+new Date(a.end)>Date.now()).sort((a,b)=>+new Date(a.start)-+new Date(b.start));

  const [term,setTerm]=useState('');
  const [attention,setAttention]=useState(null);
  const [students,setStudents]=useState(null);
  const [error,setError]=useState({});
  const [retry,setRetry]=useState(0);
  const revision=useStudentWorkflowRevision();
  useEffect(()=>{
    const c=new AbortController();
    setError({});
    listMyAdvisorAttention(1,{signal:c.signal}).then(r=>{if(!c.signal.aborted)setAttention(r);}).catch(()=>{if(!c.signal.aborted)setError(old=>({...old,attention:true}));});
    loadAssigned(c.signal).then(r=>{if(!c.signal.aborted)setStudents(r);}).catch(()=>{if(!c.signal.aborted)setError(old=>({...old,students:true}));});
    return()=>c.abort();
  },[revision,retry]);
  return <main className="staff-desk" data-winter-protect-controls>
    <header className="staff-desk-page-heading"><h1>Home</h1><time>{new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',dateStyle:'full'}).format(new Date())}{term&&` · ${term}`}</time></header>
    <div className="staff-desk-layout"><div className="staff-desk-main"><div className="staff-desk-top">
      <section className="staff-desk-panel"><div className="staff-desk-heading"><h2>Needs your attention</h2><Link className="staff-destinations-trigger" to={mine}>View all <ArrowUpRight size={15}/></Link></div>
        {meetingError&&<p role="alert">Appointments could not be refreshed. Retrying automatically.</p>}
        {meetings===null&&!meetingError&&<SkeletonRows count={1} label="Loading appointment requests"/>}
        {pending.map(a=><Link key={a._id} to={`/advisor/advising-connect?conversation=${encodeURIComponent(a.conversationId)}`} className="staff-inbox-row"><span className="staff-inbox-icon"><CalendarDays size={19}/></span><span><strong>Respond to appointment request</strong><small>{a.studentName}</small></span><small>{deskRequestTime(a.start)}</small><ArrowUpRight size={15}/></Link>)}
        {error.attention?<p role="alert">Unable to refresh priorities. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:null}
        {!attention&&!error.attention?<SkeletonRows count={4} label="Loading assigned student priorities"/>:attention?.data?.length?attention.data.map(s=><Link key={s.id} to={s.blockingStep==='ADVISOR_CHANGE_REVIEW_REQUIRED'?'/advisor/slot-change-requests':studentPath(s)} className="staff-inbox-row"><span className="staff-inbox-icon">{s.blockingStep==='ADVISOR_DRAFT_REQUIRED'?<CalendarDays size={19}/>:s.blockingStep==='ADVISOR_CHANGE_REVIEW_REQUIRED'?<ClipboardList size={19}/>:<FileText size={19}/>}</span><span><strong>{actionCopy[s.blockingStep]??workflowNextStep(s).text}</strong><small>{s.fullName||s.studentNumber} · {s.studentNumber}</small></span><small>{s.workflowUpdatedAt?deskRequestTime(s.workflowUpdatedAt):'Date unavailable'}</small><ArrowUpRight size={15}/></Link>):attention&&!pending.length&&meetings!==null&&!meetingError?<p>No items currently need your attention.</p>:null}
      </section><StaffNotebook desk={desk}/></div>
      {error.students&&<p role="alert">Unable to refresh workload. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}
      {students?<Workload students={students}/>:<section className="staff-desk-panel"><h2>Workload distribution</h2>{error.students?<p>Workload unavailable.</p>:<div className="staff-distribution" role="status" aria-label="Loading workload"><SkeletonLine width={180} height={180} style={{borderRadius:'50%'}}/><SkeletonRows count={3} label="Loading categories"/></div>}</section>}
    </div><StaffAcademicCalendar desk={desk} onActiveTerm={setTerm} advisingPath={mine} swapPath={null} appointments={meetings} appointmentError={meetingError} headerAction={<AdvisorOfficeHours/>}/></div>
  </main>;
}
