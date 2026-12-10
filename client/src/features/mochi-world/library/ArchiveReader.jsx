import { useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import SourceNotes from './SourceNotes.jsx';
import MaterialViewer from './MaterialViewer.jsx';

export default function ArchiveReader({ material, text, allowAids=true, onGenerate, generating, failure, sourceLabel }) {
    const [mode,setMode]=useState('source');
    return <div className="mochi-archive-reading-book">
        <div className="mochi-archive-reading-tabs" role="group" aria-label="Reading mode">
            <button type="button" aria-pressed={mode==='source'} onClick={()=>setMode('source')}><BookOpen /> Original notes</button>
            {allowAids&&<button type="button" aria-pressed={mode==='aids'} onClick={()=>setMode('aids')}><Sparkles /> AI study aids</button>}
        </div>
        <div className="mochi-archive-reading-paper">
            {mode==='source'||!allowAids?<><p className="mochi-journal-kicker">Saved source · Not verified by the university</p><SourceNotes text={text}/></>:<><p className="mochi-journal-kicker">Private study aids · Generated from this material</p><MaterialViewer material={material} onGenerate={onGenerate} generating={generating} failure={failure} sourceLabel={sourceLabel}/></>}
        </div>
    </div>;
}
