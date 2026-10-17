import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';

import { DAYS, FIELD_CLASS } from './offeringPresentation';

export function OfferingField({ label, field, error, children }) {
  const id = useId();
  const messages = error?.details?.filter((detail) => detail.field === field) ?? [];
  const controlProps = { id, name: field, 'aria-invalid': messages.length > 0 || undefined,
    'aria-describedby': messages.length ? `${id}-error` : undefined, className: FIELD_CLASS };
  return <div className="space-y-1"><label className="text-sm font-medium" htmlFor={id}>{label}</label>{children(controlProps)}
    {messages.length > 0 && <p id={`${id}-error`} className="mt-1 text-sm text-destructive">{messages.map((value) => value.message).join(' ')}</p>}
  </div>;
}

export function OfferingError({ error }) {
  if (!error) return null;
  return <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
    <p className="flex items-start gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />{error.status ? `${error.status}: ` : ''}{error.message ?? 'The request failed.'} {error.code && `(${error.code})`}</p>
    {error.details?.map((value, index) => <p key={index}>{value.field !== 'body.isPublished' && value.field ? `${value.field}: ` : ''}{value.message}</p>)}
  </div>;
}

export function EligibleGroupsFields({ groups, setGroups, error }) {
  const update = (key, field, value) => setGroups((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));
  return <section aria-label="Eligible major and semester groups" className="space-y-3 rounded-lg border border-border bg-card p-4">
    <h3 className="font-semibold">Eligible major/semester groups</h3>
    {groups.map((group, index) => <div key={group.key} className="grid items-end gap-3 sm:grid-cols-3">
      <OfferingField label={`Major ${index + 1}`} field={`body.eligibleGroups.${index}.major`} error={error}>{(props) =>
        <input {...props} required value={group.major} onChange={(event) => update(group.key, 'major', event.target.value)} />}</OfferingField>
      <OfferingField label={`Semester for group ${index + 1}`} field={`body.eligibleGroups.${index}.semester`} error={error}>{(props) =>
        <input {...props} required type="number" min="1" step="1" value={group.semester} onChange={(event) => update(group.key, 'semester', event.target.value)} />}</OfferingField>
      <Button type="button" variant="outline" disabled={groups.length <= 1} onClick={() => setGroups((items) => items.filter((item) => item.key !== group.key))}><Trash2 className="size-4" aria-hidden="true" />Remove eligible group {index + 1}</Button>
    </div>)}
    <Button type="button" variant="outline" onClick={() => setGroups((items) => [...items, { key: crypto.randomUUID(), major: '', semester: 1 }])}><Plus className="size-4" aria-hidden="true" />Add eligible group</Button>
  </section>;
}

export function SlotFields({ slot, onChange, prefix = 'body', error, minimumCapacity = 0, instructorControl }) {
  const change = (field) => (event) => onChange(field, event.target.value);
  const number = (field, label, min) => <OfferingField label={label} field={`${prefix}.${field}`} error={error}>{(props) =>
    <input {...props} required type="number" min={min} step="1" value={slot[field]} onChange={change(field)} />}</OfferingField>;
  return <div className="grid gap-3 sm:grid-cols-3">
    <OfferingField label="Slot type" field={`${prefix}.type`} error={error}>{(props) =>
      <select {...props} value={slot.type} onChange={change('type')}>{['LECTURE', 'TUTORIAL', 'LAB'].map((type) => <option key={type}>{type}</option>)}</select>}</OfferingField>
    {number('groupNumber', 'Group number', 1)}
    <OfferingField label="Day" field={`${prefix}.day`} error={error}>{(props) =>
      <select {...props} value={slot.day} onChange={change('day')}>{DAYS.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select>}</OfferingField>
    {['startTime', 'endTime'].map((field) => <OfferingField key={field} label={`${field === 'startTime' ? 'Start' : 'End'} time (Africa/Cairo)`} field={`${prefix}.${field}`} error={error}>{(props) =>
      <input {...props} required type="time" step="60" value={slot[field]} onChange={change(field)} />}</OfferingField>)}
    <OfferingField label="Room" field={`${prefix}.room`} error={error}>{(props) =>
      <input {...props} required value={slot.room} onChange={change('room')} />}</OfferingField>
    {instructorControl ?? <OfferingField label="Instructor IDs (comma-separated)" field={`${prefix}.instructorIds`} error={error}>{(props) =>
      <input {...props} required value={slot.instructorIds} onChange={change('instructorIds')} />}</OfferingField>}
    {number('maximumCapacity', 'Maximum capacity', minimumCapacity)}
  </div>;
}
