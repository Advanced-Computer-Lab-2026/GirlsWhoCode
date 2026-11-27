import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, CheckCircle2, CircleDashed, CalendarCheck, Trash2, ChevronDown, Check } from 'lucide-react';
import { removeNonMandatoryCourseFromDraft } from '@/api/studentFeatures';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DAYS } from '@/features/course-offerings/offeringPresentation';
import { assignDraftSlots, getDraftSlotOptions, changeDraftSlotGroup, removeDraftSlotGroup } from '@/api/sprint2Scheduling';
import { SchedulingInlineSkeleton } from './SchedulingWorkspaceSkeleton.jsx';
import { assignmentComponents, canAssignSelection, meetingsOverlap } from './slotAssignmentSelection';
import { isBachelorProjectCourse } from './slotCoursePolicy.js';
import { PreferenceCalendar } from './SchedulingOverview.jsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const labels = { LECTURE: 'Lecture', TUTORIAL: 'Tutorial', LAB: 'Lab' };
const minute = time => { const [h,m] = time.split(':').map(Number); return h*60+m; };
const message = err => err?.response?.data?.error?.message ?? err?.message ?? 'Unable to complete the request. Please refresh and try again.';
const eventFor = (course, slot, kind) => ({ ...slot, key: `${kind}-${course.courseOfferingId}-${slot.slotId}`, courseOfferingId: course.courseOfferingId, courseCode: course.courseCode, startMinute: minute(slot.startTime), endMinute: minute(slot.endTime), kind });
const bachelor = course => isBachelorProjectCourse({...course, name: course.name ?? course.courseName});

