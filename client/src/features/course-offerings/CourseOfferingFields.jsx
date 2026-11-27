import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { DAYS, FIELD_CLASS } from './offeringPresentation';

export function OfferingField({ label, field, error, children, required = false }) {
  const id = useId();
  const messages = error?.details?.filter((detail) => detail.field === field) ?? [];
  const controlProps = { id, name: field, 'aria-invalid': messages.length > 0 || undefined,
    'aria-describedby': messages.length ? `${id}-error` : undefined, className: FIELD_CLASS };
  return <div className={`space-y-1${messages.length ? ' co-field-invalid' : ''}`}><label className="text-sm font-medium" htmlFor={id}>{label}{required && <span className="ml-1 text-destructive" aria-hidden="true">*</span>}</label>{children(controlProps)}
    {messages.length > 0 && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-destructive">{messages.map((value) => value.message).join(' ')}</p>}
  </div>;
}

// Backend field errors are already shown by OfferingField / OfferingLookupSelect.
// Do not show their technical paths or duplicate them in a second error box.
const INLINE_CREATE_FIELD = /^(?:body\.)?(?:courseId|termId|eligibleGroups\.\d+\.(?:major|semester)|slots\.\d+\.(?:type|groupNumber|day|startTime|endTime|room|instructorIds|maximumCapacity))$/;

export function OfferingError({ error, inlineCreateFields = false }) {
  if (!error) return null;
  const details = Array.isArray(error.details) ? error.details : [];
  // All these errors are rendered beside their corresponding form controls.
  if (inlineCreateFields && details.length > 0 && details.every((detail) =>
    typeof detail?.field === 'string' && INLINE_CREATE_FIELD.test(detail.field))) return null;

  // Errors not attached to a form field remain visible as one short, readable line.
  // Never print internal fields such as body.slots.2.instructorIds or raw error codes.
  const message = (typeof error.message === 'string' && error.message.trim()) ||
    (typeof details[0]?.message === 'string' && details[0].message.trim()) ||
    'Unable to complete this action. Please review the information and try again.';
  return <p role="alert" className="flex items-start gap-2 text-sm text-destructive" aria-live="polite">
    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <span>{message}</span>
  </p>;
}

export function EligibleGroupsFields({ groups, setGroups, error, onFieldChange }) {
  const [groupToRemove, setGroupToRemove] = useState(null);
  const selectedGroup = groups.find((item) => item.key === groupToRemove);
  const confirmRemoval = () => {
    if (!selectedGroup || groups.length <= 1) return;
    setGroups((items) => items.length <= 1 ? items : items.filter((item) => item.key !== groupToRemove));
    setGroupToRemove(null);
  };
  const update = (key, field, value, index) => {
    onFieldChange?.(`body.eligibleGroups.${index}.${field}`);
    setGroups((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));
  };
  return <section aria-label="Eligible major and semester groups" className="co-eligible-section co-form-section space-y-3">
    <h3 className="font-semibold">Eligible major/semester groups</h3>
    {groups.map((group, index) => <div key={group.key} className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <OfferingField required label={`Major ${index + 1}`} field={`body.eligibleGroups.${index}.major`} error={error}>{(props) =>
        <input {...props} required value={group.major} onChange={(event) => update(group.key, 'major', event.target.value, index)} />}</OfferingField>
      <OfferingField required label={`Semester for group ${index + 1}`} field={`body.eligibleGroups.${index}.semester`} error={error}>{(props) =>
        <input {...props} required type="number" min="1" step="1" value={group.semester} onChange={(event) => update(group.key, 'semester', event.target.value, index)} />}</OfferingField>
      <Button className="co-remove-group" type="button" variant="destructive" size="icon" title={`Remove eligible group ${index + 1}`} aria-label={`Remove eligible group ${index + 1}`} disabled={groups.length <= 1} onClick={() => setGroupToRemove(group.key)}><Trash2 className="size-4" aria-hidden="true" /></Button>
    </div>)}
    <Button type="button" variant="outline" onClick={() => setGroups((items) => [...items, { key: crypto.randomUUID(), major: '', semester: 1 }])}><Plus className="size-4" aria-hidden="true" />Add eligible group</Button>
    <AlertDialog open={Boolean(groupToRemove)} onOpenChange={(open) => { if (!open) setGroupToRemove(null); }}>
      <AlertDialogContent className="admin-confirm-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Remove eligible group?</AlertDialogTitle>
          <AlertDialogDescription>
            Remove {selectedGroup?.major?.trim() || 'this major'} semester {selectedGroup?.semester || 'group'} from this offering?
            {' '}This change will only be saved when you save the offering.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
          <AlertDialogAction type="button" variant="destructive" disabled={!selectedGroup || groups.length <= 1} onClick={confirmRemoval}>
            <Trash2 className="size-4" aria-hidden="true" />Remove group
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

export function SlotFields({ slot, onChange, prefix = 'body', error, minimumCapacity = 0, instructorControl, slotTypeControl, dayControl }) {
  const change = (field) => (event) => onChange(field, event.target.value);
  const number = (field, label, min) => <OfferingField required label={label} field={`${prefix}.${field}`} error={error}>{(props) =>
    <input {...props} required type="number" min={min} step="1" value={slot[field]} onChange={change(field)} />}</OfferingField>;
  return <div className="co-slot-field-grid grid gap-3 sm:grid-cols-2">
    {slotTypeControl ?? <OfferingField required label="Slot type" field={`${prefix}.type`} error={error}>{(props) =>
      <select {...props} value={slot.type} onChange={change('type')}>{['LECTURE', 'TUTORIAL', 'LAB'].map((type) => <option key={type}>{type}</option>)}</select>}</OfferingField>}
    {number('groupNumber', 'Group number', 1)}
    {dayControl ?? <OfferingField required label="Day" field={`${prefix}.day`} error={error}>{(props) =>
      <select {...props} value={slot.day} onChange={change('day')}>{DAYS.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select>}</OfferingField>}
    <OfferingField required label="Room" field={`${prefix}.room`} error={error}>{(props) =>
      <input {...props} required value={slot.room} onChange={change('room')} />}</OfferingField>
    {['startTime', 'endTime'].map((field) => <OfferingField required key={field} label={`${field === 'startTime' ? 'Start' : 'End'} time (Africa/Cairo)`} field={`${prefix}.${field}`} error={error}>{(props) =>
      <input {...props} required type="time" step="60" value={slot[field]} onChange={change(field)} />}</OfferingField>)}
    {number('maximumCapacity', 'Maximum capacity', minimumCapacity)}
    <div className="co-slot-instructors sm:col-span-2 space-y-2">
      {instructorControl ?? <OfferingField required label="Instructor IDs (comma-separated)" field={`${prefix}.instructorIds`} error={error}>{(props) =>
        <input {...props} required value={slot.instructorIds} onChange={change('instructorIds')} />}</OfferingField>}
      <p className="co-slot-help text-xs text-muted-foreground">Select one or more instructors for this teaching meeting.</p>
    </div>
  </div>;
}
