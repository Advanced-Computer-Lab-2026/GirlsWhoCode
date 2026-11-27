import { ChevronDown, ChevronUp, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { createOffering } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, OfferingError, SlotFields } from './CourseOfferingFields';
import { OfferingLookupSelect } from './OfferingLookupSelect';
import { useOfferingLookups } from './useOfferingLookups';
import { toEligibleGroups, toSlotInput } from './offeringFormValues';
import { DAYS } from './offeringPresentation';
import { TeachingGroupTabs, TeachingSlotIcon, teachingTypeLabel } from './TeachingGroupTabs';

const SLOT_TYPE_OPTIONS = ['LECTURE', 'TUTORIAL', 'LAB'].map((type) => ({ value: type, label: type.charAt(0) + type.slice(1).toLowerCase() }));

const newSlot = (type = 'LECTURE') => ({ key: crypto.randomUUID(), type, groupNumber: 1,
  instructorIds: [], day: 1, startTime: '09:00', endTime: '11:00', room: '', maximumCapacity: 30 });

// Client-side field errors use the same { field, message } shape as API validation.
function validateOfferingFields({ courseId, termId, groups, slots, lookups }) {
  const details = [];
  const add = (field, message) => details.push({ field, message });
  if (!courseId || !lookups.courses.values.some((course) => course._id === courseId)) add('body.courseId', 'Select a catalogue course.');
  if (!termId || !lookups.terms.values.some((term) => term._id === termId)) add('body.termId', 'Select an academic term.');
  groups.forEach((group, index) => {
    if (!group.major.trim()) add(`body.eligibleGroups.${index}.major`, 'Major is required.');
    if (String(group.semester).trim() === '' || !Number.isInteger(Number(group.semester)) || Number(group.semester) < 1)
      add(`body.eligibleGroups.${index}.semester`, 'Enter a positive whole-number semester.');
  });
  slots.forEach((slot, index) => {
    const field = (name) => `body.slots.${index}.${name}`;
    if (!['LECTURE', 'TUTORIAL', 'LAB'].includes(slot.type)) add(field('type'), 'Choose a slot type.');
    if (String(slot.groupNumber).trim() === '' || !Number.isInteger(Number(slot.groupNumber)) || Number(slot.groupNumber) < 1)
      add(field('groupNumber'), 'Enter a positive whole-number group.');
    if (!Number.isInteger(Number(slot.day)) || Number(slot.day) < 1 || Number(slot.day) > 7) add(field('day'), 'Choose a day.');
    if (!slot.room.trim()) add(field('room'), 'Room is required.');
    if (!slot.startTime) add(field('startTime'), 'Start time is required.');
    if (!slot.endTime) add(field('endTime'), 'End time is required.');
    if (slot.startTime && slot.endTime && slot.startTime >= slot.endTime)
      add(field('endTime'), 'End time must be after start time.');
    if (String(slot.maximumCapacity).trim() === '' || !Number.isInteger(Number(slot.maximumCapacity)) || Number(slot.maximumCapacity) < 0)
      add(field('maximumCapacity'), 'Enter a valid non-negative whole-number capacity.');
    if (!slot.instructorIds.length || slot.instructorIds.some((id) => !lookups.instructors.values.some((instructor) => instructor._id === id)))
      add(field('instructorIds'), 'Select at least one valid instructor.');
  });
  return details;
}

