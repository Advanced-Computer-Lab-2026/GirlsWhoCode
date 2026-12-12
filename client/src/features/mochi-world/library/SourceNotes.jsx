import { Check } from 'lucide-react';
import { INLINE, parseNoteBlocks } from './noteBlocks.js';
import Tex from './Tex.jsx';

// Inline Markdown as React text: code, bold, italic and equations.
export function RichText({ text }) {
    return String(text ?? '').split(INLINE).map((part, index) => {
        if (!part) return null;
        if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
        if (part.length > 4 && (part.startsWith('**') || part.startsWith('__')) && part.endsWith(part.slice(0, 2))) return <strong key={index}>{part.slice(2, -2)}</strong>;
        if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) return <Tex key={index} source={part.slice(1, -1)} />;
        if (part.startsWith('\\(') && part.endsWith('\\)')) return <Tex key={index} source={part.slice(2, -2)} />;
        if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
        return part;
    });
}

function NoteList({ list }) {
    const Tag = list.ordered ? 'ol' : 'ul';
    const tasks = list.items.some(item => item.checked !== undefined);
    return (
        <Tag start={list.start !== 1 ? list.start : undefined} className={tasks ? 'is-tasks' : undefined}>
            {list.items.map((item, index) => (
                <li key={index} data-checked={item.checked}>
                    {item.checked !== undefined && (
                        <span className="note-task" aria-label={item.checked ? 'Done' : 'Not done'} role="img">{item.checked && <Check aria-hidden="true" />}</span>
                    )}
                    <RichText text={item.text} />
                    {item.children && <NoteList list={item.children} />}
                </li>
            ))}
        </Tag>
    );
}

// Saved notes, rendered for reading. The saved text itself is never changed.
export default function SourceNotes({ text, className = 'mochi-note-prose' }) {
    return (
        <article className={className}>
            {parseNoteBlocks(text).map((block, index) => {
                switch (block.type) {
                    case 'code': return (
                        <figure key={index} className="note-code">
                            {block.lang && <figcaption>{block.lang}</figcaption>}
                            <pre tabIndex={0} aria-label={block.lang ? `${block.lang} code` : 'Code'}><code>{block.text}</code></pre>
                        </figure>
                    );
                    case 'math': return <Tex key={index} source={block.text} display />;
                    case 'heading': { const Tag = block.level <= 2 ? 'h3' : 'h4'; return <Tag key={index}><RichText text={block.text} /></Tag>; }
                    case 'quote': return <blockquote key={index}><RichText text={block.text} /></blockquote>;
                    case 'table': return (
                        <div key={index} className="note-table" tabIndex={0} role="region" aria-label="Table">
                            <table>
                                <thead><tr>{block.head.map((cell, c) => <th key={c} scope="col"><RichText text={cell} /></th>)}</tr></thead>
                                <tbody>{block.rows.map((row, r) => <tr key={r}>{block.head.map((_, c) => <td key={c}><RichText text={row[c] ?? ''} /></td>)}</tr>)}</tbody>
                            </table>
                        </div>
                    );
                    case 'list': return <NoteList key={index} list={block} />;
                    default: return <p key={index}><RichText text={block.text} /></p>;
                }
            })}
        </article>
    );
}
