import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function AcademicRecordsSelectField({ id, label, value, onChange, options, placeholder, emptyMessage }) {
    return <div className="space-y-2 w-full sm:max-w-sm">
        <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
            {label}
        </label>
        {options.length ? <Select value={value || undefined} onValueChange={next => {
            if (next != null) onChange(next);
        }}>
            <SelectTrigger id={id} className="w-full">
                <SelectValue>{options.find(option => option.value === value)?.label || placeholder}</SelectValue>
            </SelectTrigger>
            <SelectContent>
                {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
        </Select> : <p className="text-sm text-muted-foreground">{emptyMessage}</p>}
    </div>;
}