export function CreateCourseOfferingForm() {
  const navigate = useNavigate();
  const lookups = useOfferingLookups();
  const [courseId, setCourseId] = useState('');
  const [termId, setTermId] = useState('');
  const [groups, setGroups] = useState(() => [{ key: crypto.randomUUID(), major: '', semester: 1 }]);
  const [activeType, setActiveType] = useState('LECTURE');
  const [slots, setSlots] = useState(() => [newSlot()]);
  const [expandedSlotKey, setExpandedSlotKey] = useState(() => null);
  const [slotToRemove, setSlotToRemove] = useState(null);
  const selectedSlot = slots.find((slot) => slot.key === slotToRemove);
  const [isPublished, setIsPublished] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  const activeSlotKey = expandedSlotKey ?? slots[0]?.key;
  const addSlot = () => {
    const slot = newSlot(activeType);
    setSlots((items) => [...items, slot]);
    setExpandedSlotKey(slot.key);
  };
  const removeSlot = (key) => {
    if (slots.length <= 1) return;
    const remaining = slots.filter((slot) => slot.key !== key);
    setSlots(remaining);
    if (activeSlotKey === key) setExpandedSlotKey(remaining[0]?.key ?? null);
  };
  useEffect(() => () => request.current?.abort(), []);
  // Remove the edited field's error while retaining messages for other fields.
  const clearFieldError = (field) => setError((previous) => {
    if (!previous?.details?.length) return previous;
    const details = previous.details.filter((detail) => detail.field !== field);
    return details.length ? { ...previous, details } : null;
  });
  async function submit(event) {
    event.preventDefault();
    if (request.current || !lookupsReady) return;
    const details = validateOfferingFields({ courseId, termId, groups, slots, lookups });
    if (details.length) {
      setError({ code: 'CLIENT_VALIDATION', details });
      // The first invalid slot must be visible even when its accordion was closed.
      const firstInvalidSlot = details.find((detail) => detail.field.startsWith('body.slots.'));
      if (firstInvalidSlot) {
        const index = Number(firstInvalidSlot.field.split('.')[2]);
        if (slots[index]) { setActiveType(slots[index].type); setExpandedSlotKey(slots[index].key); }
      }
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setError(null);
    try {
      const response = await createOffering({
        courseId: courseId.trim(), termId: termId.trim(), isPublished,
        eligibleGroups: toEligibleGroups(groups), slots: slots.map(toSlotInput),
      }, { signal: controller.signal });
      if (!controller.signal.aborted) navigate(`/admin/course-offerings/view?${new URLSearchParams({ termId: response.data.academicTermId, offeringId: response.data._id })}`, { state: { courseOfferingCreated: true } });
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure);
        const slotIndex = failure?.details?.map((detail) => /(?:body\.)?slots\.(\d+)\./.exec(detail.field ?? '')).find(Boolean)?.[1];
        if (slotIndex !== undefined && slots[Number(slotIndex)]) { setActiveType(slots[Number(slotIndex)].type); setExpandedSlotKey(slots[Number(slotIndex)].key); }
      }
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }
  const lookupsReady = ['courses', 'terms', 'instructors'].every((key) => lookups[key].status === 'success');
  const lookupProps = key => ({ status: lookups[key].status, failure: lookups[key].error, retry: lookups.retry, error });
  return <section className="co-form-card" aria-label="Create course offering">
    <form noValidate onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending} className="co-create-fields space-y-4">
        <legend className="sr-only">New course offering</legend>
        <section aria-label="Course and term" className="co-form-section space-y-3">
          <h2 className="text-lg font-semibold">Offering Identity</h2>
          <div className="grid gap-4 sm:grid-cols-2">
          <OfferingLookupSelect {...lookupProps('courses')} label="Catalogue course" field="body.courseId" value={courseId} onChange={(value) => { setCourseId(value); clearFieldError('body.courseId'); }}
            options={lookups.courses.values.map(course => ({value:course._id, label:`${course.courseCode} — ${course.name}`}))} />
          <OfferingLookupSelect {...lookupProps('terms')} label="Academic term" field="body.termId" value={termId} onChange={(value) => { setTermId(value); clearFieldError('body.termId'); }}
            options={lookups.terms.values.map(term => ({value:term._id, label:`${term.season.charAt(0)}${term.season.slice(1).toLowerCase()} ${term.academicYear}`}))} />
          </div>
          <div className="co-create-publication">
            <label htmlFor="co-publish-on-create"><input id="co-publish-on-create" name="isPublished" type="checkbox" aria-describedby="co-create-publication-help" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} /> Publish on creation</label>
            <p id="co-create-publication-help" className="text-xs text-muted-foreground">Optional. Unchecked offerings remain unpublished for review.</p>
          </div>
        </section>
        <EligibleGroupsFields groups={groups} setGroups={setGroups} error={error} onFieldChange={clearFieldError} />
        <section aria-label="Teaching slots" className="co-form-section co-teaching-section space-y-3">
          <div className="co-teaching-heading">
            <div>
              <h2 className="co-teaching-title">Teaching Slots</h2>
              <p className="text-xs text-muted-foreground">Configure lecture, tutorial and lab meetings.</p>
            </div>
          </div>
          <TeachingGroupTabs slots={slots} value={activeType} onChange={setActiveType} disabled={pending}>{type => <>
          {!slots.some(slot => slot.type === type) && <p className="co-empty-message">No {teachingTypeLabel(type).toLowerCase()} slots added yet.</p>}
          <div className="co-slot-accordion">
            {slots.map((slot, index) => {
              if (slot.type !== type) return null;
              const isExpanded = activeSlotKey === slot.key;
              const day = DAYS[Number(slot.day) - 1] ?? 'Day not set';
              const slotLabel = `Slot ${index + 1}: ${slot.type}, group ${slot.groupNumber}`;
              const panelId = `co-slot-content-${slot.key}`;
              return <div key={slot.key} className="co-create-slot">
                <div className="co-create-slot-toggle">
                  <button type="button" className="co-slot-expand" aria-expanded={isExpanded} aria-controls={panelId} onClick={() => setExpandedSlotKey(isExpanded ? '' : slot.key)}>
                    <TeachingSlotIcon type={slot.type} />
                    <strong>Group {slot.groupNumber}</strong>
                    {!isExpanded && <span className="co-slot-summary">{day} · {slot.startTime}–{slot.endTime}</span>}
                  </button>
                  <div className="co-slot-actions">
                    <span className="co-slot-number">Slot {index + 1}</span>
                    <Button type="button" variant="destructive" size="icon" className="co-slot-trash" disabled={slots.length <= 1} aria-label={`Remove ${slotLabel}`} title={`Remove ${slotLabel}`} onClick={() => setSlotToRemove(slot.key)}><Trash2 className="size-4" aria-hidden="true" /></Button>
                    <button type="button" className="co-slot-chevron" aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${slotLabel}`} aria-expanded={isExpanded} aria-controls={panelId} onClick={() => setExpandedSlotKey(isExpanded ? '' : slot.key)}>{isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}</button>
                  </div>
                </div>
                <fieldset id={panelId} className="co-create-slot-content" disabled={!isExpanded} hidden={!isExpanded}>
                  <SlotFields slot={slot} prefix={`body.slots.${index}`} error={error} onChange={(field, value) =>
                    { clearFieldError(`body.slots.${index}.${field}`); setSlots((items) => items.map((item) => item.key === slot.key ? { ...item, [field]: value } : item)); }}
                    slotTypeControl={<OfferingLookupSelect {...lookupProps('courses')} label="Slot type" field={`body.slots.${index}.type`} value={slot.type}
                      onChange={value => { clearFieldError(`body.slots.${index}.type`); setActiveType(value); setSlots(items => items.map(item => item.key === slot.key ? {...item, type:value} : item)); }}
                      options={SLOT_TYPE_OPTIONS} />}
                    dayControl={<OfferingLookupSelect {...lookupProps('courses')} label="Day" field={`body.slots.${index}.day`} value={String(slot.day)}
                      onChange={value => { clearFieldError(`body.slots.${index}.day`); setSlots(items => items.map(item => item.key === slot.key ? {...item, day:value} : item)); }}
                      options={DAYS.map((day, dayIndex) => ({value:String(dayIndex + 1), label:day}))} />}
                    instructorControl={<OfferingLookupSelect {...lookupProps('instructors')} label="Instructors" field={`body.slots.${index}.instructorIds`} multiple value={slot.instructorIds}
                      onChange={value => { clearFieldError(`body.slots.${index}.instructorIds`); setSlots(items => items.map(item => item.key === slot.key ? {...item, instructorIds:value} : item)); }}
                      options={lookups.instructors.values.map(instructor => ({value:instructor._id, label:instructor.fullName}))} />} />
                </fieldset>
              </div>;
            })}
          </div>
          <Button type="button" variant="outline" className="self-start" onClick={addSlot}><Plus className="size-4" aria-hidden="true" />Add {teachingTypeLabel(type)} Slot</Button>
          </>}</TeachingGroupTabs>
        </section>
        <div className="co-form-footer"><Button type="button" variant="outline" onClick={() => navigate('/admin/course-offerings/view')}>Cancel</Button><Button className="co-primary-action co-create-submit" type="submit" disabled={!lookupsReady || pending}>{pending ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}{pending ? 'Creating…' : 'Create Offering'}</Button></div>
      </fieldset>
    </form>
    <AlertDialog open={Boolean(slotToRemove)} onOpenChange={(open) => { if (!open && !pending) setSlotToRemove(null); }}>
      <AlertDialogContent className="admin-confirm-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Remove teaching slot?</AlertDialogTitle>
          <AlertDialogDescription>
            Remove {selectedSlot?.type?.toLowerCase() ?? 'this'} group {selectedSlot?.groupNumber ?? ''} from the new offering?
            {' '}This slot will not be included when you create the offering.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive" disabled={pending || !selectedSlot || slots.length <= 1}
            onClick={() => { removeSlot(slotToRemove); setSlotToRemove(null); }}>
            <Trash2 className="size-4" aria-hidden="true" />Remove slot
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <OfferingError error={error?.code === 'CLIENT_VALIDATION' ? null : error} inlineCreateFields />

  </section>;
}
