import { ArrowLeft, ChevronLeft, ChevronRight, FileText, Library, List, Search, Users, X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { Button } from '../../../components/ui/button.jsx';
import { useFitToViewport } from './useReaderLayout.js';
import { LIBRARY_ART } from './libraryUtils.js';

// Shared chrome for the Learning library. Every state (loading, shelves, list,
// reader) renders inside one LibraryFrame, so moving between them never moves
// the page. Styles live in library.css under the .lib root.

// The fixed box every library state lives in: a toolbar row and a body that
// ends at the bottom of the viewport on desktop (--lib-fit-h).
export function LibraryFrame({ mode, children }) {
    const ref = useRef(null);
    useFitToViewport(ref);
    return <div ref={ref} className="lib-frame" data-mode={mode}>{children}</div>;
}

// One toolbar row: collection tools, the summary chips and the section switch.
export function LibraryToolbar({ children, chips, section, onSection }) {
    return (
        <div className="lib-toolbar">
            <div className="lib-toolbar__tools">{children}</div>
            {chips}
            <SectionTabs section={section} onSection={onSection} />
        </div>
    );
}

export function SearchField({ value, onChange, onSubmit, placeholder, label }) {
    return (
        <div className="lib-search">
            <Search aria-hidden="true" />
            <input type="search" aria-label={label} placeholder={placeholder} value={value} maxLength={80}
                onChange={event => onChange(event.target.value)}
                onBlur={() => onSubmit?.()}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); onSubmit?.(); } }} />
            {value && (
                <button type="button" className="lib-search__clear" aria-label="Clear search"
                    onClick={() => { onChange(''); onSubmit?.(''); }}><X aria-hidden="true" /></button>
            )}
        </div>
    );
}

// Shelves or list, as two square icon buttons with tooltips.
export function ViewToggle({ view, onChange }) {
    return (
        <div className="lib-toggle" role="group" aria-label="Library display">
            <button type="button" aria-pressed={view === 'shelf'} aria-label="Shelves" title="Shelves" onClick={() => onChange('shelf')}><Library aria-hidden="true" /></button>
            <button type="button" aria-pressed={view === 'list'} aria-label="List" title="List" onClick={() => onChange('list')}><List aria-hidden="true" /></button>
        </div>
    );
}

// Real totals that double as filters or shortcuts: [{ key, label, count, pressed, onClick }].
export function FilterChips({ label, chips }) {
    return (
        <div className="lib-chips" role="group" aria-label={label}>
            {chips.map(chip => (
                <button key={chip.key} type="button" className="lib-filter-chip" aria-pressed={chip.pressed ?? undefined} onClick={chip.onClick}>
                    {chip.label}<span className="lib-filter-chip__count">{chip.count ?? '–'}</span>
                </button>
            ))}
        </div>
    );
}

export function SectionTabs({ section, onSection }) {
    return (
        <div className="lib-sections" role="tablist" aria-label="Learning library sections">
            {[['mine', 'My materials', FileText], ['community', 'Community library', Users]].map(([value, label, Icon]) => (
                <button key={value} type="button" role="tab" aria-selected={section === value} onClick={() => onSection(value)}>
                    <Icon aria-hidden="true" />{label}
                </button>
            ))}
        </div>
    );
}

// One pager for list views. `label` is what the reader sees ("Page 2 of 6").
export function Pager({ label, canPrev, canNext, onPrev, onNext, name = 'Pages' }) {
    return (
        <nav className="lib-pager" aria-label={name}>
            {(canPrev || canNext) && <Button size="icon-sm" variant="ghost" aria-label="Previous" disabled={!canPrev} onClick={onPrev}><ChevronLeft /></Button>}
            <span aria-live="polite">{label}</span>
            {(canPrev || canNext) && <Button size="icon-sm" variant="ghost" aria-label="Next" disabled={!canNext} onClick={onNext}><ChevronRight /></Button>}
        </nav>
    );
}

export function StatusRow({ children, pager }) {
    return <div className="lib-status"><p aria-live="polite">{children}</p>{pager}</div>;
}

// The selected volume's details, written on a note lying on the lowest shelf.
export function ShelfNote({ chip, title, meta, details, actions }) {
    return (
        <div className="lib-note">
            <div className="lib-note__main">
                <span className="lib-chip" data-tone="pine">{chip}</span>
                <h3 title={title}>{title}</h3>
                {meta && <p className="lib-note__meta">{meta}</p>}
            </div>
            {details && <div className="lib-note__details">{details}</div>}
            <div className="lib-note__actions">{actions}</div>
        </div>
    );
}

// An open volume: a page brought close, in front of the library it came from.
// Desktop: the page fills the frame and only the document scrolls. Phones: the
// page scrolls with the document and the bar and reading tabs stay pinned.
export function ReaderShell({ onBack, menu, chips, title, children }) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const node = ref.current;
        const bar = node?.querySelector('.lib-page__bar');
        if (!bar) return undefined;
        const observer = new ResizeObserver(() => node.style.setProperty('--lib-bar-h', `${bar.getBoundingClientRect().height}px`));
        observer.observe(bar);
        // Opened from further down the list (phones): start at the top of the page.
        if (node.getBoundingClientRect().top < 0) node.scrollIntoView({ block: 'start' });
        return () => observer.disconnect();
    }, []);
    return (
        <div className="lib-reading">
            <img className="lib-reading__backdrop" src={LIBRARY_ART} alt="" draggable={false} />
            <article ref={ref} className="lib-page" aria-label={title}>
                <div className="lib-page__bar">
                    <Button size="sm" variant="ghost" className="lib-page__back" onClick={onBack}><ArrowLeft />Back to library</Button>
                    <div className="lib-page__title">
                        <h2 title={title}>{title}</h2>
                        {chips && <div className="lib-page__chips">{chips}</div>}
                    </div>
                    {menu}
                </div>
                {children}
            </article>
        </div>
    );
}

// Details shown at the top of the scrolling document.
export function ReaderIntro({ meta, description, extra }) {
    if (!meta && !description && !extra) return null;
    return (
        <header className="lib-page__intro">
            {meta && <p className="lib-page__meta">{meta}</p>}
            {description && <p className="lib-page__desc">{description}</p>}
            {extra}
        </header>
    );
}
