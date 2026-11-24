import { CalendarDays } from 'lucide-react';

import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
} from './select.jsx';

export default function AcademicTermSelect({
    id,
    terms = [],
    value,
    onChange,
    disabled = false,
    label = 'Academic term',
}) {
    const selectedTerm = terms.find(
        (term) => term._id === value
    );

    const formatTerm = (term) => {
        if (!term) return 'Select academic term';

        const season = String(term.season ?? '');

        const formattedSeason =
            season.charAt(0).toUpperCase() +
            season.slice(1).toLowerCase();

        return `${formattedSeason} ${term.academicYear}`;
    };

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
                aria-label={label}
                className="acl-academic-term-trigger"
            >
                <div className="acl-academic-term-content">
                    <div className="acl-academic-term-label">
                        <CalendarDays
                            size={15}
                            aria-hidden="true"
                        />

                        <span>{label}</span>
                    </div>

                    <span className="acl-academic-term-value">
                        {formatTerm(selectedTerm)}
                    </span>
                </div>
            </SelectTrigger>

            <SelectContent
                className="acl-academic-term-dropdown"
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