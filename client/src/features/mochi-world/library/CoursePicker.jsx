import { useId, useState } from 'react';
import { Input } from '../../../components/ui/input.jsx';

const labelOf = course => `${course.code} · ${course.name}`;

// Type-to-search picker over the GUC course catalogue (native datalist, so it
// works with the keyboard and screen readers). Calls onChange with a course id
// once the text matches a catalogue course, or with '' when cleared.
export default function CoursePicker({ courses, value, onChange, placeholder = 'Type a course code or name', required = false, ariaLabel }) {
    const listId = useId();
    const selected = courses.find(c => c.id === value);
    const [text, setText] = useState(selected ? labelOf(selected) : '');
    const [shownFor, setShownFor] = useState(value);
    if (shownFor !== value) {
        setShownFor(value);
        setText(selected ? labelOf(selected) : '');
    }
    const change = event => {
        const next = event.target.value;
        setText(next);
        const match = courses.find(c => labelOf(c) === next)
            ?? courses.find(c => c.code.replace(/\s+/g, '').toLowerCase() === next.replace(/\s+/g, '').toLowerCase());
        const id = match?.id ?? '';
        setShownFor(id);
        if (id !== value) onChange(id);
    };
    return (
        <>
            <Input list={listId} value={text} onChange={change} placeholder={placeholder} required={required} aria-label={ariaLabel}
                aria-invalid={text.trim() && !selected ? true : undefined} autoComplete="off" />
            <datalist id={listId}>
                {courses.map(c => <option key={c.id} value={labelOf(c)} />)}
            </datalist>
        </>
    );
}
