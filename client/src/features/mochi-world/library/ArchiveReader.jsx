import { useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, FileText, Layers, ListChecks } from 'lucide-react';
import SourceNotes from './SourceNotes.jsx';
import MaterialViewer from './MaterialViewer.jsx';

const TABS = [['source', 'Original notes', BookOpen], ['SUMMARY', 'Summary', FileText], ['FLASHCARDS', 'Flashcards', Layers], ['QUESTIONS', 'Practice questions', ListChecks]];

// The element that actually scrolls the document: the reader's own pane on
// desktop, the page itself on phones (see .lib-page__scroll in library.css).
function scrollerOf(pane) {
    if (!pane) return null;
    return /auto|scroll/.test(getComputedStyle(pane).overflowY) ? pane : document.scrollingElement;
}

// One row of tabs (the notes, then each AI study aid) above one scrolling pane.
// Each tab remembers its own reading position, and visited tabs stay mounted
// so a flashcard or revealed answer is still there when you come back.
export default function ArchiveReader({ material, text, intro = null, allowAids = true, onGenerate, generating, failure, sourceLabel }) {
    const [mode, setMode] = useState('source');
    const [visited, setVisited] = useState(() => new Set(['source']));
    const paneRef = useRef(null);
    const panelRefs = useRef({});
    const positions = useRef({});
    const pending = useRef(false);
    const tabs = allowAids ? TABS : TABS.slice(0, 1);
    const current = tabs.some(([key]) => key === mode) ? mode : 'source';

    const choose = key => {
        if (key === current) return;
        const scroller = scrollerOf(paneRef.current);
        if (scroller) positions.current[current] = scroller.scrollTop;
        pending.current = true;
        setVisited(set => (set.has(key) ? set : new Set(set).add(key)));
        setMode(key);
    };

    // Restore the tab's own position; a first visit opens at the start of that
    // tab's content, never further down than where the reader already was.
    useLayoutEffect(() => {
        if (!pending.current) return;
        pending.current = false;
        const pane = paneRef.current;
        const scroller = scrollerOf(pane);
        const panel = panelRefs.current[current];
        if (!scroller || !panel) return;
        const saved = positions.current[current];
        if (saved !== undefined) { scroller.scrollTop = saved; return; }
        const pinned = scroller === pane ? 0 : (pane.closest('.lib-page')?.querySelector('.lib-book__tabs')?.getBoundingClientRect().bottom ?? 0);
        const start = panel.getBoundingClientRect().top - (scroller === pane ? pane.getBoundingClientRect().top : 0) + scroller.scrollTop - pinned - 12;
        scroller.scrollTop = Math.max(0, Math.min(scroller.scrollTop, start));
    }, [current]);

    const onKeyDown = event => {
        const index = tabs.findIndex(([key]) => key === current);
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (event.key === 'Home' || event.key === 'End' || step) {
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + step + tabs.length) % tabs.length;
            choose(tabs[next][0]);
            event.currentTarget.querySelectorAll('[role="tab"]')[next]?.focus();
        }
    };

    return (
        <div className="lib-book">
            {tabs.length > 1 && (
                <div className="lib-book__tabs">
                    <div className="lib-tabs" role="tablist" aria-label="Reading mode" onKeyDown={onKeyDown}>
                        {tabs.map(([key, label, Icon]) => (
                            <button key={key} type="button" role="tab" id={`lib-tab-${key}`} aria-controls={`lib-panel-${key}`} className="lib-tab"
                                aria-selected={current === key} tabIndex={current === key ? 0 : -1} onClick={() => choose(key)}>
                                <Icon aria-hidden="true" />{label}
                                {key !== 'source' && <span className="lib-tab__badge">AI</span>}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div ref={paneRef} className="lib-page__scroll" tabIndex={-1}>
                <div className="lib-page__column">
                    {intro}
                    {tabs.filter(([key]) => visited.has(key)).map(([key]) => (
                        <div key={key} ref={node => { panelRefs.current[key] = node; }} id={`lib-panel-${key}`} className="lib-paper"
                            role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `lib-tab-${key}` : undefined} hidden={key !== current}>
                            {key === 'source'
                                ? <><p className="lib-kicker">Saved source · Not verified by the university</p><SourceNotes text={text} className="lib-prose" /></>
                                : <><p className="lib-kicker">AI study aid · Generated only from this material</p>
                                    <MaterialViewer material={material} section={key} hideTabs onGenerate={onGenerate} generating={generating} failure={failure} sourceLabel={sourceLabel} /></>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
