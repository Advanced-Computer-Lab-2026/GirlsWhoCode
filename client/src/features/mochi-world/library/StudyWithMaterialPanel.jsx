import { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X, Search, Library } from 'lucide-react';
import SourceNotes from './SourceNotes.jsx';
import MaterialViewer from './MaterialViewer.jsx';
import VolumeCover from './VolumeCover.jsx';
import { useMaterialList, useOpenMaterial } from './useMaterial.js';

const PAGE_SIZE = 6;
export default function StudyWithMaterialPanel({ onOpenLibrary, onClose }) {
    const { items, loaded } = useMaterialList(0);
    const { material, open, generate, generating, failure } = useOpenMaterial();
    const [query, setQuery] = useState('');
    const [source, setSource] = useState(false);
    const [page, setPage] = useState(0);
    const [opening, setOpening] = useState(false);
    const filtered = items.filter(item => `${item.title} ${item.courseCode ?? ''}`.toLowerCase().includes(query.toLowerCase()));
    const last = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
    const current = Math.min(page, last);
    const volumes = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
    const openVolume = async id => { setSource(false); setOpening(true); try { await open(id); } finally { setOpening(false); } };
    return <section className="mochi-reading-book mochi-book-workspace" aria-label="Study notebook">
        <header className="mochi-reading-toolbar">
            {material ? <button type="button" disabled={Boolean(generating)} onClick={() => {setSource(false);open('');}}><ChevronLeft /> My books</button> : <span className="mochi-book-edition"><BookOpen /> My collection</span>}
            <span>Winter study notebook</span>
            <button type="button" onClick={onClose} aria-label="Return to companion view"><X /> <span>Focus room</span></button>
        </header>
        {material ? <div className="mochi-open-volume">
            <aside className="mochi-book-inside-cover">
                <VolumeCover item={material}/>
                <p className="mochi-journal-kicker">{material.courseCode ?? 'General study'} · Private material</p>
                <h3>{material.title}</h3>
                <p className="mochi-muted">Saved source text and AI-generated study aids. Not verified course publications.</p>
                {material.source?.fileName && <p className="mochi-muted">Source file: {material.source.fileName}</p>}
                <div className="mochi-reading-source-switch"><button type="button" aria-pressed={!source} onClick={() => setSource(false)}>Study aids</button><button type="button" aria-pressed={source} onClick={() => setSource(true)}>Original notes</button></div>
            </aside>
            <div key={`${material.id}-${source}`} className="mochi-reading-content mochi-book-page" tabIndex={0} aria-label={source ? 'Original notes' : 'Study aids'}>{source ? <><p className="mochi-journal-kicker">Original saved source</p><SourceNotes text={material.sourceText || 'Original text is unavailable.'}/></> : <MaterialViewer key={material.id} material={material} onGenerate={generate} generating={generating} failure={failure} />}</div>
        </div> : <>
            <div className="mochi-book-searchbar"><div><h3>Choose a volume</h3><p className="mochi-muted">{loaded ? `${filtered.length} ${filtered.length === 1 ? 'volume' : 'volumes'} · Private library` : 'Opening your library…'}</p></div><label className="mochi-reading-search"><Search aria-hidden="true"/><input value={query} onChange={e => {setQuery(e.target.value);setPage(0);}} placeholder="Search titles or courses" aria-label="Search your materials" /></label></div>
            <div className="mochi-book-spread" aria-busy={opening || !loaded}>
                {[0,1].map(side => <div className="mochi-book-page mochi-book-index" key={side}>
                    <p className="mochi-journal-kicker">{side === 0 ? 'From your shelves' : 'More to discover'}</p>
                    {volumes.slice(side * 3, side * 3 + 3).map(item => <button type="button" className="mochi-volume-entry" key={item.id} disabled={opening} onClick={() => openVolume(item.id)}><VolumeCover item={item} compact/><span className="mochi-volume-description"><small>{item.courseCode ?? 'General study'}</small><strong>{item.title}</strong><span>Open volume <ChevronRight aria-hidden="true"/></span></span></button>)}
                    {!volumes.slice(side * 3, side * 3 + 3).length && <p className="mochi-muted">{!loaded ? 'Loading…' : filtered.length ? 'Room for another book.' : items.length ? 'No matching volumes.' : 'Add notes in your learning library.'}</p>}
                </div>)}
            </div>
            <footer className="mochi-book-footer"><button type="button" className="mochi-reading-library-link" onClick={onOpenLibrary}><Library /> Visit library</button><div className="mochi-book-pagination"><button type="button" disabled={current===0 || opening} onClick={()=>setPage(current-1)} aria-label="Previous volumes"><ChevronLeft/></button><span>{current+1} / {last+1}</span><button type="button" disabled={current===last || opening} onClick={()=>setPage(current+1)} aria-label="Next volumes"><ChevronRight/></button></div></footer>
        </>}
    </section>;
}
