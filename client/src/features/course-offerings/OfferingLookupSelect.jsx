import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OfferingField } from './CourseOfferingFields';

export function OfferingLookupSelect({ label, field, options, value, onChange, multiple = false, status, failure, retry, error }) {
  const selected = multiple ? [...new Set(value)] : [];
  const available = multiple ? options.filter(option => !selected.includes(option.value)) : options;
  return <div className="space-y-2">
    <OfferingField label={label} field={field} error={error}>{props =>
      <select {...props} required={!multiple || selected.length === 0}
        disabled={status !== 'success' || !available.length} value={multiple ? '' : value}
        onChange={event => {
          const id = event.target.value;
          if (available.some(option => option.value === id)) onChange(multiple ? [...new Set([...selected, id])] : id);
        }}>
        <option value="">{multiple && selected.length ? 'Add another instructor' : `Select ${label.toLowerCase()}`}</option>
        {available.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>}</OfferingField>
    {multiple && selected.length > 0 && <ul aria-label="Selected instructors" className="flex flex-wrap gap-2">
      {selected.map(id => <li key={id} className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-sm">
        {options.find(option => option.value === id)?.label ?? 'Instructor unavailable'}
        <Button type="button" variant="ghost" size="icon-sm" disabled={status !== 'success'}
          aria-label={`Remove ${options.find(option => option.value === id)?.label ?? 'unavailable instructor'}`}
          onClick={() => onChange(selected.filter(value => value !== id))}><X className="size-3" aria-hidden="true" /></Button>
      </li>)}
    </ul>}
    {status === 'loading' && <p role="status" className="text-sm text-muted-foreground">Loading {label.toLowerCase()}…</p>}
    {status === 'error' && <div role="alert" className="text-sm text-destructive"><p>{failure?.message || `${label} could not be loaded.`}</p><Button type="button" variant="outline" onClick={retry}>Retry loading {label.toLowerCase()}</Button></div>}
    {status === 'success' && !options.length && <p role="status" className="text-sm text-muted-foreground">No {label.toLowerCase()} are available. Ask an authorized administrator to check the reference records.</p>}
  </div>;
}
