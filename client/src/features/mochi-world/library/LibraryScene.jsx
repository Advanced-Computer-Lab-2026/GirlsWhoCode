import { useEffect, useState } from 'react';
import { BookOpen, Braces, ChevronLeft, ChevronRight, CircuitBoard, Database, Eye, Layers, Network, Sigma } from 'lucide-react';
import { volumeTone } from './VolumeCover.jsx';
import { courseOf, coverFit, coverTitle, emblemFor, LIBRARY_ART, SHELF_SIZE } from './libraryUtils.js';

// The painted library, framed on its bookcase. Everything on the shelves is
// placed in the painting's own pixels (painted-library.webp, 1648 × 927):
//   top compartment     x 520–1205, y 225–365  → books 1–3
//   middle compartment  x 520–1205, y 380–510  → books 4–6
//   bottom compartment  x 520–1205, y 535–665  → the selected volume's note
//   pillars             x 455–515 and 1210–1265 → shelf arrows
//   base board          y 665–695               → shelf number
// library.css (.lib-scene) turns these into percentages and frames the view
// on the bookcase so the books stay large at every size.

const EMBLEM_ICONS = { database: Database, circuit: CircuitBoard, layers: Layers, sigma: Sigma, eye: Eye, network: Network, braces: Braces, book: BookOpen };
const COVER_ART = tone => `/mochi-world/illustrated/library/book-cover-${tone}.webp`;

// Painted covers are used as soon as the artwork exists in public/. Until then
// the interim cover is drawn (see .lib-tome[data-art="interim"]).
let coverArtProbe = null;
function useCoverArt() {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        let live = true;
        coverArtProbe ??= new Promise(resolve => {
            const image = new Image();
            image.onload = () => resolve(true);
            image.onerror = () => resolve(false);
            image.src = COVER_ART(0);
        });
        coverArtProbe.then(value => { if (live) setReady(value); });
        return () => { live = false; };
    }, []);
    return ready;
}

function Tome({ item, selected, art, opening, onSelect, onOpen }) {
    const code = courseOf(item);
    const title = coverTitle(item);
    const tone = volumeTone(code);
    const Emblem = EMBLEM_ICONS[emblemFor(item)];
    const openable = item.status !== 'REMOVED';
    return (
        <button type="button" className="lib-tome" data-tone={tone} data-art={art ? 'painted' : 'interim'} data-id={item.id}
            aria-pressed={selected} aria-label={`${item.title}, ${code}${selected ? '. Press Enter again to open' : ''}`} title={item.title}
            onClick={() => (selected && openable ? onOpen(item.id) : onSelect(item.id))}
            onDoubleClick={() => { if (openable) onOpen(item.id); }}
            style={{ '--fit': coverFit(title), viewTransitionName: opening ? 'lib-volume' : undefined }}>
            {art && <img className="lib-tome__art" src={COVER_ART(tone)} alt="" draggable={false} />}
            <span className="lib-tome__face" aria-hidden="true">
                <span className="lib-tome__code">{code === 'General study' ? 'General' : code}</span>
                <span className="lib-tome__title">{title}</span>
                <Emblem className="lib-tome__emblem" />
            </span>
        </button>
    );
}

export default function LibraryScene({ books, loading = false, selected, onSelect, onOpen, pager, shelfLabel, note, empty, openingId }) {
    const art = useCoverArt();
    const rows = [books.slice(0, 3), books.slice(3, SHELF_SIZE)];
    return (
        <div className="lib-scene" aria-busy={loading || undefined}>
            <div className="lib-scene__view">
                <div className="lib-scene__stage">
                    <img className="lib-scene__art" src={LIBRARY_ART} alt="" width={1648} height={927} draggable={false} fetchPriority="high" />
                    <div className="lib-scene__shelves" role="group" aria-label="Bookshelf">
                        {rows.map((row, index) => (
                            <div key={index} className="lib-scene__row" data-row={index}>
                                {loading
                                    ? [0, 1, 2].map(slot => <span key={slot} className="lib-tome is-placeholder" aria-hidden="true" />)
                                    : row.map(item => (
                                        <Tome key={item.id} item={item} art={art} selected={selected?.id === item.id} opening={openingId === item.id}
                                            onSelect={onSelect} onOpen={onOpen} />
                                    ))}
                            </div>
                        ))}
                        {!loading && books.length === 0 && empty && <div className="lib-scene__empty">{empty}</div>}
                    </div>
                    {pager && (pager.canPrev || pager.canNext) && <>
                        <button type="button" className="lib-scene__turn" data-side="prev" aria-label="Previous shelf" disabled={!pager.canPrev} onClick={pager.onPrev}><ChevronLeft aria-hidden="true" /></button>
                        <button type="button" className="lib-scene__turn" data-side="next" aria-label="Next shelf" disabled={!pager.canNext} onClick={pager.onNext}><ChevronRight aria-hidden="true" /></button>
                    </>}
                    {shelfLabel && <p className="lib-scene__label" aria-live="polite">{shelfLabel}</p>}
                </div>
            </div>
            <aside className="lib-scene__note" aria-label="Selected volume" aria-live="polite">
                {loading ? <div className="lib-note is-placeholder" aria-hidden="true"><span /><span /><span /></div> : note}
            </aside>
        </div>
    );
}
