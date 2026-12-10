import { useEffect, useState, useRef } from 'react';
import 'react-day-picker/style.css';
import { DayPicker } from 'react-day-picker';
import { Link } from 'react-router-dom';
import { SkeletonRows } from '../../components/shared/ApprovedSkeletons.jsx';
import { Button } from '../../components/ui/button.jsx';
import { ArrowUpRight, Plus, Pencil, Loader2, X } from 'lucide-react';
import { getAcademicTerms } from '../../services/academicTermService.js';

const fields = { registrationStartDate:'Registration opens', registrationEndDate:'Registration closes', termStartDate:'Semester begins', termEndDate:'Semester ends', teachingStartDate:'Teaching begins', teachingEndDate:'Teaching ends', advisingDeadline:'Advising deadline', wholeScheduleSwapDeadline:'Whole-schedule swap deadline' };
const dayKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const todayKey = () => {const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));return `${parts.year}-${parts.month}-${parts.day}`;};
const asDate = key => new Date(`${key}T12:00:00`);
export default function StaffAcademicCalendar({desk,onActiveTerm,advisingPath="/coordinator/students?studentType=ADVISING",swapPath="/coordinator/students?studentType=NORMAL",appointments,appointmentError=false,headerAction,appointmentPath=conversationId=>`/advisor/advising-connect?conversation=${encodeURIComponent(conversationId)}`}) {
  const [events,setEvents] = useState(null);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  const [selected,setSelected] = useState(() => asDate(todayKey()));
  const [month,setMonth] = useState(() => asDate(todayKey()));
  const [upcoming,setUpcoming] = useState(true);
  const [draft,setDraft]=useState(null);
  const [all,setAll] = useState(false);
  const editor = useRef(null);
  useEffect(()=>{if(draft) editor.current?.querySelector("input")?.focus();},[Boolean(draft)]);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    getAcademicTerms({signal:controller.signal}).then(terms => {
      if (controller.signal.aborted) return;
      const active = (terms ?? []).find(t => String(t.termStartDate ?? "").slice(0,10) <= todayKey() && todayKey() <= String(t.termEndDate ?? "").slice(0,10));
      onActiveTerm?.(active ? `${active.season ?? ""} ${active.academicYear ?? ""}`.trim() : "");
      setEvents((terms ?? []).flatMap(term => Object.entries(fields).flatMap(([field,title]) => {
        const date = String(term[field] ?? '').slice(0,10);
        return /^\d{4}-\d{2}-\d{2}$/.test(date) ? [{id:`${term._id ?? term.id}-${field}`,title,date,term:`${term.season ?? ''} ${term.academicYear ?? ''}`,field}] : [];
      })).sort((a,b) => a.date.localeCompare(b.date)));
    }).catch(() => {if(!controller.signal.aborted) setError(true);});
    return () => controller.abort();
  },[retry]);
  const cairoDate=value=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)).map(p=>[p.type,p.value]));
  const cairoTime=value=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
  const meetingEvents=(appointments??[]).filter(a=>a.status==='confirmed').map(a=>{const d=cairoDate(a.start);return {id:`appointment-${a._id}`,title:'Advising appointment',date:`${d.year}-${d.month}-${d.day}`,time:cairoTime(a.start),endTime:cairoTime(a.end),studentName:a.studentName,appointment:true,conversationId:a.conversationId};});
  const combined=[...meetingEvents,...(events??[]),...(desk.items??[]).filter(i=>i.kind==='event').map(i=>({...i,id:i._id,personal:true}))].sort((a,b)=>a.date.localeCompare(b.date) || String(a.time??"").localeCompare(String(b.time??"")));
  const visible = combined.filter(e => upcoming ? e.date >= todayKey() : e.date === dayKey(selected));
  return <section className="staff-desk-panel staff-calendar" aria-labelledby="staff-calendar-title">
    <div className="staff-desk-heading"><h2 id="staff-calendar-title">My calendar</h2>{headerAction}</div>
    {desk.error&&<p role="alert">{desk.error} <button onClick={desk.retry}>Retry</button></p>}
    <DayPicker mode="single" required showOutsideDays today={asDate(todayKey())} selected={selected} month={month} onMonthChange={setMonth} onSelect={d=>{if(d){setSelected(d);setMonth(d);setUpcoming(false);setAll(false);setDraft(null);}}} modifiers={{scheduled:combined.map(e=>asDate(e.date)), personal:combined.filter(e=>e.personal).map(e=>asDate(e.date)), academic:combined.filter(e=>!e.personal&&!e.appointment).map(e=>asDate(e.date)),appointment:meetingEvents.map(e=>asDate(e.date))}} modifiersClassNames={{scheduled:'staff-calendar-event-day',personal:'staff-calendar-personal-day',academic:'staff-calendar-academic-day',appointment:'staff-calendar-appointment-day'}} />
    <div className="staff-calendar-tools"><button type="button" onClick={()=>{const d=asDate(todayKey());setSelected(d);setMonth(d);setUpcoming(false);setAll(false);setDraft(null);}}>Today</button>{!upcoming && <button type="button" onClick={()=>{setUpcoming(true);setAll(false);setDraft(null);}}>Upcoming</button>}</div>
    {appointmentError&&<p role="alert">Appointment data may be unavailable or out of date.</p>}
    <div className="staff-agenda"><div className="staff-desk-heading"><h3>{upcoming?'Upcoming events':selected.toLocaleDateString('en-GB',{day:'numeric',month:'long'})}</h3>{!upcoming&&<Button variant="outline" size="sm" type="button" onClick={()=>setDraft({title:'',date:dayKey(selected),time:''})}><Plus/> Add event</Button>}</div>
    <div className="staff-agenda-list" tabIndex={0} aria-label="Calendar events">
    {error ? <p role="alert">Unable to load academic dates. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p> : !events || !desk.items || (appointments===null&&!appointmentError) ? <SkeletonRows count={3} label="Loading events"/> : !visible.length ? <p>No events scheduled.</p> : (all?visible:visible.slice(0,4)).map(e=>{
      if(e.appointment)return <Link key={e.id} className="staff-event staff-event-action staff-appointment-event" to={appointmentPath(e.conversationId)}><strong>{e.title}</strong><small>{e.studentName}</small><small>{asDate(e.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} · {e.time}–{e.endTime}</small><ArrowUpRight size={14}/></Link>;
      const content=<><strong>{e.title}</strong><small>{asDate(e.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}{e.time?` · ${e.time}`:''} · {e.personal?'Personal':e.term}</small></>;
      return e.personal ? <button type="button" className="staff-event staff-event-action" key={e.id} onClick={()=>setDraft(e)}>{content}<Pencil size={14}/></button> : ((e.field==='advisingDeadline'&&advisingPath)||(e.field==='wholeScheduleSwapDeadline'&&swapPath)) ? <Link className="staff-event staff-event-action" key={e.id} to={e.field==='advisingDeadline'?advisingPath:swapPath}>{content}<ArrowUpRight size={14}/></Link> : <div className="staff-event" key={e.id}>{content}</div>;
    })}</div>
    {visible.length>4 && <Button variant="ghost" size="sm" type="button" onClick={()=>setAll(v=>!v)}>{all?'Show fewer':'View all events'}</Button>}
    {draft&&<form ref={editor} className="staff-event-editor staff-event-popover" aria-label={draft.id?'Edit event':'New event'} onKeyDown={e=>{if(e.key==='Escape'&&!desk.busy)setDraft(null);}} onSubmit={async e=>{e.preventDefault();if(await desk.save({kind:'event',title:draft.title,date:draft.date,time:draft.time??''},draft.id)){setSelected(asDate(draft.date));setMonth(asDate(draft.date));setUpcoming(false);setDraft(null);}}}>
      <div className="staff-desk-heading"><strong>{draft.id?'Edit event':'New event'}</strong><Button variant="ghost" size="sm" type="button" aria-label="Close editor" disabled={desk.busy} onClick={()=>setDraft(null)}><X size={16}/></Button></div>
      <small>{asDate(draft.date).toLocaleDateString('en-GB',{dateStyle:'full'})}</small>
      <label>Title<input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} required maxLength={160} placeholder="What are you planning?"/></label>
      <label>Time (optional)<input type="time" value={draft.time??''} onChange={e=>setDraft({...draft,time:e.target.value})}/></label>
      {draft.id&&<label>Date<input type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>}
      {desk.error&&<p role="alert">{desk.error}</p>}
      <div className="staff-event-actions">{draft.id&&<Button variant="destructive" size="sm" type="button" disabled={desk.busy} onClick={async()=>{if(await desk.remove(draft.id))setDraft(null);}}>Delete</Button>}<Button variant="outline" size="sm" type="button" disabled={desk.busy} onClick={()=>setDraft(null)}>Cancel</Button><Button size="sm" type="submit" disabled={desk.busy||!draft.title.trim()}>{desk.busy?<><Loader2 className="animate-spin"/> Saving…</>:'Save'}</Button></div>
    </form>}</div>
  </section>;
}
