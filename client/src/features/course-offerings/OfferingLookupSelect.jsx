import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OfferingField } from './CourseOfferingFields';
import SearchableDropdown from '@/components/shared/SearchableDropdown';

export function OfferingLookupSelect({ label, field, options, value, onChange, multiple = false, status, failure, retry, error }) {
  const selected = multiple ? [...new Set(value)] : [];
  const available = multiple ? options.filter(option => !selected.includes(option.value)) : options;
  return <div className="space-y-2">
    <OfferingField label={label} required field={field} error={error}>{props =>
      <SearchableDropdown id={props.id} value={multiple ? '' : value} options={multiple ? available : options}
        placeholder={multiple && selected.length ? 'Add another instructor' : `Select ${label.toLowerCase()}`}
        disabled={status !== 'success' || !(multiple ? available.length : options.length)}
        onChange={nextValue => {
          if (multiple) {
            if (available.some(option => option.value === nextValue)) onChange([...selected, nextValue]);
          } else if (nextValue === '' || options.some(option => option.value === nextValue)) {
            onChange(nextValue);
          }
        }} />}</OfferingField>
    {multiple && selected.length > 0 && <ul aria-label="Selected instructors" className="flex flex-wrap gap-2">
      {selected.map(id => <li key={id} className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-sm">
        {options.find(option => option.value === id)?.label ?? 'Instructor unavailable'}
        <Button type="button" variant="ghost" size="icon-sm" disabled={status !== 'success'}
          aria-label={`Remove ${options.find(option => option.value === id)?.label ?? 'unavailable instructor'}`}
          onClick={() => onChange(selected.filter(value => value !== id))}><X className="size-3" aria-hidden="true" /></Button>
      </li>)}
    </ul>}
    {status === 'loading' && <div role="status" aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`}><SkeletonLine width="55%" /></div>}
    {status === 'error' && <div role="alert" className="text-sm text-destructive"><p>{failure?.message || `${label} could not be loaded.`}</p><Button type="button" variant="outline" onClick={retry}>Retry loading {label.toLowerCase()}</Button></div>}
    {status === 'success' && !options.length && <p role="status" className="text-sm text-muted-foreground">No {label.toLowerCase()} are available. Ask an authorized administrator to check the reference records.</p>}
  </div>;
}
