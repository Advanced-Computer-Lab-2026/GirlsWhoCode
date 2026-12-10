import { useState } from 'react';
import { BookOpen, List, Library } from 'lucide-react';
import { volumeTone } from './VolumeCover.jsx';
import { Button } from '../../../components/ui/button.jsx';

// Three readable volumes per painted shelf. Full titles are available in the catalogue.
export default function ArchiveShelf({ items, onOpen, children, empty='No volumes on this shelf yet.' }) {
    const [view,setView]=useState('shelf');
    const [page,setPage]=useState(0);
    const size=9;
    const last=Math.max(0,Math.ceil(items.length/size)-1);
    const current=Math.min(page,last);
    const books=items.slice(current*size,(current+1)*size);
    return <div className="mochi-archive mochi-archive-v8">
        <div className="mochi-archive-toolbar"><nav aria-label="Shelf pages" className="mochi-shelf-pagination">
            {view==='shelf'&&<><Button size="sm" variant="outline" disabled={current===0} onClick={()=>setPage(current-1)}>Previous shelf</Button><span>Shelf {current+1} / {last+1}</span><Button size="sm" variant="outline" disabled={current===last} onClick={()=>setPage(current+1)}>Next shelf</Button></>}
        </nav><div role="group" aria-label="Library display">
            <Button size="sm" variant={view==='shelf'?'default':'outline'} onClick={()=>setView('shelf')}><Library />Shelves</Button>
            <Button size="sm" variant={view==='list'?'default':'outline'} onClick={()=>setView('list')}><List />List</Button>
        </div></div>
        {view==='list'?children:<><div className="mochi-archive-scene" aria-label="Illustrated library shelves">
            {[0,1,2].map(row=><div key={row} className="mochi-archive-shelf" data-row={row}>
                {books.slice(row*3,row*3+3).map(item=><button type="button" key={item.id} className="mochi-archive-book" data-tone={volumeTone(item.course?.code ?? item.courseCode ?? '')} disabled={item.status==='REMOVED'} title={item.title} onClick={()=>onOpen(item.id)} aria-label={`Open ${item.title}`}>
                    <span className="mochi-archive-book-course">{item.course?.code??item.courseCode??'General study'}</span><strong>{item.title}</strong>
                </button>)}
            </div>)}
        </div>{!books.length&&<p className="mochi-archive-empty-note"><BookOpen aria-hidden="true" />{empty}</p>}</>}
    </div>;
}
