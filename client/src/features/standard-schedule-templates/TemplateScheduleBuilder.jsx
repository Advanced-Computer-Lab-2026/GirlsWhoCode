import { useRef, useState } from 'react';
import { Search, Plus, Pencil, Trash2, CheckCircle2, CalendarDays, BookOpen, Users, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import { WeeklyTimetable } from '@/components/scheduling/WeeklyTimetable.jsx';
import { weekdayLabel } from '@/lib/weekdays';
import { identityOptions, duplicateIdentity, eligibleOffering, offeringEligibilityIssue, sessionGroups, assignmentIssues, timetableSchedule, scheduleIssues, majorDisplayLabel, studyGroupFieldMode, remainingSlotSeats, conflictingSlot, partialSessionGroups, updateTemplateIdentity, templateCohortChanged, commitTemplateIdentity, sessionSelectionProgress, templateTimetableBounds } from './templateBuilderPolicy.js';

// Search is separate from the committed value. Free text never becomes a selection.
function SearchSelect({ label, value, options, onChange, disabled, format = v=>v }) {
  const [query,setQuery]=useState(''); const [open,setOpen]=useState(false);
  return <div className="template-search-field" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
    <label className="text-sm font-medium" htmlFor={`template-search-${label}`}>{label}</label>
    <div className="template-search-input"><Search size={16} aria-hidden="true"/><Input id={`template-search-${label}`} autoComplete="off" disabled={disabled} value={open?query:format(value)} placeholder={`Search ${label.toLowerCase()}…`} aria-expanded={open} onFocus={()=>{setQuery('');setOpen(true);}} onChange={e=>{setQuery(e.target.value);setOpen(true);}} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);e.stopPropagation();} if(e.key==='Enter')e.preventDefault();}}/></div>
    {open&&!disabled&&<div className="template-search-results" aria-label={`${label} options`}>
      {options.filter(v=>format(v).toLowerCase().includes(query.toLowerCase())).map(v=><Button key={v} type="button" variant="ghost" className="justify-start" onClick={()=>{onChange(v);setOpen(false);}}>{format(v)}{v===value&&<CheckCircle2 size={14}/>}</Button>)}
      {!options.some(v=>format(v).toLowerCase().includes(query.toLowerCase()))&&<p className="p-2 text-sm text-muted-foreground">No matching options</p>}
    </div>}
  </div>;
}
// Dialogs are portalled to body, outside the workspace theme. Pass the same
// resolved theme tokens to the popup rather than changing global dialog styling.
function dialogTheme(element) {
  if (!element) return {};
  const computed=window.getComputedStyle(element);
  const tokens=['--acl-surface','--acl-surface-muted','--acl-line','--acl-ink','--foreground','--muted-foreground','--background','--popover','--popover-foreground','--border','--primary','--primary-foreground','--muted','--accent','--accent-foreground','--ring','--input','--destructive','--directory-espresso-header','--guc-preference-success-ring','--guc-preference-success-solid'];
  return Object.fromEntries(tokens.map(token=>[token,computed.getPropertyValue(token).trim()]).filter(([,value])=>value));
}
function SlotDialog({ offering, assignments, offerings, form, onClose, onConfirm, theme }) {
  const original=assignments.find(a=>String(a.courseOfferingId)===String(offering._id));
  const [ids,setIds]=useState(original?.assignedSlotIds.map(String)??[]);
  const types=sessionGroups(offering); const [active,setActive]=useState(types[0]?.type);
  const others=assignments.filter(a=>String(a.courseOfferingId)!==String(offering._id));
  const candidate={courseOfferingId:String(offering._id),assignedSlotIds:ids};
  const issues=assignmentIssues(offering,ids);
  const existingIssues=scheduleIssues(others,offerings,form);
  const newIssues=scheduleIssues([...others,candidate],offerings,form).filter(issue=>!existingIssues.includes(issue));
  const eligibilityIssue=offeringEligibilityIssue(offering,form);
  // Allow a local slot repair on an existing selection; the full template still
  // cannot be saved until its offering eligibility and all conflicts are resolved.
  const blockingIssues=newIssues.filter(issue=>!(original&&eligibilityIssue&&issue===`${offering.courseId?.courseCode??'Course'}: ${eligibilityIssue}`));
  const complete=!issues.length&&!blockingIssues.length;
  const warnings=partialSessionGroups(offering,ids);
  const slots=(offering.slots??[]).filter(s=>s.type===active).sort((a,b)=>Number(String(b.groupNumber)===String(form.studyGroupNumber))-Number(String(a.groupNumber)===String(form.studyGroupNumber))||Number(a.day)-Number(b.day)||String(a.startTime).localeCompare(String(b.startTime)));
  const progress=sessionSelectionProgress(offering,ids,active);
  const sessionLabel=type=>type.charAt(0)+type.slice(1).toLowerCase();
  const next=progress.next;
  const toggle=id=>setIds(old=>old.includes(id)?old.filter(v=>v!==id):[...old,id]);
  return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="template-slot-dialog template-slot-dialog--table" style={theme}>
    <DialogHeader><DialogTitle>Select course slots</DialogTitle><DialogDescription>{offering.courseId?.courseCode} · {offering.courseId?.name}</DialogDescription></DialogHeader>
    <DirectoryTabs variant="academic" label="Session type" selectedId={active} onSelect={setActive} views={types.map(t=>({id:t.type,label:t.type.charAt(0)+t.type.slice(1).toLowerCase(),icon:({LECTURE:BookOpen,TUTORIAL:Users,LAB:FlaskConical})[t.type],count:(offering.slots??[]).some(s=>s.type===t.type&&ids.includes(String(s._id)))?'✓':undefined,countTone:'success'}))}/>
    <div className="template-slot-options">
      <p className="text-sm text-muted-foreground">Select the meetings to include in the schedule. Group numbers are shown for reference.</p>
      <div className="template-slot-table-frame"><table className="template-slot-table"><thead><tr>{['Select','Day','Time','Group','Room','Seats left'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{slots.map(s=>{
        const id=String(s._id),checked=ids.includes(id),seats=remainingSlotSeats(s);
        const conflict=conflictingSlot(s,[...others,{...candidate,assignedSlotIds:ids.filter(v=>v!==id)}],offerings);
        return <tr key={id} data-selected={checked} data-conflict={Boolean(conflict)} onClick={event=>{if(event.target.closest('input'))return;if(checked||!conflict)toggle(id);}}><td><input type="checkbox" aria-label={`Select ${weekdayLabel(s.day)} ${s.startTime} to ${s.endTime}, group ${s.groupNumber}`} checked={checked} disabled={!checked&&Boolean(conflict)} onChange={()=>toggle(id)}/></td><td>{weekdayLabel(s.day)}</td><td>{s.startTime}–{s.endTime}</td><td>{s.groupNumber}</td><td>{s.room}{conflict&&<small className="template-slot-warning">Conflicts with {conflict}</small>}</td><td><span className="template-slot-capacity" data-full={seats===0} data-unknown={seats==null}>{seats??'—'}</span>{seats===0&&<small className="template-slot-warning">Full</small>}</td></tr>;
      })}</tbody></table>{!slots.length&&<p className="p-3 text-sm">No slots available.</p>}</div>
      {warnings.map(w=><p key={w} className="template-slot-warning" role="status">{w}</p>)}
      {eligibilityIssue&&<p className="template-slot-warning" role="status">{eligibilityIssue}. Remove or replace this offering before saving the template.</p>}
      {ids.length>0&&blockingIssues.filter(i=>!i.includes('Select at least one')).map(i=><p key={i} className="template-slot-warning" role="status">{i}</p>)}
    </div>
    <div className="template-slot-footer">
      <div aria-live="polite">
        <strong>{progress.completed} of {progress.total} session types configured</strong>
        <p className="text-sm text-muted-foreground">{progress.missing.length?`${progress.missing.map(sessionLabel).join(', ')} remaining`:complete?(eligibilityIssue?'Slots ready. Offering eligibility still needs attention.':'All required session types selected.'):'Resolve validation issues before continuing.'}</p>
        <p className="text-sm text-muted-foreground">{ids.length} {ids.length===1?'slot':'slots'} selected</p>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        {progress.missing.length>0?<Button type="button" disabled={!next} onClick={()=>setActive(next)}>{next?`Next: ${sessionLabel(next)}`:`Select ${sessionLabel(active)} slots`}</Button>:<Button type="button" disabled={!complete} onClick={()=>onConfirm(candidate)}>{original?'Update slots':'Add to schedule'}</Button>}
      </div>
    </div>
  </DialogContent></Dialog>;
}
export default function TemplateScheduleBuilder({ form, setForm, directory, offerings, templates, editingTemplate, recovery, onOpenExisting, saving, error, onCancel, onSubmit, canCancel=true }) {
  const workspaceRef=useRef(null);
  const [building,setBuilding]=useState(Boolean(editingTemplate));
  const [builtIdentity,setBuiltIdentity]=useState(null);
  const [confirmIdentityChange,setConfirmIdentityChange]=useState(false);
  const [removeTarget,setRemoveTarget]=useState(null);
  const [newGroup,setNewGroup]=useState(false);
  const [view,setView]=useState(editingTemplate?'selected':'available');
  const [search,setSearch]=useState(''); const [active,setActive]=useState(null); const [review,setReview]=useState(false);
  const options=identityOptions(directory,offerings,templates,form);
  const groupMode=studyGroupFieldMode(form.semester,options.groups,form.studyGroupNumber,newGroup);
  const duplicate=!editingTemplate&&duplicateIdentity(templates,form);
  const validIdentity=Boolean(form.major&&Number.isSafeInteger(Number(form.semester))&&/^[1-9]\d*$/.test(form.semester)&&/^[1-9]\d*$/.test(form.studyGroupNumber)&&Number.isSafeInteger(Number(form.studyGroupNumber)));
  const updateIdentity=(name,value)=>setForm(old=>updateTemplateIdentity(old,name,value));
  const buildSchedule=(confirmed=false)=>{
    if(!validIdentity||duplicate||saving)return;
    const changed=templateCohortChanged(builtIdentity,form);
    if(changed&&form.courseAssignments.length&&!confirmed){setConfirmIdentityChange(true);return;}
    setConfirmIdentityChange(false);
    if(changed){setForm(old=>commitTemplateIdentity(builtIdentity,old));setView('available');setSearch('');}
    setBuiltIdentity({major:form.major,semester:form.semester,studyGroupNumber:form.studyGroupNumber});
    setBuilding(true);
  };
  const assignments=form.courseAssignments;
  const selectedIds=new Set(assignments.map(a=>String(a.courseOfferingId)));
  const selectedCourseIds=new Set(offerings.filter(o=>selectedIds.has(String(o._id))).map(o=>String(o.courseId?._id??o._id)));
  const available=offerings.filter(o=>eligibleOffering(o,form)&&!selectedIds.has(String(o._id))&&!selectedCourseIds.has(String(o.courseId?._id??o._id)));
  const selected=assignments.map(a=>offerings.find(o=>String(o._id)===String(a.courseOfferingId))??{_id:a.courseOfferingId,courseId:{courseCode:'Unavailable offering',name:String(a.courseOfferingId)}});
  const shown=(view==='available'?available:selected).filter(o=>`${o.courseId?.courseCode} ${o.courseId?.name}`.toLowerCase().includes(search.toLowerCase()));
  const issues=scheduleIssues(assignments,offerings,form);
  const credits=selected.reduce((sum,o)=>sum+(Number(o.courseId?.creditHours)||0),0);
  const ready=validIdentity&&!duplicate&&assignments.length>0&&!issues.length&&!saving;
  const remove=id=>setForm(old=>({...old,courseAssignments:old.courseAssignments.filter(a=>String(a.courseOfferingId)!==String(id))}));
  return <div className="template-builder" ref={workspaceRef}>
    {!building?<section className="template-builder-card"><h2>Template details</h2><p className="text-sm text-muted-foreground">Choose the major, semester and study group before building the schedule.</p>
      <div className="schedule-templates-fields"><SearchSelect label="Major" value={form.major} options={options.majors} format={majorDisplayLabel} disabled={Boolean(recovery)||saving} onChange={v=>{updateIdentity('major',v);setNewGroup(false);}}/>
      <SearchSelect label="Semester" value={form.semester} options={options.semesters} disabled={!form.major||Boolean(recovery)||saving} onChange={v=>{updateIdentity('semester',v);setNewGroup(false);}}/>
      {groupMode === 'new' ? <div className="template-search-field">
        <label className="text-sm font-medium" htmlFor="template-new-study-group">Study group</label>
        <Input id="template-new-study-group" autoFocus={newGroup} type="number" min="1" step="1" placeholder="Enter new group number" disabled={saving} value={form.studyGroupNumber} onChange={e=>updateIdentity('studyGroupNumber',e.target.value)}/>
        {options.groups.length ? <Button type="button" variant="ghost" size="sm" className="template-group-switch" disabled={saving} onClick={()=>{setNewGroup(false);updateIdentity('studyGroupNumber','');}}>Choose existing group instead</Button> : <p className="template-group-hint text-sm text-muted-foreground">No existing study groups for this major and semester.</p>}
      </div> : <div className="template-group-field">
        <SearchSelect label="Study group" value={form.studyGroupNumber} options={options.groups} disabled={groupMode==='disabled'||saving} onChange={v=>updateIdentity('studyGroupNumber',v)}/>
        {groupMode==='search'&&<Button type="button" variant="ghost" size="sm" className="template-group-switch" disabled={saving} onClick={()=>{setNewGroup(true);updateIdentity('studyGroupNumber','');}}><Plus size={16}/> Create new group</Button>}
      </div>}
      </div>
      {duplicate&&<div className="flex flex-wrap items-center gap-2"><p role="alert">A template already exists for this group.</p>{!recovery&&<Button type="button" variant="outline" onClick={()=>{if(!assignments.length||window.confirm('Opening another template will discard the current course selections. Continue?'))onOpenExisting(duplicate);}}>Open existing template</Button>}</div>}
      <div className="flex justify-end gap-2">{canCancel&&<Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}<Button type="button" disabled={!validIdentity||Boolean(duplicate)||saving} onClick={()=>buildSchedule()}>{builtIdentity?'Return to schedule':'Build schedule'}</Button></div>
    </section>:<>
      <section className="template-builder-card"><div className="flex flex-wrap justify-between items-center gap-2"><div><strong>{assignments.length} {assignments.length===1?'course':'courses'} configured</strong><p className="text-sm text-muted-foreground">{issues.length?`${issues.length} validation issues`:assignments.length?'No detected conflicts':'Add at least one course'}</p></div><div className="flex gap-2">{canCancel&&<Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>}<Button type="button" disabled={!ready} onClick={()=>setReview(true)}>Review & save</Button></div></div>{issues.length>0&&<ul className="text-sm text-destructive">{issues.map(i=><li key={i}>{i}</li>)}</ul>}{error&&<p role="alert" className="text-destructive">{error}</p>}</section>
      <div className="template-builder-workspace"><section className="template-builder-card">
        <h2>Courses</h2>
        <div className="grid min-w-0 gap-1">
          <h3 className="text-sm font-semibold">{majorDisplayLabel(form.major)} · Semester {form.semester} · Group {form.studyGroupNumber}</h3>
          <p className="text-sm text-muted-foreground">{assignments.length} {assignments.length===1?'course':'courses'} · {credits} Cr{editingTemplate?` · ${editingTemplate.publicationStatus}`:''}</p>
        </div>
        {!editingTemplate&&!recovery&&<Button type="button" variant="outline" className="w-full whitespace-normal h-auto min-h-9" disabled={saving} onClick={()=>setBuilding(false)}><Pencil size={15}/> Change template details</Button>}
        <div className="border-t" style={{borderColor:'var(--acl-line)'}} aria-hidden="true"/>
        <DirectoryTabs variant="academic" label="Course list" selectedId={view} onSelect={v=>{setView(v);setSearch('');}} views={[{id:'available',label:'Available',count:available.length},{id:'selected',label:'Selected',count:selected.length}]}/><Input aria-label="Search courses" placeholder="Search course code or name" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="template-course-list">{shown.map(o=><div className="template-course-item" key={o._id}><div className="min-w-0"><strong>{o.courseId?.courseCode}</strong><p>{o.courseId?.name}</p>{view==='selected'&&<small>{issues.some(issue=>issue.startsWith(`${o.courseId?.courseCode}:`)||issue.startsWith(`${o.courseId?.courseCode} conflicts with`)||issue.includes(` conflicts with ${o.courseId?.courseCode} on day `))?'Needs attention':'Slots configured'}</small>}</div><div className="flex flex-wrap gap-1"><Button type="button" variant="outline" size="sm" disabled={saving||!offerings.some(x=>String(x._id)===String(o._id))} onClick={()=>setActive(o)}>{view==='available'?<Plus size={15}/>:<Pencil size={15}/>} {view==='available'?'Add':'Slots'}</Button>{view==='selected'&&<Button type="button" variant="ghost" size="icon" aria-label={`Remove ${o.courseId?.courseCode}`} disabled={saving} onClick={()=>setRemoveTarget(o)}><Trash2 size={16}/></Button>}</div></div>)}{!shown.length&&<p className="text-sm text-muted-foreground">No matching {view} courses.</p>}</div></section>
      <div className="min-w-0"><WeeklyTimetable builderMode timeBounds={templateTimetableBounds(offerings)} schedule={timetableSchedule(assignments,offerings)} title="Weekly schedule" emptyMessage="Add courses and configure their slots to build the weekly schedule." onSelectEvent={event=>{const o=offerings.find(o=>String(o._id)===String(event.courseOfferingId));if(o&&!saving)setActive(o);}}/></div></div>
    </>}
    {active&&<SlotDialog theme={dialogTheme(workspaceRef.current)} key={active._id} offering={active} assignments={assignments} offerings={offerings} form={form} onClose={()=>setActive(null)} onConfirm={candidate=>{setForm(old=>({...old,courseAssignments:[...old.courseAssignments.filter(a=>String(a.courseOfferingId)!==String(candidate.courseOfferingId)),candidate]}));setActive(null);setView('selected');setSearch('');}}/>}
    {confirmIdentityChange&&<AlertDialog open onOpenChange={open=>{if(!open)setConfirmIdentityChange(false);}}>
      <AlertDialogContent style={dialogTheme(workspaceRef.current)}>
        <AlertDialogHeader className="confirmation-header-inline">
          <AlertDialogTitle>Change template details?</AlertDialogTitle>
          <AlertDialogDescription>Changing the major or semester will clear all selected courses and slots.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" onClick={()=>setConfirmIdentityChange(false)}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive" disabled={saving||!validIdentity||Boolean(duplicate)} onClick={()=>buildSchedule(true)}>Confirm change</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
    {removeTarget&&<AlertDialog open onOpenChange={open=>{if(!open)setRemoveTarget(null);}}>
      <AlertDialogContent style={dialogTheme(workspaceRef.current)}>
        <AlertDialogHeader className="confirmation-header-inline">
          <AlertDialogTitle>Remove course?</AlertDialogTitle>
          <AlertDialogDescription>Remove {removeTarget.courseId?.courseCode} from the selected courses?</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" onClick={()=>setRemoveTarget(null)}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive" disabled={saving} onClick={()=>{if(!saving){remove(removeTarget._id);setRemoveTarget(null);}}}>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
    {review&&<Dialog open onOpenChange={open=>{if(!open&&!saving)setReview(false);}}><DialogContent className="template-slot-dialog" style={dialogTheme(workspaceRef.current)} showCloseButton={!saving}><DialogHeader><DialogTitle>Review template</DialogTitle><DialogDescription>{majorDisplayLabel(form.major)} · Semester {form.semester} · Group {form.studyGroupNumber}</DialogDescription></DialogHeader><p>{assignments.length} courses · {credits} Cr</p><p className="flex items-center gap-2"><CalendarDays size={16}/> Review the weekly timetable before saving.</p>{error&&<p role="alert" className="text-destructive">{error}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={()=>setReview(false)}>Continue editing</Button><Button type="button" disabled={!ready} onClick={onSubmit}>{saving?'Saving…':editingTemplate?'Save changes':'Save draft'}</Button></div></DialogContent></Dialog>}
  </div>;
}
