import { useId, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { Select, SelectTrigger, SelectContent, SelectItem } from '../../components/ui/select.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CategoryIcon } from './shared.jsx';
import { categoryLabels, categoryDescriptions } from './resources.js';

export function CategoryPicker({ value, onChange, allLabel }) {
    return <Select value={value || 'all'} onValueChange={next => { if (next) onChange(next === 'all' ? '' : next); }}>
        <SelectTrigger aria-label="Category" className="teamup-category-trigger">
            <span className="teamup-inline">{value && <CategoryIcon category={value} size={17} />}{categoryLabels[value] ?? allLabel ?? 'Choose a category'}</span>
        </SelectTrigger>
        <SelectContent className="acl-academic-term-dropdown teamup-choice-popup" align="start" alignItemWithTrigger={false}>
            {allLabel && <SelectItem value="all">{allLabel}</SelectItem>}
            {Object.entries(categoryLabels).map(([id, label]) => <SelectItem key={id} value={id} className="teamup-category-option">
                <CategoryIcon category={id} size={18} /><span><strong>{label}</strong><small>{categoryDescriptions[id]}</small></span>
            </SelectItem>)}
        </SelectContent>
    </Select>;
}

const optionValue = option => typeof option === 'string' ? option : option.value;
const optionLabel = option => typeof option === 'string' ? option : option.label;

export function ChipPicker({ label, values, onChange, options = [], placeholder, hint, custom = true, disabled = false }) {
    const [input, setInput] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const id = useId();
    const query = input.trim();
    const comparable = value => value.toLowerCase();
    const selected = new Set(values.map(comparable));
    const matches = options.filter(option => !selected.has(comparable(optionValue(option))) &&
        optionLabel(option).toLowerCase().includes(query.toLowerCase())).slice(0, 6);
    const newValue = custom && query.length > 0 && query.length <= 70 && !selected.has(comparable(query)) &&
        !matches.some(option => comparable(optionValue(option)) === comparable(query));
    const choices = newValue ? [...matches, { value: query, label: `Add “${query}”` }] : matches;
    const expanded = open && !disabled && choices.length > 0 && values.length < 25;
    function add(value) {
        if (values.length >= 25 || selected.has(comparable(value))) return;
        onChange([...values, value]);
        setInput('');
        setActive(-1);
        setOpen(false);
    }
    function keyboard(event) {
        if (event.key === 'Escape' && open) {
            event.stopPropagation();
            setOpen(false);
        } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && choices.length) {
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
    return <div className="teamup-field teamup-chip-field">
        <label htmlFor={id}>{label}</label>
        {!!values.length && <ul className="teamup-tags">{values.map(value => <li key={value}>
            <span>{optionLabel(options.find(option => optionValue(option) === value) ?? value)}</span>
            <button type="button" aria-label={`Remove ${value}`} onClick={() => onChange(values.filter(item => item !== value))}><X size={13} aria-hidden="true" /></button>
        </li>)}</ul>}
        <div className="teamup-picker" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
            <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={`${id}-choices`}
                aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined}
                aria-describedby={hint ? `${id}-hint` : undefined} placeholder={values.length >= 25 ? '25 selections added' : placeholder}
                disabled={disabled || values.length >= 25} value={input} maxLength={70}
                onFocus={() => setOpen(true)} onChange={event => { setInput(event.target.value); setOpen(true); setActive(-1); }} onKeyDown={keyboard} />
            <Button type="button" variant="ghost" size="icon" disabled={disabled || values.length >= 25}
                aria-label={newValue ? `Add ${query}` : `Show ${label.toLowerCase()} suggestions`}
                onClick={() => { if (newValue) add(query); else { setOpen(!open); setActive(-1); } }}>
                {newValue ? <Plus size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </Button>
            <ul id={`${id}-choices`} className="teamup-combobox-menu" role="listbox" aria-label={`${label} suggestions`} hidden={!expanded}>
                {expanded && choices.map((option, index) => <li key={optionValue(option)} id={`${id}-option-${index}`}
                    role="option" aria-selected={active === index} onMouseDown={event => event.preventDefault()}
                    onClick={() => add(optionValue(option))}>{optionLabel(option)}</li>)}
            </ul>
        </div>
        {open && query && !custom && !choices.length && !disabled && <small role="status">No matching options.</small>}
        {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>;
}