export function AdvisingSlotAssignmentPanel({ studentId, termId, schedule, preferences, actor, onAssigned, pageHeader, pageNotice }) {
  const editable = schedule?.state === 'DRAFT' && schedule?.scheduleType === 'ADVISING' && ['advisor','coordinator'].includes(actor);
  const [revision,setRevision] = useState(0);
  const [options,setOptions] = useState({status:'loading'});
  const [chosen,setChosen] = useState('');
  const [active,setActive] = useState('');
  const [selected,setSelected] = useState([]);
  const [target,setTarget] = useState('');
  const [mode,setMode] = useState('Compare');
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const [removeOpen,setRemoveOpen] = useState(false);
  const [removeTarget,setRemoveTarget] = useState(null);
  const [courseRemoval, setCourseRemoval] = useState(null);
  const [courseRemovalError, setCourseRemovalError] = useState('');
  const request = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  useEffect(() => {
    if (!menuOpen) return;
    const outside = e => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false); };
    const escape = e => { if (e.key === 'Escape') { setMenuOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [menuOpen]);
  const removable = c => editable && (schedule?.courses ?? []).some(row => String(row.courseOfferingId) === String(c.courseOfferingId) && row.selectionType === 'NON_MANDATORY');
  async function confirmCourseRemoval() {
    if (!courseRemoval || pending || request.current || !removable(courseRemoval)) return;
    setPending(true); setCourseRemovalError('');
    try {
      await removeNonMandatoryCourseFromDraft(studentId, termId, courseRemoval.courseOfferingId);
      toast.success(`${courseRemoval.courseCode} removed from draft.`);
      setCourseRemoval(null); setSelected([]); setTarget(''); setRevision(v => v + 1); onAssigned?.();
    } catch (err) { setCourseRemovalError(message(err)); }
    finally { setPending(false); }
  }

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!editable) return;
    const controller = new AbortController();
    setOptions({status:'loading'});
    getDraftSlotOptions(studentId,termId,{signal:controller.signal}).then(response => {
      if (controller.signal.aborted) return;
      setOptions({status:'success',data:response.data});
      setChosen(previous => response.data.courses.some(c => c.courseOfferingId === previous && !bachelor(c)) ? previous : response.data.courses.find(c=>!bachelor(c))?.courseOfferingId ?? '');
      setSelected([]); setTarget(''); setError('');
    }).catch(err => { if (!controller.signal.aborted) setOptions({status:'error',error:message(err)}); });
    return () => controller.abort();
  },[studentId,termId,revision,editable]);
  const data = options.data;
  const courses = editable ? data?.courses ?? [] : (schedule?.courses ?? []).map(c => ({...c,name:c.courseName,assignedSlotIds:(c.slots ?? []).map(s=>s.slotId),slots:(c.slots ?? []).map(s=>({...s,startTime:`${String(Math.floor(s.startMinute/60)).padStart(2,'0')}:${String(s.startMinute%60).padStart(2,'0')}`,endTime:`${String(Math.floor(s.endMinute/60)).padStart(2,'0')}:${String(s.endMinute%60).padStart(2,'0')}`}))}));
  const course = courses.find(c=>c.courseOfferingId===chosen && !bachelor(c)) ?? courses.find(c=>!bachelor(c));
  const components = assignmentComponents(course);
  const component = components.find(c=>c.type===active) ?? components[0];
  const type = component?.type;
  const oldGroup = component?.groups.find(g=>g.assigned);
  const selectedMeetings = course?.slots.filter(s=>selected.includes(s.slotId)) ?? [];
  const otherSlots = courses.flatMap(c=>c.slots.filter(s=>c.assignedSlotIds.includes(s.slotId) && !(c.courseOfferingId===course?.courseOfferingId && s.type===type)));
  const alternatives = (component?.groups ?? []).filter(g=>!g.assigned).map(g=>{
    const selectedNow = g.meetings.every(s=>selected.includes(s.slotId));
    const clash = component.locked ? g.meetings.some((s,i)=>g.meetings.slice(0,i).some(o=>meetingsOverlap(s,o))) || g.meetings.some(s=>otherSlots.some(o=>meetingsOverlap(s,o))) : g.conflict || (!selectedNow && g.meetings.some(s=>selectedMeetings.filter(o=>o.type!==type).some(o=>meetingsOverlap(s,o))));
    return {...g,selectedNow,clash,blocked:g.full || clash || !course.isPublished || Boolean(course.timetableWarnings?.length)};
  });
  const group = alternatives.find(g=>String(g.number)===target);
  const valid = canAssignSelection(course,selected);
  const submitted = preferences?.status==='success' ? preferences.data?.preferences : null;
  const preferred = (c,g) => Boolean(submitted?.preferredGroups?.some(p=>String(p.courseOfferingId)===String(c.courseOfferingId) && Number(p.groupNumber)===Number(g)));
  const assignedEvents = courses.filter(c=>!bachelor(c)).flatMap(c=>c.slots.filter(s=>c.assignedSlotIds.includes(s.slotId)).map(s=>eventFor(c,s,'assigned')));
  const desiredEvents = courses.filter(c=>!bachelor(c)).flatMap(c=>c.slots.filter(s=>preferred(c,s.groupNumber)).map(s=>eventFor(c,s,'desired')));
  const previews = course && editable ? [...selectedMeetings,...(component?.locked && group && !group.blocked ? group.meetings : [])].map(s=>eventFor(course,s,'preview')) : [];
  const events = mode==='Live' ? assignedEvents : mode==='Desired' ? desiredEvents : [...assignedEvents,...desiredEvents.filter(d=>!assignedEvents.some(a=>a.slotId===d.slotId) && !previews.some(a=>a.slotId===d.slotId)),...previews];
  function choose(c) {
    if (pending || bachelor(c)) return;
    if (course?.courseOfferingId === c.courseOfferingId) return;
    const next = c.courseOfferingId;
    if ((selected.length || target) && !window.confirm('Discard unsaved group selections? Saved assignments will not change.')) return;
    setChosen(next); setActive(''); setSelected([]); setTarget(''); setError('');
  }
  function openRemove(event) {
    if (!editable || pending || request.current || event.kind !== 'assigned') return;
    const owner = courses.find(c => c.courseOfferingId === event.courseOfferingId);
    const assigned = assignmentComponents(owner).find(c => c.type === event.type)?.groups.find(g => g.assigned);
    if (!owner || bachelor(owner) || !assigned || !assigned.meetings.some(s => s.slotId === event.slotId)) return;
    setRemoveTarget({ course: owner, type: event.type, group: assigned });
    setError(''); setRemoveOpen(true);
  }
  async function save(action) {
    const removalCourse = removeTarget?.course;
    const removalType = removeTarget?.type;
    if (!editable || pending || request.current || !course || !data || bachelor(course)) return;
    if (action==='assign' && !valid) return;
    if (action==='change' && (!group || group.blocked || !oldGroup)) return;
    if (action==='remove' && (!removeTarget?.group || !removalCourse || bachelor(removalCourse))) return;
    const controller = new AbortController(); request.current=controller;
    setPending(true); setError('');
    try {
      if (action==='assign') await assignDraftSlots(studentId,termId,course.courseOfferingId,{slotIds:selected,expectedUpdatedAt:data.updatedAt},{signal:controller.signal});
      else if (action==='change') await changeDraftSlotGroup(studentId,termId,course.courseOfferingId,{componentType:type,newSlotIds:group.meetings.map(s=>s.slotId),expectedUpdatedAt:data.updatedAt},{signal:controller.signal});
      else {
        const raw = schedule?.updatedAt;
        if (!raw || Number.isNaN(Date.parse(raw))) throw new Error('The schedule timestamp is unavailable. Refresh the schedule and try again.');
        await removeDraftSlotGroup(studentId,termId,removalCourse.courseOfferingId,{componentType:removalType,expectedUpdatedAt:new Date(raw).toISOString()},{signal:controller.signal});
      }
      if (controller.signal.aborted) return;
      toast.success(action==='assign' ? 'Slots assigned successfully.' : action==='change' ? `${labels[type] ?? type} group changed successfully.` : `${removalCourse.courseCode} ${labels[removalType] ?? removalType} group removed successfully.`);
      setRemoveOpen(false); setRemoveTarget(null); setSelected([]); setTarget(''); setRevision(v=>v+1); onAssigned?.();
    } catch(err) { if (!controller.signal.aborted) setError(message(err)); }
    finally { request.current=null; if (!controller.signal.aborted) setPending(false); }
  }
  if (!schedule) return <>{pageHeader}{pageNotice}<Card className="p-4">Create or load an advising draft before assigning slots.</Card></>;
  if (editable && options.status==='loading') return <>{pageHeader}{pageNotice}<SchedulingInlineSkeleton count={3}/></>;
  if (editable && options.status==='error') return <>{pageHeader}{pageNotice}<Card className="p-4"><p role="alert" className="text-destructive">{options.error}</p><Button variant="outline" onClick={()=>setRevision(v=>v+1)}>Retry</Button></Card></>;
  if (!course) return <div className="mai-slot-workspace">
    {pageHeader}{pageNotice}
    <section className="mai-slot-empty" aria-label="Slot assignment status">
      <div className="mai-slot-empty-icon"><CalendarCheck size={26} aria-hidden="true" /></div>
      <h3>{courses.length ? 'No slot assignment required' : 'No courses in draft'}</h3>
      <p>{courses.length ? 'There are no courses requiring slot assignment in this draft.' : 'Add courses through the Courses step before assigning slots.'}</p>
      {courses.length > 0 && <p>You can proceed to the Review step.</p>}
    </section>
  </div>;
  return <div className="mai-slot-workspace mai-slot-separated mai-slot-tab-layout">
      <section className="mai-slot-courses" aria-label="Draft courses">
        <div className="mai-slot-selector-row">
          <div className="mai-slot-heading-stack">{pageHeader}
          </div>
          <div className="mai-draft-picker" ref={menuRef}>
            <button ref={triggerRef} type="button" disabled={pending || !course} aria-label="Draft courses" aria-expanded={menuOpen} className="acl-academic-term-trigger mai-slot-course-selector mai-draft-trigger" onClick={()=>setMenuOpen(v=>!v)}>
              <div className="acl-academic-term-content">
                <div className="acl-academic-term-label"><BookOpen size={15} aria-hidden="true"/><span>Draft courses</span></div>
                <span className="acl-academic-term-value mai-slot-selector-name">{course?.name ?? course?.courseName ?? course?.courseCode ?? (courses.length?'No assignable courses':'No drafted courses')}</span>
                {course && <span className="mai-slot-selector-progress">{components.length>0 && components.every(c=>c.locked)?<CheckCircle2 size={14} aria-hidden="true"/>:<CircleDashed size={14} aria-hidden="true"/>}{components.filter(c=>c.locked).length}/{components.length} components assigned</span>}
              </div>
              <ChevronDown size={16} className={menuOpen?'mai-draft-chevron-open':''} aria-hidden="true"/>
            </button>
            {menuOpen && <div className="mai-draft-menu" role="group" aria-label="Draft course options">
              {courses.map(c=>{const bp=bachelor(c); const parts=assignmentComponents(c); const count=parts.filter(x=>x.locked).length; const current=String(c.courseOfferingId)===String(course.courseOfferingId); return <div key={c.courseOfferingId} className={`mai-draft-row${current?' mai-draft-row-selected':''}`}>
                <button type="button" className="mai-draft-choice" aria-pressed={current} disabled={pending||bp} onClick={()=>{choose(c);setMenuOpen(false);triggerRef.current?.focus();}}>
                  <div className="mai-slot-option-content"><span>{c.name ?? c.courseName ?? c.courseCode}</span><small>{c.courseCode} · {bp?'No slots required':`${count}/${parts.length} assigned`}</small></div>
                  {current && <Check size={17} aria-hidden="true"/>}
                </button>
                {removable(c) && <button type="button" className="mai-draft-trash" disabled={pending} title="Remove course from draft" aria-label={`Remove ${c.courseCode} from draft`} onClick={()=>{setMenuOpen(false);setCourseRemovalError('');setCourseRemoval(c);}}><Trash2 size={17}/></button>}
              </div>;})}
            </div>}
          </div>

        </div>
        {!courses.length && <p>No courses in this schedule. Add courses through the Courses step.</p>}
        {!course && courses.length>0 && <p className="mai-slot-muted">{courses.map(c=>c.name ?? c.courseName ?? c.courseCode).join(', ')} — No slots required.</p>}
      </section>
      {pageNotice}
     
      {course ? <div id="mai-slot-details" className="mai-slot-columns">
      <section className="mai-slot-controls"><h3>{course?.name ?? 'Select a course'}</h3>
        {course && <><div className="mai-slot-tabs" role="group" aria-label="Component">{components.map(c=><button type="button" key={c.type} disabled={pending} aria-pressed={type===c.type} onClick={()=>{setActive(c.type);setTarget('');setError('');}}>{labels[c.type]??c.type}</button>)}</div>
        {editable && !course.isPublished && <p role="alert" className="mai-slot-error">This offering is unpublished and cannot receive assignments.</p>}
        {editable && Boolean(course.timetableWarnings?.length) && <p role="alert" className="mai-slot-error">Room or instructor conflicts must be resolved before assignment.</p>}
        <p className="mai-slot-muted">Current assignment</p>
        {oldGroup ? <div className="mai-slot-current"><strong>Group {oldGroup.number}</strong>{oldGroup.meetings.map(s=><span key={s.slotId}>{DAYS[s.day-1]} · {s.startTime}–{s.endTime} · {s.room}</span>)}</div> : <p className="mai-slot-muted">No group assigned yet.</p>}
        {editable && component && <><h3>Available groups</h3><div className="mai-slot-groups">{alternatives.map(g=><button type="button" key={g.number} disabled={pending||g.blocked} aria-pressed={component.locked?String(g.number)===target:g.selectedNow} className={`mai-slot-group${preferred(course,g.number)?' mai-slot-preferred':''}`} onClick={()=>{setError('');if(component.locked)setTarget(String(g.number));else setSelected(ids=>{const retained=ids.filter(id=>!course.slots.some(s=>s.slotId===id&&s.type===type));return g.selectedNow?retained:[...retained,...g.meetings.map(s=>s.slotId)];});}}><span className="mai-slot-group-head"><strong>Group {g.number}</strong><span>{g.remaining} seats</span></span>{g.meetings.map(s=><span key={s.slotId}>{DAYS[s.day-1]} · {s.startTime}–{s.endTime} · {s.room}<small>{s.remainingCapacity} / {s.maximumCapacity??'—'} seats remaining</small></span>)}{preferred(course,g.number)&&<small>Student's preference</small>}{g.full?<small className="mai-slot-error">No remaining seats</small>:g.clash?<small className="mai-slot-error">Timetable conflict — unavailable</small>:null}</button>)}{!alternatives.length&&<p className="mai-slot-muted">No alternative groups offered.</p>}</div>
        {error&&!removeOpen&&<p role="alert" className="mai-slot-error">{error}</p>}
        {component.locked ? <Button disabled={pending||!group||group.blocked} onClick={()=>save('change')}>{pending?'Saving…':'Change group'}</Button> : <><p className="mai-slot-muted">{components.filter(c=>!c.locked&&c.groups.some(g=>g.meetings.every(s=>selected.includes(s.slotId)))).length}/{components.filter(c=>!c.locked).length} missing components selected. Select one complete group for each missing component.</p><Button disabled={pending||!valid} onClick={()=>save('assign')}>{pending?'Saving…':'Assign selected slots'}</Button></>}
        {component.locked&&selected.length>0&&<Button variant="outline" disabled={pending||!valid} onClick={()=>save('assign')}>Assign selected missing slots</Button>}</>}
        {!components.length&&<p>No configured slots for this course.</p>}</>}
      </section>
      <div className="mai-slot-right"><section className="mai-slot-schedule"><h3>Schedule</h3><div className="mai-slot-tabs" role="group" aria-label="Schedule view">{['Live','Desired','Compare'].map(v=><button type="button" key={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{v}</button>)}</div>
        <PreferenceCalendar compact preference={mode==='Live'?{}:submitted??{}} events={events} onRemoveAssigned={editable && mode!=='Desired' ? openRemove : undefined} removalDisabled={pending}/>
       
        </section>
      </div>
    </div> : null}
    <AlertDialog open={Boolean(courseRemoval)} onOpenChange={open=>{if(!open&&!pending){setCourseRemoval(null);setCourseRemovalError('');}}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove course?</AlertDialogTitle><AlertDialogDescription>Remove {courseRemoval?.courseCode} from this draft? Any assigned slot reservations for this course will also be released. Other courses remain unchanged.</AlertDialogDescription></AlertDialogHeader>{courseRemovalError&&<p role="alert" className="mai-slot-error">{courseRemovalError}</p>}<AlertDialogFooter><AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel><AlertDialogAction disabled={pending} onClick={e=>{e.preventDefault();confirmCourseRemoval();}}>{pending?'Removing…':'Remove course'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={removeOpen} onOpenChange={open=>{if(!pending){setRemoveOpen(open);if(!open)setRemoveTarget(null);setError('');}}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove assigned slot?</AlertDialogTitle><AlertDialogDescription>Remove {removeTarget?.course.courseCode} {labels[removeTarget?.type]} Group {removeTarget?.group.number}? All meetings in this group will be unassigned and reserved seats released. Other assignments remain unchanged.</AlertDialogDescription></AlertDialogHeader>{error&&<p role="alert" className="mai-slot-error">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel><AlertDialogAction disabled={pending} onClick={e=>{e.preventDefault();save('remove');}}>{pending?'Removing…':'Remove slot'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
