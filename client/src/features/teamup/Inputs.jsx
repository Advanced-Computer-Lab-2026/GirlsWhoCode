import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Clock, Plus, X } from 'lucide-react';
import { Popover } from '@base-ui/react/popover';
import { Select, SelectTrigger, SelectContent, SelectItem } from '../../components/ui/select.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CategoryIcon } from './shared.jsx';
import { categoryLabels, categoryDescriptions } from './resources.js';

// Shared Team Up select surface, matching the category picker.
export function TeamUpSelectContent({ className = '', ...props }) {
    return <SelectContent align="start" alignItemWithTrigger={false} side="bottom"
        className={`acl-academic-term-dropdown teamup-choice-popup ${className}`} {...props} />;
}

export function TeamUpOptionPicker({ id, value, options, onChange, disabled, placeholder, allowEmpty = true }) {
    return <Select value={value || null} disabled={disabled} onValueChange={next => onChange(next === '__empty__' ? '' : next ?? '')}>
        <SelectTrigger id={id} className="teamup-category-trigger">
            {options.find(option => option.value === value)?.label ?? placeholder}
        </SelectTrigger>
        <TeamUpSelectContent>
            {allowEmpty && <SelectItem value="__empty__">{placeholder}</SelectItem>}
            {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </TeamUpSelectContent>
    </Select>;
}

export function RoleTitlePicker({ value, onChange, options, ...props }) {
    const [open, setOpen] = useState(false);
    const matches = options.filter(option => option.toLowerCase().includes(value.toLowerCase()));
    return <div className="teamup-picker" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
        <input {...props} value={value} onFocus={() => setOpen(true)} onChange={event => { onChange(event.target.value); setOpen(true); }}
            onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }} />
        <Button type="button" variant="ghost" size="icon" aria-label="Show role suggestions" aria-expanded={open} onClick={() => setOpen(previous => !previous)}><ChevronDown size={16} /></Button>
        <ul className="teamup-combobox-menu acl-academic-term-dropdown teamup-academic-menu" hidden={!open || !matches.length}>
            {open && matches.map(option => <li key={option}><button type="button" onClick={() => { onChange(option); setOpen(false); }}>{option}</button></li>)}
        </ul>
    </div>;
}

export function CategoryPicker({ value, onChange, allLabel, required, ...triggerProps }) {
    return <Select value={value || 'all'} onValueChange={next => { if (next) onChange(next === 'all' ? '' : next); }}>
        <SelectTrigger {...triggerProps} aria-required={required || undefined} aria-label="Category" className="teamup-category-trigger">
            <span className="teamup-inline">{value && <CategoryIcon category={value} size={17} />}{categoryLabels[value] ?? allLabel ?? 'Choose a category'}</span>
        </SelectTrigger>
        <TeamUpSelectContent>
            {allLabel && <SelectItem value="all">{allLabel}</SelectItem>}
            {Object.entries(categoryLabels).map(([id, label]) => <SelectItem key={id} value={id} className="teamup-category-option">
                <CategoryIcon category={id} size={18} /><span><strong>{label}</strong><small>{categoryDescriptions[id]}</small></span>
            </SelectItem>)}
        </TeamUpSelectContent>
    </Select>;
}

const twoDigits = value => String(value).padStart(2, '0');
const hours = Array.from({ length: 12 }, (_, index) => twoDigits(index + 1));
const minutes = Array.from({ length: 60 }, (_, index) => twoDigits(index));

function timeParts(value) {
    const [hour, minute] = (value || '00:00').split(':').map(Number);
    return { hour: twoDigits(hour % 12 || 12), minute: twoDigits(minute), period: hour >= 12 ? 'PM' : 'AM' };
}

function toTimeValue({ hour, minute, period }) {
    return `${twoDigits(Number(hour) % 12 + (period === 'PM' ? 12 : 0))}:${minute}`;
}

