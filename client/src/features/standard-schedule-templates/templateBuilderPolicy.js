import { majorDisplayLabel, templateFieldOptions } from './templateFieldOptions.js';
const id = value => String(value?._id ?? value ?? '');
const majorKey = value => String(value ?? '').trim().toLowerCase();
const sameMajor = (a,b) => majorKey(a) === majorKey(b);
const numbers = values => [...new Set(values.map(String).filter(v => /^[1-9]\d*$/.test(v)))].sort((a,b)=>Number(a)-Number(b));
export function identityOptions(directory, offerings, templates, form) {
  const cohorts = [...offerings.flatMap(o=>o.eligibleGroups ?? []), ...templates];
  const matching = cohorts.filter(c=>sameMajor(c.major,form.major));
  return { majors: templateFieldOptions(directory, offerings, templates, form).majors,
    semesters: numbers([...matching.map(c=>c.semester), ...(form.semester?[form.semester]:[])]),
    groups: numbers([...templates.filter(t=>sameMajor(t.major,form.major)&&Number(t.semester)===Number(form.semester)).map(t=>t.studyGroupNumber)]) };
}
// Only persisted matching templates count as existing groups. A typed number is not an option.
export function studyGroupFieldMode(semester, existingGroups, selectedGroup, explicitlyNew = false) {
  if (!semester) return 'disabled';
  return explicitlyNew || !existingGroups.length || (selectedGroup && !existingGroups.includes(String(selectedGroup))) ? 'new' : 'search';
}
// Identity changes are staged until the user returns to the builder.
export function updateTemplateIdentity(form, field, value) {
  const same = field === 'major' ? sameMajor(form[field], value) : String(form[field] ?? '') === String(value ?? '');
  if (same) return form;
  return {...form, [field]:value, ...(field === 'major' ? {semester:'',studyGroupNumber:''} : field === 'semester' ? {studyGroupNumber:''} : {})};
}
export function templateCohortChanged(previous, next) {
  return Boolean(previous && (!sameMajor(previous.major,next.major) || Number(previous.semester)!==Number(next.semester)));
}
export function commitTemplateIdentity(previous, form) {
  return templateCohortChanged(previous,form) ? {...form,courseAssignments:[]} : form;
}
export function duplicateIdentity(templates, form, editingId) {
  return templates.find(t=>id(t)!==id(editingId)&&sameMajor(t.major,form.major)&&Number(t.semester)===Number(form.semester)&&Number(t.studyGroupNumber)===Number(form.studyGroupNumber));
}
export function offeringEligibilityIssue(o, form) {
  if (!o) return 'Offering unavailable';
  if (!o.isPublished) return 'Offering is unpublished';
  if (!form.major || !form.semester) return 'Select major and semester first';
  if (o.eligibleGroups?.length && !o.eligibleGroups.some(c=>sameMajor(c.major,form.major)&&Number(c.semester)===Number(form.semester))) {
    return `Not eligible for ${majorDisplayLabel(form.major)} semester ${form.semester}`;
  }
  return null;
}
export function eligibleOffering(o, form) {
  return !offeringEligibilityIssue(o, form);
}
export function sessionGroups(offering) {
  const types = new Map();
  for(const slot of offering?.slots ?? []) {
    if(!types.has(slot.type)) types.set(slot.type,new Map());
    const groups=types.get(slot.type); const key=String(slot.groupNumber);
    if(!groups.has(key)) groups.set(key,[]); groups.get(key).push(slot);
  }
  return [...types].map(([type,groups])=>({type,groups:[...groups].map(([group,slots])=>({group,slots}))}));
}
export function selectedSlots(offering, ids) {return (offering?.slots ?? []).filter(s=>ids.map(String).includes(id(s)));}
// Navigation guidance does not replace assignment or conflict validation.
export function sessionSelectionProgress(offering, ids, active) {
  const types=sessionGroups(offering).map(t=>t.type);
  const chosen=selectedSlots(offering,ids);
  const missing=types.filter(type=>!chosen.some(s=>s.type===type));
  return {total:types.length, completed:types.length-missing.length, missing,
    next:missing.includes(active)?null:missing[0]??null};
}
export function assignmentIssues(offering, ids) {
  if(!offering) return ['Offering unavailable'];
  const chosen=selectedSlots(offering,ids); const issues=[];
  if(!chosen.length || chosen.length!==ids.length) issues.push('Select valid slots');
  for(const {type} of sessionGroups(offering)) {
    if(!chosen.some(s=>s.type===type)) issues.push(`Select at least one ${type.toLowerCase()} slot`);
  }
  return issues;
}
const minute = time => { const parts=String(time??'').split(':').map(Number); return parts.length===2?parts[0]*60+parts[1]:NaN; };
// Stable bounds from the term catalogue, not the currently selected meetings.
export function templateTimetableBounds(offerings) {
  let startMinute = 8 * 60, endMinute = 18 * 60;
  for (const offering of offerings) {
    for (const slot of offering.slots ?? []) {
      const start = minute(slot.startTime), end = minute(slot.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 1440 || end <= start || !Number.isInteger(Number(slot.day)) || Number(slot.day) < 1 || Number(slot.day) > 7) continue;
      startMinute = Math.min(startMinute, Math.floor(start / 60) * 60);
      endMinute = Math.max(endMinute, Math.ceil(end / 60) * 60);
    }
  }
  return { startMinute, endMinute };
}
export function remainingSlotSeats(slot) {
  if (slot.maximumCapacity == null || slot.assignedStudentCount == null) return null;
  const max=Number(slot.maximumCapacity), assigned=Number(slot.assignedStudentCount);
  return Number.isFinite(max)&&Number.isFinite(assigned)?Math.max(0,max-assigned):null;
}
export function conflictingSlot(slot, assignments, offerings) {
  const start=minute(slot.startTime), end=minute(slot.endTime);
  return timetableSchedule(assignments,offerings).courses.find(c=>c.slots.some(s=>
    String(s.slotId)!==id(slot)&&Number(s.day)===Number(slot.day)&&start<s.endMinute&&s.startMinute<end
  ))?.courseCode ?? null;
}
export function partialSessionGroups(offering, ids) {
  return sessionGroups(offering).flatMap(({type,groups})=>groups.filter(g=>g.slots.some(s=>ids.includes(id(s)))&&!g.slots.every(s=>ids.includes(id(s)))).map(g=>`${type.charAt(0)+type.slice(1).toLowerCase()} group ${g.group} has additional meetings not selected.`));
}
export function timetableSchedule(assignments, offerings) {
  return {state:'DRAFT', courses:assignments.flatMap(a=>{const o=offerings.find(o=>id(o)===id(a.courseOfferingId)); if(!o)return [];return [{courseOfferingId:id(o),courseCode:o.courseId?.courseCode,courseName:o.courseId?.name,slots:selectedSlots(o,a.assignedSlotIds).map(s=>({...s,slotId:id(s),startMinute:minute(s.startTime),endMinute:minute(s.endTime)}))}];})};
}
export function scheduleIssues(assignments, offerings, form) {
  const issues=[]; const courseIds=new Set();
  for(const a of assignments){const o=offerings.find(o=>id(o)===id(a.courseOfferingId)); const label=o?.courseId?.courseCode??'Course';
    const eligibilityIssue=offeringEligibilityIssue(o,form);
    if(eligibilityIssue) issues.push(`${label}: ${eligibilityIssue}`);
    if(o){const key=id(o.courseId)||id(o);if(courseIds.has(key))issues.push(`${label}: duplicate course`);courseIds.add(key);}
    issues.push(...assignmentIssues(o,a.assignedSlotIds).map(issue=>`${label}: ${issue}`));
  }
  const slots=timetableSchedule(assignments,offerings).courses.flatMap(c=>c.slots.map(s=>({...s,code:c.courseCode})));
  for(let i=0;i<slots.length;i++) {const a=slots[i]; if(!Number.isInteger(Number(a.day))||Number(a.day)<1||Number(a.day)>7||!Number.isFinite(a.startMinute)||!Number.isFinite(a.endMinute)||a.startMinute<0||a.endMinute>1440||a.endMinute<=a.startMinute)issues.push(`${a.code}: invalid meeting time`);
    for(const b of slots.slice(i+1)) if(Number(a.day)===Number(b.day)&&a.startMinute<b.endMinute&&b.startMinute<a.endMinute) issues.push(`${a.code} conflicts with ${b.code} on day ${a.day}`);
  }
  return [...new Set(issues)];
}
export { majorDisplayLabel };
