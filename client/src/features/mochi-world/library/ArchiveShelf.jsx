import { volumeTone } from './VolumeCover.jsx';
import { courseOf } from './libraryUtils.js';

// Whole words that fit on a spine; never cut a word in half.
const spineTitle = item => {
    const words = String(item.title ?? '').replace(/^my notes:\s*/i, '').replace(/[:,].*$/, '').trim().split(/\s+/);
    let out = '';
    for (const word of words) {
        const next = out ? `${out} ${word}` : word;
        if (next.length > 18) break;
        out = next;
    }
    const shown = out || words[0];
    return shown.split(' ').map(word => (word.length > 11 ? word.slice(0, 10) + '…' : word)).join(' ');
};

// The painted shelves with up to six volumes, plus a docked preview card.
// Paging, search and the preview content belong to the caller.
export default function ArchiveShelf({ items, selected, onSelect, onOpen, preview }) {
    return (
        <div className="lib-stage mochi-archive mochi-archive-v12">
            <div className="mochi-archive-scene" role="group" aria-label="Illustrated library shelves">
                <img className="mochi-archive-scene-image" src="/mochi-world/illustrated/painted-library.webp" alt="" width={1648} height={928} draggable={false} />
                {[0, 1, 2].map(row => (
                    <div key={row} className="mochi-archive-shelf" data-row={row}>
                        {items.slice(row * 2, row * 2 + 2).map(item => {
                            const code = courseOf(item);
                            return (
                                <button type="button" key={item.id} className="mochi-archive-book lib-book-spine" data-tone={volumeTone(code)}
                                    aria-pressed={selected?.id === item.id} title={item.title} aria-label={`Select ${item.title}`}
                                    onClick={() => onSelect(item.id)}
                                    onDoubleClick={() => { if (item.status !== 'REMOVED') onOpen(item.id); }}>
                                    <span className="mochi-archive-book-course">{code === 'General study' ? 'General' : code}</span>
                                    <span className="mochi-archive-short-title">{spineTitle(item)}</span>
                                </button>
                            );
                        })}
                    </div>
                ))}
            </div>
            <aside className="lib-preview" aria-label="Selected volume">{preview}</aside>
        </div>
    );
}