export function TimePicker({ label, value, onChange, invalid = false, id, required, 'aria-invalid': ariaInvalid, 'aria-describedby': describedBy }) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(() => timeParts(value));
    const popupRef = useRef(null);
    useEffect(() => {
        if (!open) return;
        popupRef.current?.querySelectorAll('.teamup-time-options').forEach(list => {
            const selected = list.querySelector('[aria-pressed="true"]');
            if (selected) list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top;
        });
    }, [open]);
    const current = timeParts(value);
    const columns = [
        { key: 'hour', label: 'Hour', options: hours },
        { key: 'minute', label: 'Minute', options: minutes },
        { key: 'period', label: 'AM / PM', options: ['AM', 'PM'] },
    ];
    return <Popover.Root open={open} onOpenChange={next => {
        if (next) setDraft(timeParts(value));
        setOpen(next);
    }}>
        <Popover.Trigger id={id} type="button" className="teamup-time-trigger" aria-describedby={describedBy} aria-required={required || undefined} aria-label={`${label}: ${value ? `${current.hour}:${current.minute} ${current.period}` : 'Select time'}`} aria-invalid={invalid || ariaInvalid || undefined}>
            <span>{value ? `${current.hour}:${current.minute} ${current.period}` : 'Select time'}</span>
            <Clock size={16} aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
            <Popover.Positioner sideOffset={5} align="start" className="teamup-time-positioner">
                <Popover.Popup ref={popupRef} className="teamup-time-popup" aria-label={label}>
                    <div className="teamup-time-columns">
                        {columns.map(column => <div key={column.key}>
                            <span className="teamup-time-column-label">{column.label}</span>
                            <div className="teamup-time-options" role="group" aria-label={column.label}>
                                {column.options.map(option => <button type="button" key={option} aria-pressed={draft[column.key] === option}
                                    onClick={() => setDraft(previous => ({ ...previous, [column.key]: option }))}>{option}</button>)}
                            </div>
                        </div>)}
                    </div>
                    <div className="teamup-time-footer">
                        <Button type="button" size="sm" onClick={() => { onChange(toTimeValue(draft)); setOpen(false); }}>Set time</Button>
                    </div>
                </Popover.Popup>
            </Popover.Positioner>
        </Popover.Portal>
    </Popover.Root>;
}

const optionValue = option => typeof option === 'string' ? option : option.value;
const optionLabel = option => typeof option === 'string' ? option : option.label;

