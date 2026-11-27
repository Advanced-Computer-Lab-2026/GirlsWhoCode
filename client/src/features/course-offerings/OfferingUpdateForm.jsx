import { ChevronDown, ChevronUp, LoaderCircle, Save, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { updateOffering, updateSlot, addOfferingSlot, deleteSlot } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, SlotFields } from './CourseOfferingFields';
import { OfferingLookupSelect } from './OfferingLookupSelect';
import { offeringChanges, slotChanges, toSlotInput } from './offeringFormValues';
import { DAYS } from './offeringPresentation';
import { TeachingGroupTabs, TeachingSlotIcon, teachingTypeLabel } from './TeachingGroupTabs';
import { useOfferingLookups } from './useOfferingLookups';

const TYPES = ['LECTURE', 'TUTORIAL', 'LAB'].map((type) => ({
  value: type, label: type.charAt(0) + type.slice(1).toLowerCase(),
}));
const DAY_OPTIONS = DAYS.map((day, index) => ({ value: String(index + 1), label: day }));
const freshSlot = (type = 'LECTURE') => ({ key: crypto.randomUUID(), type, groupNumber: 1,
  instructorIds: [], day: 1, startTime: '09:00', endTime: '11:00', room: '', maximumCapacity: 30 });

// Match Create Offering's inline error format, without exposing backend paths or codes.
function validateGroups(groups) {
  const details = [];
  groups.forEach((group, index) => {
    if (!group.major?.trim()) details.push({ field: `body.eligibleGroups.${index}.major`, message: 'Major is required.' });
    if (String(group.semester ?? '').trim() === '' || !Number.isInteger(Number(group.semester)) || Number(group.semester) < 1)
      details.push({ field: `body.eligibleGroups.${index}.semester`, message: 'Enter a positive whole-number semester.' });
  });
  return details;
}
function validateSlot(slot, assigned, instructors) {
  const details = [];
  const add = (field, message) => details.push({ field: `body.${field}`, message });
  if (!TYPES.some((option) => option.value === slot.type)) add('type', 'Choose a slot type.');
  if (String(slot.groupNumber ?? '').trim() === '' || !Number.isInteger(Number(slot.groupNumber)) || Number(slot.groupNumber) < 1)
    add('groupNumber', 'Enter a positive whole-number group number.');
  if (!Number.isInteger(Number(slot.day)) || Number(slot.day) < 1 || Number(slot.day) > 7) add('day', 'Choose a day.');
  if (!slot.room?.trim()) add('room', 'Room is required.');
  if (!slot.startTime) add('startTime', 'Start time is required.');
  if (!slot.endTime) add('endTime', 'End time is required.');
  if (slot.startTime && slot.endTime && slot.startTime >= slot.endTime) add('endTime', 'End time must be after start time.');
  if (String(slot.maximumCapacity ?? '').trim() === '' || !Number.isInteger(Number(slot.maximumCapacity)) || Number(slot.maximumCapacity) < assigned)
    add('maximumCapacity', `Capacity must be a whole number of at least ${assigned}.`);
  const instructorIds = slot.instructorIds ?? [];
  if (!instructorIds.length || instructorIds.some((id) => !instructors.includes(id)))
    add('instructorIds', 'Select at least one valid instructor.');
  return details;
}
const KNOWN_FIELDS = new Set(['type', 'groupNumber', 'day', 'startTime', 'endTime', 'room', 'instructorIds', 'maximumCapacity', 'isPublished']);
function safeFailure(failure, kind) {
  const details = (Array.isArray(failure?.details) ? failure.details : []).flatMap((detail) => {
    // Backends can return either body.room or body.slots.0.room; only display familiar fields.
    const suffix = String(detail?.field ?? '').replace(/^(?:body\.)?(?:slots\.\d+\.)?/, '');
    const eligible = /^eligibleGroups\.\d+\.(?:major|semester)$/.test(suffix);
    if (!KNOWN_FIELDS.has(suffix) && !eligible) return [];
    if ((kind === 'slot' && eligible) || (kind === 'offering' && !eligible && suffix !== 'isPublished')) return [];
    const knownMessages = {
      instructorIds: 'Review the selected instructors and their availability.',
      room: 'Review this room and its availability.',
      maximumCapacity: 'Capacity must not be below the number of assigned students.',
      type: 'Review the slot type.', groupNumber: 'Enter a valid group number.', day: 'Choose a valid day.',
      startTime: 'Review the start time.', endTime: 'Review the end time.',
      isPublished: 'This publication change cannot be completed while the offering is in use.',
    };
    return [{ field: `body.${suffix}`, message: knownMessages[suffix] ?? (suffix.endsWith('.major') ? 'Enter a valid major.' : 'Enter a valid semester.') }];
  });
  if (failure?.code === 'INSTRUCTOR_CONFLICT') return { details: [{ field: 'body.instructorIds', message: 'Overlapping instructor booking.' }] };
  if (failure?.code === 'ROOM_CONFLICT') return { details: [{ field: 'body.room', message: 'Overlapping room booking.' }] };
  if (failure?.code === 'CAPACITY_CONFLICT') return { details: [{ field: 'body.maximumCapacity', message: 'Capacity cannot be below the number of assigned students.' }] };
  if (details.length) return { details };
  const known = {
    SLOT_IN_USE: 'This slot is in use and cannot be changed in that way.',
    STUDENT_TIMETABLE_CONFLICT: 'The updated meeting would overlap an assigned student’s timetable.',
    INVALID_SCHEDULE_REFERENCE: 'An existing schedule reference prevents this change. Contact an administrator.',
    INSTRUCTOR_NOT_FOUND: 'One of the selected instructors is no longer available. Refresh the page.',
    CSRF_TOKEN_UNAVAILABLE: 'Your session needs refreshing before saving.',
    NETWORK_ERROR: 'Cannot reach the server. Check your connection and try again.',
  };
  if (failure?.status === 401) return { message: 'Your session expired. Please sign in again.' };
  if (failure?.status === 403) return { message: 'You do not have permission to make this change.' };
  if (failure?.status === 404) return { message: 'This offering or slot no longer exists. Reload the page.' };
  return { message: known[failure?.code] || (failure?.status === 409
    ? 'This change conflicts with existing scheduling information.'
    : 'Unable to save changes. Review the fields and try again.') };
}
function InlineError({ error }) {
  if (!error?.message) return null;
  return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
}

