import { CalendarDays } from 'lucide-react';

import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
} from './select.jsx';

export default function AcademicTermSelect({
    id,
    ref,
    terms = [],
    value,
    onChange,
    disabled = false,
    invalid,
    label = 'Academic term',
    placeholder = 'Select academic term',
    variant = 'default',
    menuClassName,
}) {
    const selectedTerm = terms.find(
        (term) => term._id === value
    );

    const formatTerm = (term) => {
        if (!term) return placeholder;
        if (term.label != null) return term.label;

        const season = String(term.season ?? '');

        const formattedSeason =
            season.charAt(0).toUpperCase() +
            season.slice(1).toLowerCase();

        return [`${formattedSeason} ${term.academicYear}`, term.suffix].filter(Boolean).join(' ');
    };

    const field = variant === 'field';

    return (
        <Select
            value={value}
            onValueChange={(nextValue) => {
                if (nextValue !== null) {
                    onChange(nextValue);
                }
            }}
            disabled={disabled}
        >
            <SelectTrigger
                id={id}
                ref={ref}
                aria-label={label}
                aria-invalid={invalid}
                className={field
                    ? 'acl-academic-term-field-trigger h-11 w-full min-w-0'
                    : 'acl-academic-term-trigger max-w-full'}
            >
                {field ? (
                    <span className="flex min-w-0 items-center gap-2">
                        <CalendarDays size={15} aria-hidden="true" />
                        <span className="acl-academic-term-value truncate" title={formatTerm(selectedTerm)}>
                            {formatTerm(selectedTerm)}
                        </span>
                    </span>
                ) : <div className="acl-academic-term-content">
                    <div className="acl-academic-term-label">
                        <CalendarDays
                            size={15}
                            aria-hidden="true"
                        />

                        <span>{label}</span>
                    </div>

                    <span className="acl-academic-term-value max-w-full truncate" title={formatTerm(selectedTerm)}>
                        {formatTerm(selectedTerm)}
                    </span>
                </div>}
            </SelectTrigger>

            <SelectContent
                className={['acl-academic-term-dropdown', menuClassName].filter(Boolean).join(' ')}
                align="start"
                sideOffset={6}
                alignItemWithTrigger={false}
            >
                {terms.map((term) => (
                    <SelectItem
                        key={term._id}
                        value={term._id}
                        className="acl-academic-term-option"
                    >
                        {formatTerm(term)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}