export function ChipPicker({ label, values, onChange, options = [], placeholder, hint, custom = true, disabled = false, inlineTags = false, academicMenu = false, error }) {
    const [input, setInput] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const [entryError, setEntryError] = useState('');
    const id = useId();
    const query = input.trim();
    const comparable = value => value.toLowerCase();
    const selected = new Set(values.map(comparable));
    const matchingOptions = options.filter(option => !selected.has(comparable(optionValue(option))) &&
        optionLabel(option).toLowerCase().includes(query.toLowerCase()));
    const matches = academicMenu ? matchingOptions : matchingOptions.slice(0, 6);
    const newValue = custom && query.length > 0 && query.length <= 70 && !selected.has(comparable(query)) &&
        !matches.some(option => comparable(optionValue(option)) === comparable(query));
    const choices = newValue ? [...matches, { value: query, label: `Add “${query}”` }] : matches;
    const batch = inlineTags && custom && query.includes(',');
    const expanded = !batch && open && !disabled && choices.length > 0 && values.length < 25;
    function add(value) {
        if (values.length >= 25 || selected.has(comparable(value))) return;
        onChange([...values, value]);
        setEntryError('');
        setInput('');
        setActive(-1);
        setOpen(false);
    }
    function addTyped() {
        const entries = query.split(',').map(value => value.trim()).filter(Boolean);
        const seen = new Set(selected);
        const additions = [];
        for (const entry of entries) {
            const match = options.find(option => comparable(optionValue(option)) === comparable(entry) || comparable(optionLabel(option)) === comparable(entry));
            const value = match ? optionValue(match) : entry;
            if (seen.has(comparable(value))) continue;
            if (value.length > 70) {
                setEntryError('Each entry must be 70 characters or fewer.');
                return;
            }
            seen.add(comparable(value));
            additions.push(value);
        }
        if (values.length + additions.length > 25) {
            setEntryError('You can add up to 25 selections. Remove an existing tag or enter fewer items.');
            return;
        }
        if (additions.length) onChange([...values, ...additions]);
        setInput('');
        setEntryError('');
        setActive(-1);
        setOpen(false);
    }
    function keyboard(event) {
        if (event.nativeEvent.isComposing) return;
        if (inlineTags && custom && event.key === 'Enter') {
            event.preventDefault();
            if (!batch && open && active >= 0 && choices[active]) add(optionValue(choices[active]));
            else if (query) addTyped();
            return;
        }
        if (event.key === 'Escape' && open) {
            event.stopPropagation();
            setOpen(false);
        } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && choices.length && !batch) {
            event.preventDefault();
            setOpen(true);
            setActive(index => event.key === 'ArrowDown' ? (index + 1) % choices.length
                : index < 0 ? choices.length - 1 : (index + choices.length - 1) % choices.length);
        } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            const choice = choices[active] ?? choices[0];
            if (choice) add(optionValue(choice));
        }
    }
    const tags = !!values.length && <ul className="teamup-tags">{values.map(value => <li key={value}>
            <span>{optionLabel(options.find(option => optionValue(option) === value) ?? value)}</span>
            <button type="button" aria-label={`Remove ${value}`} onClick={() => onChange(values.filter(item => item !== value))}><X size={13} aria-hidden="true" /></button>
        </li>)}</ul>;
    return <div className="teamup-field teamup-chip-field">
        <label htmlFor={id}>{label}</label>
        {!inlineTags && tags}
        <div className={`teamup-picker${inlineTags ? ' teamup-picker-inline' : ''}`} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
            {inlineTags && tags}
            <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={`${id}-choices`}
                aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined}
                aria-invalid={Boolean(error || entryError) || undefined}
                aria-describedby={[error && `${id}-error`, hint && `${id}-hint`, inlineTags && `${id}-entry-help`, entryError && `${id}-entry-error`].filter(Boolean).join(' ') || undefined} placeholder={values.length >= 25 ? '25 selections added' : placeholder}
                disabled={disabled || values.length >= 25} value={input} maxLength={inlineTags && custom ? 1800 : 70}
                onFocus={() => setOpen(true)} onChange={event => { setInput(event.target.value); setEntryError(''); setOpen(true); setActive(-1); }} onKeyDown={keyboard} />
            <Button type="button" variant="ghost" size="icon" disabled={disabled || values.length >= 25}
                aria-label={batch ? 'Add comma-separated entries' : newValue ? `Add ${query}` : `Show ${label.toLowerCase()} suggestions`}
                onClick={() => { if (batch) addTyped(); else if (newValue) add(query); else { setOpen(!open); setActive(-1); } }}>
                {newValue || batch ? <Plus size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </Button>
            <ul id={`${id}-choices`} className="teamup-combobox-menu acl-academic-term-dropdown teamup-academic-menu" role="listbox" aria-label={`${label} suggestions`} hidden={!expanded}>
                {expanded && choices.map((option, index) => <li key={optionValue(option)} id={`${id}-option-${index}`}
                    role="option" aria-selected={active === index} onMouseDown={event => event.preventDefault()}
                    onClick={() => add(optionValue(option))}>{optionLabel(option)}</li>)}
            </ul>
        </div>
        {open && query && !custom && !choices.length && !disabled && <small role="status">No matching options.</small>}
        {inlineTags && <small id={`${id}-entry-help`}>{custom ? 'Press Enter to add, or separate multiple entries with commas.' : 'Search and select an option, or press Enter to select a suggestion.'}</small>}
        {error && <small id={`${id}-error`} className="teamup-error" role="alert">{error}</small>}
        {entryError && <small className="teamup-error" id={`${id}-entry-error`} role="alert">{entryError}</small>}
        {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>;
}