export function OfferingUpdateForm({ offering, busy = false, onUpdated, onCancel, onBusyChange, csrfToken, onUnauthorized }) {
  const lookups = useOfferingLookups({ instructorsOnly: true });
  // Preserve legacy empty eligibility lists: do not invent a group when editing.
  // A publication-only update must not send an invalid placeholder group.
  const [groups, setGroups] = useState(() => (offering.eligibleGroups ?? []).map((item) => ({ ...item, key: crypto.randomUUID() })));
  const [published, setPublished] = useState(offering.isPublished);
  // Start with every teaching slot collapsed; selectSlot opens one on demand.
  const [selectedId, setSelectedId] = useState('');
  const [activeType, setActiveType] = useState(() => ['LECTURE', 'LAB', 'TUTORIAL'].find(type => offering.slots.some(slot => slot.type === type)) ?? 'LECTURE');
  // Keep a separate draft for every slot so collapsing never discards changes.
  const [drafts, setDrafts] = useState(() => Object.fromEntries(offering.slots.map((item) =>
    [item._id, { ...item, instructorIds: [...(item.instructorIds ?? [])] }])));
  const [baselineOffering, setBaselineOffering] = useState(offering);
  const [newSlots, setNewSlots] = useState([]);
  // Existing slot removals are drafts until the one Save button is pressed.
  const [removedSlotIds, setRemovedSlotIds] = useState([]);
  const [slotToRemove, setSlotToRemove] = useState(null);
  const selectedSlot = slotToRemove?.kind === 'existing'
    ? baselineOffering.slots.find((slot) => slot._id === slotToRemove.id)
    : newSlots.find((slot) => slot.key === slotToRemove?.id);
  const [pending, setPending] = useState(null);
  const [offeringError, setOfferingError] = useState(null);
  const [slotError, setSlotError] = useState(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const instructors = lookups.instructors.values.map((item) => item._id);
  const options = lookups.instructors.values.map((item) => ({ value: item._id, label: item.fullName }));
  const lookupProps = { status: lookups.instructors.status, failure: { message: 'Unable to load instructors. Please retry.' }, retry: lookups.retry };

  function clearField(kind, field) {
    const setter = kind === 'slot' ? setSlotError : setOfferingError;
    setter((previous) => {
      if (!previous?.details?.length) return previous;
      const rest = previous.details.filter((item) => item.field !== field);
      return rest.length ? { details: rest } : null;
    });
  }
  function changeGroups(updater) {
    setGroups(updater);
    setOfferingError(null);
  }
  function changeSlot(id, field, value) {
    clearField('slot', `body.${field}`);
    if (field === 'type') setActiveType(value);
    if (newSlots.some(item => item.key === id)) {
      setNewSlots(previous => previous.map(item => item.key === id ? { ...item, [field]: value } : item));
    } else {
      setDrafts((previous) => ({ ...previous, [id]: { ...previous[id], [field]: value } }));
    }
  }
  function addDraftSlot() {
    if (pending || busy) return;
    const draft = freshSlot(activeType);
    setNewSlots(previous => [...previous, draft]);
    setSelectedId(draft.key);
    setSlotError(null);
  }
  function removeDraftSlot(key) {
    if (pending || busy || baselineOffering.slots.length - removedSlotIds.length + newSlots.length <= 1) return;
    setNewSlots(previous => previous.filter(item => item.key !== key));
    if (selectedId === key) { setSelectedId(''); setSlotError(null); }
  }
  function removeExistingSlot(id) {
    if (pending || busy) return;
    const visibleCount = baselineOffering.slots.length - removedSlotIds.length + newSlots.length;
    if (visibleCount <= 1) return;
    setRemovedSlotIds(previous => [...previous, id]);
    if (selectedId === id) { setSelectedId(''); setSlotError(null); }
  }
  function undoExistingSlotRemoval(id) {
    if (pending || busy) return;
    setRemovedSlotIds(previous => previous.filter(value => value !== id));
  }
  function selectSlot(id) {
    if (pending || busy) return;
    setSelectedId((previous) => previous === id ? '' : id);
    setSlotError(null);
  }

  const getUpdates = () => ({
    offeringPatch: offeringChanges(baselineOffering, groups, published),
    slots: baselineOffering.slots.filter(current => !removedSlotIds.includes(current._id)).flatMap((current) => {
      const draft = drafts[current._id];
      if (!draft) return [];
      const changes = slotChanges(current, draft);
      return Object.keys(changes).length ? [{ id: current._id, draft, current, changes }] : [];
    }),
  });

  async function saveAll() {
    if (request.current || busy || pending) return;
    const { offeringPatch, slots: modifiedSlots } = getUpdates();
    const additions = newSlots.map(item => ({ ...item, draft: toSlotInput(item) }));
    const deletions = baselineOffering.slots.filter(item => removedSlotIds.includes(item._id));
    const eligibilityChanged = Object.hasOwn(offeringPatch, 'eligibleGroups');
    const groupErrors = eligibilityChanged ? validateGroups(groups) : [];
    if (groupErrors.length) { setOfferingError({ details: groupErrors }); return; }
    setOfferingError(null);
    // Validate all changed slots before sending any requests.
    if (modifiedSlots.length || additions.length) {
      if (lookups.instructors.status !== 'success') {
        setSelectedId(modifiedSlots[0]?.id ?? additions[0].key);
        setActiveType((modifiedSlots[0] ?? additions[0]).draft.type);
        setSlotError({ message: 'Load the instructor list before saving changed slots.' });
        return;
      }
      for (const item of [...modifiedSlots, ...additions.map(item => ({...item, id: item.key, current: { assignedStudentCount: 0 }}))]) {
        const failures = validateSlot(item.draft, item.current.assignedStudentCount, instructors);
        if (failures.length) {
          setSelectedId(item.id);
          setActiveType(item.draft.type);
          setSlotError({ details: failures });
          return;
        }
      }
    }
    if (baselineOffering.isPublished && !published && !confirmUnpublish) {
      setConfirmUnpublish(true);
      return;
    }
    if (!modifiedSlots.length && !additions.length && !deletions.length && !Object.keys(offeringPatch).length) {
      setConfirmUnpublish(false);
      onUpdated(baselineOffering, { returnToDetails: true });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending('all');
    onBusyChange(true);
    setSlotError(null);
    setOfferingError(null);
    let latest = baselineOffering;
    let completed = 0;
    try {
      const settings = { csrfToken, signal: controller.signal };
      // The backend exposes distinct PATCH endpoints, so edits are saved sequentially.
      for (const item of modifiedSlots) {
        const response = await updateSlot(latest._id, item.id, latest.academicTermId, item.changes, settings);
        latest = response.data;
        completed += 1;
        if (!controller.signal.aborted) setBaselineOffering(latest);
      }
      for (const item of additions) {
        const response = await addOfferingSlot(latest._id, latest.academicTermId, item.draft, settings);
        latest = response.data;
        completed += 1;
        if (!controller.signal.aborted) setBaselineOffering(latest);
      }
      // Delete only after additions, so replacing the final existing slot is safe.
      for (const item of deletions) {
        await deleteSlot(latest._id, item._id, latest.academicTermId, settings);
        latest = { ...latest, slots: latest.slots.filter(slot => slot._id !== item._id) };
        completed += 1;
        if (!controller.signal.aborted) {
          setBaselineOffering(latest);
          setRemovedSlotIds(previous => previous.filter(id => id !== item._id));
        }
      }
      const finalPatch = offeringChanges(latest, groups, published);
      if (Object.keys(finalPatch).length) {
        const response = await updateOffering(latest._id, latest.academicTermId, finalPatch, settings);
        latest = response.data;
        completed += 1;
      }
      if (!controller.signal.aborted) {
        setBaselineOffering(latest);
        setConfirmUnpublish(false);
        onUpdated(latest, { returnToDetails: true });
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setBaselineOffering(latest);
        const isSlotFailure = completed < modifiedSlots.length + additions.length + deletions.length;
        if (isSlotFailure) {
          if (completed < modifiedSlots.length + additions.length) {
            const failed = completed < modifiedSlots.length ? modifiedSlots[completed] : additions[completed - modifiedSlots.length];
            setSelectedId(failed.id ?? failed.key);
            setActiveType(failed.draft.type);
            setSlotError(safeFailure(failure, 'slot'));
          } else {
            // A failed deletion is still staged and can be undone or retried.
            const safe = safeFailure(failure, 'slot');
            setOfferingError({ message: safe.message ?? 'This slot cannot be deleted while it is in use. Undo its removal or review the existing assignments.' });
          }
        } else {
          setOfferingError(safeFailure(failure, 'offering'));
        }
        if (completed) {
          // Drop already saved new drafts; later saves must never duplicate them.
          const savedAdditions = Math.max(0, completed - modifiedSlots.length);
          if (savedAdditions) setNewSlots(previous => previous.slice(savedAdditions));
          setDrafts(previous => ({ ...previous, ...Object.fromEntries(
            latest.slots.map(item => [item._id, { ...item, instructorIds: [...item.instructorIds] }])
          ) }));
          setOfferingError((previous) => ({ ...previous,
            message: 'Some changes were saved, but the remaining changes could not be saved. Review the error and try again.' }));
        }
        if (failure.status === 401) onUnauthorized?.(failure);
      }
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) { setPending(null); onBusyChange(false); }
    }
  }
  function requestOfferingSave(event) {
    event.preventDefault();
    if (busy || pending) return;
    void saveAll();
  }

  const visibleDrafts = [...baselineOffering.slots.filter(item => !removedSlotIds.includes(item._id)).map(item => drafts[item._id] ?? item), ...newSlots];
  return <section className="co-form-card co-edit-form" aria-label="Edit course offering" aria-busy={Boolean(pending)}>
    <form id="co-edit-offering-form" noValidate onSubmit={requestOfferingSave}>
      <fieldset disabled={Boolean(pending) || busy} className="co-create-fields space-y-4">
        <legend className="sr-only">Edit course offering</legend>
        <section className="co-form-section space-y-3" aria-label="Offering identity">
          <h2>Offering Identity</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1"><p className="text-sm font-medium">Catalogue course</p><p className="flex min-h-10 items-center rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground">{offering.course?.courseCode ?? 'Course'} — {offering.course?.name ?? ''}</p></div>
            <div className="space-y-1"><p className="text-sm font-medium">Academic term</p><p className="flex min-h-10 items-center rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground">{offering.academicTerm ? `${offering.academicTerm.season} ${offering.academicTerm.academicYear}` : 'Current term'}</p></div>
          </div>
          <div className="co-create-publication">
            <label htmlFor="co-edit-published"><input id="co-edit-published" type="checkbox" checked={published}
              onChange={(event) => { setPublished(event.target.checked); clearField('offering', 'body.isPublished'); }} /> Publish offering</label>
            <p className="text-xs text-muted-foreground">Unpublishing may be blocked when schedules or published templates reference this offering.</p>
          </div>
        </section>
        <EligibleGroupsFields groups={groups} setGroups={changeGroups} error={offeringError} onFieldChange={(field) => clearField('offering', field)} />
        <InlineError error={offeringError} />
      </fieldset>
    </form>

    <div>
      <fieldset disabled={Boolean(pending) || busy} className="co-form-section co-teaching-section space-y-3">
        <legend className="sr-only">Edit existing teaching slot</legend>
        <div className="co-teaching-heading"><div><h2 className="co-teaching-title">Teaching Slots</h2>
          <p className="text-xs text-muted-foreground">Edit any number of slots, then save all changes with the button below.</p></div></div>
        <TeachingGroupTabs slots={visibleDrafts} value={activeType} onChange={setActiveType} disabled={Boolean(pending) || busy}>{type => <>
        {visibleDrafts.some(item => item.type === type) ? <div className="co-slot-accordion">
          {baselineOffering.slots.filter(item => !removedSlotIds.includes(item._id)).map((item, index) => {
            const expanded = item._id === selectedId;
            const shown = drafts[item._id] ?? item;
            if (shown.type !== type) return null;
            return <div key={item._id} className="co-create-slot">
              <div className="co-create-slot-toggle">
                <button type="button" className="co-slot-expand" aria-expanded={expanded} aria-controls={`co-edit-slot-${item._id}`}
                  onClick={() => selectSlot(item._id)}>
                  <TeachingSlotIcon type={shown.type} />
                  <strong>Group {shown.groupNumber}</strong>
                  {!expanded && <span className="co-slot-summary">{DAYS[Number(shown.day) - 1]} · {shown.startTime}–{shown.endTime}</span>}
                </button>
                <div className="co-slot-actions"><span className="co-slot-number">Slot {index + 1}</span>
                  <Button type="button" variant="destructive" size="icon" className="co-slot-trash"
                    disabled={baselineOffering.slots.length - removedSlotIds.length + newSlots.length <= 1}
                    aria-label={`Remove slot ${index + 1}`} title={`Remove slot ${index + 1}`}
                    onClick={() => setSlotToRemove({ kind: 'existing', id: item._id })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  <button className="co-slot-chevron" type="button" aria-label={`Edit slot ${index + 1}`} onClick={() => selectSlot(item._id)}>
                    {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </button></div>
              </div>
              {expanded && drafts[item._id] && <div className="co-create-slot-content" id={`co-edit-slot-${item._id}`}>
                <SlotFields slot={shown} prefix="body" error={slotError} minimumCapacity={item.assignedStudentCount}
                  onChange={(field, value) => changeSlot(item._id, field, value)}
                  slotTypeControl={<OfferingLookupSelect label="Slot type" field="body.type" status="success" value={shown.type}
                    options={TYPES} onChange={(value) => changeSlot(item._id, 'type', value)} />}
                  dayControl={<OfferingLookupSelect label="Day" field="body.day" status="success" value={String(shown.day)}
                    options={DAY_OPTIONS} onChange={(value) => changeSlot(item._id, 'day', value)} />}
                  instructorControl={<OfferingLookupSelect label="Instructors" field="body.instructorIds" multiple value={shown.instructorIds}
                    onChange={(value) => changeSlot(item._id, 'instructorIds', value)}
                    options={options} {...lookupProps} error={slotError} />} />
                <p className="text-xs text-muted-foreground">Assigned students: {item.assignedStudentCount} · Remaining capacity: {item.remainingCapacity}</p>
                <InlineError error={slotError} />
              </div>}
            </div>;
          })}
          {newSlots.map((item, index) => {
            if (item.type !== type) return null;
            const slotNumber = baselineOffering.slots.length - removedSlotIds.length + index + 1;
            const expanded = selectedId === item.key;
            return <div key={item.key} className="co-create-slot">
              <div className="co-create-slot-toggle">
                <button type="button" className="co-slot-expand" aria-expanded={expanded} aria-controls={`co-new-slot-${item.key}`} onClick={() => selectSlot(item.key)}>
                  <TeachingSlotIcon type={item.type} />
                  <strong>Group {item.groupNumber}</strong>
                  {!expanded && <span className="co-slot-summary">{DAYS[Number(item.day) - 1]} · {item.startTime}–{item.endTime}</span>}
                </button>
                <div className="co-slot-actions">
                  <span className="co-slot-number">Slot {slotNumber}</span>
                  <Button type="button" variant="destructive" size="icon" className="co-slot-trash"
                    aria-label={`Remove slot ${slotNumber}`} title={`Remove slot ${slotNumber}`}
                    disabled={baselineOffering.slots.length - removedSlotIds.length + newSlots.length <= 1}
                    onClick={() => setSlotToRemove({ kind: 'draft', id: item.key })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  <button type="button" className="co-slot-chevron" aria-label={`${expanded ? 'Collapse' : 'Expand'} slot ${slotNumber}`} onClick={() => selectSlot(item.key)}>
                    {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </button>
                </div>
              </div>
              {expanded && <div id={`co-new-slot-${item.key}`} className="co-create-slot-content">
                <SlotFields slot={item} prefix="body" error={slotError} minimumCapacity={0}
                  onChange={(field, value) => changeSlot(item.key, field, value)}
                  slotTypeControl={<OfferingLookupSelect label="Slot type" field="body.type" status="success" value={item.type} options={TYPES} onChange={value => changeSlot(item.key, 'type', value)} />}
                  dayControl={<OfferingLookupSelect label="Day" field="body.day" status="success" value={String(item.day)} options={DAY_OPTIONS} onChange={value => changeSlot(item.key, 'day', value)} />}
                  instructorControl={<OfferingLookupSelect label="Instructors" field="body.instructorIds" multiple value={item.instructorIds} onChange={value => changeSlot(item.key, 'instructorIds', value)} options={options} {...lookupProps} error={slotError} />} />
                <InlineError error={slotError} />
              </div>}
            </div>;
          })}
        </div> : <p className="co-empty-message">No {teachingTypeLabel(type).toLowerCase()} slots to edit.</p>}
        <Button type="button" variant="outline" className="self-start" onClick={addDraftSlot} disabled={Boolean(pending) || busy}><Plus className="size-4" aria-hidden="true" />Add {teachingTypeLabel(type)} Slot</Button>
        </>}</TeachingGroupTabs>
        {removedSlotIds.length > 0 && <div className="space-y-1" aria-label="Pending slot removals">
          {baselineOffering.slots.filter(item => removedSlotIds.includes(item._id)).map(item =>
            <div key={item._id} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{item.type} group {item.groupNumber} will be removed when you save.</span>
              <Button type="button" variant="link" className="h-auto p-0" onClick={() => undoExistingSlotRemoval(item._id)}>Undo</Button>
            </div>)}
        </div>}
      </fieldset>
    </div>

    {/* One save applies offering and all edited slots. */}
    <div className="co-form-footer">
      <Button type="button" variant="outline" onClick={onCancel} disabled={Boolean(pending) || busy}>Cancel</Button>
      <Button form="co-edit-offering-form" className="co-primary-action" type="submit" disabled={Boolean(pending) || busy}>
        {pending === 'all' ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
        {pending === 'all' ? 'Saving…' : 'Save Offering Changes'}
      </Button>
    </div>

    <AlertDialog open={Boolean(slotToRemove)} onOpenChange={(open) => { if (!open && !pending && !busy) setSlotToRemove(null); }}>
      <AlertDialogContent className="admin-confirm-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Remove teaching slot?</AlertDialogTitle>
          <AlertDialogDescription>
            Remove {selectedSlot?.type?.toLowerCase() ?? 'this'} group {selectedSlot?.groupNumber ?? ''} from this offering?
            {' '}The removal will only be saved when you click Save Offering Changes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={Boolean(pending) || busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive"
            disabled={Boolean(pending) || busy || !selectedSlot || baselineOffering.slots.length - removedSlotIds.length + newSlots.length <= 1}
            onClick={() => {
              if (slotToRemove.kind === 'existing') removeExistingSlot(slotToRemove.id);
              else removeDraftSlot(slotToRemove.id);
              setSlotToRemove(null);
            }}>
            <Trash2 className="size-4" aria-hidden="true" />Remove slot
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={confirmUnpublish} onOpenChange={(open) => { if (!open && !pending) setConfirmUnpublish(false); }}>
      <AlertDialogContent className="admin-confirm-dialog"><AlertDialogHeader><AlertDialogTitle>Unpublish this offering?</AlertDialogTitle>
        <AlertDialogDescription>Schedules or published templates referencing this offering may prevent unpublishing. All edited slots and offering details will be saved using the existing update operations.</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter>
        <AlertDialogCancel type="button" disabled={Boolean(pending) || busy}>Keep editing</AlertDialogCancel>
        <AlertDialogAction type="button" variant="destructive" disabled={Boolean(pending) || busy} onClick={() => void saveAll()}>Confirm unpublishing</AlertDialogAction>
      </AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </section>;
}
