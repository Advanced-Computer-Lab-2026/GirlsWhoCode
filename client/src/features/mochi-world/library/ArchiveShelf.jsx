import { useState } from 'react';
import { BookOpen, List, Library, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { volumeTone } from './VolumeCover.jsx';
import { Button } from '../../../components/ui/button.jsx';
import { Input } from '../../../components/ui/input.jsx';

const course = item => item.course?.code ?? item.courseCode ?? 'General study';
const shortTitle = item => {
    const title = String(item.title ?? '').replace(/^my notes:\s*/i, '').trim();
    const words = title.split(/\s+/);
    const short = words.slice(0, 3).join(' ');
    return short.length > 24 ? short.slice(0, 23).trimEnd() + '…' : short + (words.length > 3 ? '…' : '');
};
export default function ArchiveShelf({ items, onOpen, children, empty='No volumes on this shelf yet.' }) {
    const [view,setView]=useState('shelf');
    const [page,setPage]=useState(0);
    const [query,setQuery]=useState('');
    const [selectedId,setSelectedId]=useState(null);
    const size=6;
    const matching=items.filter(item=>`${item.title} ${course(item)}`.toLowerCase().includes(query.trim().toLowerCase()));
    const last=Math.max(0,Math.ceil(matching.length/size)-1);
    const current=Math.min(page,last);
    const books=matching.slice(current*size,(current+1)*size);
    const selected=books.find(item=>item.id===selectedId) ?? books[0];
    const changePage=next=>{setPage(next);setSelectedId(null);};
    return <div className="mochi-archive mochi-archive-v12">
        <div className="mochi-archive-toolbar">
            {view==='shelf'&&<div className="mochi-shelf-search"><Search aria-hidden="true"/><Input aria-label="Search this collection" placeholder="Search titles or courses" value={query} onChange={e=>{setQuery(e.target.value);changePage(0);}}/></div>}
            <nav aria-label="Shelf pages" className="mochi-shelf-pagination">
                {view==='shelf'&&<>{last>0&&<Button size="sm" variant="outline" aria-label="Previous shelf" disabled={current===0} onClick={()=>changePage(current-1)}><ChevronLeft/></Button>}<span aria-live="polite">{matching.length ? `Shelf ${current+1} of ${last+1} · ${books.length} volumes` : 'No matching volumes'}</span>{last>0&&<Button size="sm" variant="outline" aria-label="Next shelf" disabled={current===last} onClick={()=>changePage(current+1)}><ChevronRight/></Button>}</>}
            </nav><div role="group" aria-label="Library display">
                <Button size="sm" variant={view==='shelf'?'default':'outline'} aria-pressed={view==='shelf'} onClick={()=>setView('shelf')}><Library/>Shelves</Button>
                <Button size="sm" variant={view==='list'?'default':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')}><List/>List</Button>
            </div>
        </div>
        {view==='list'?children:<div className="mochi-shelf-workspace">
            <div className="mochi-archive-scene" aria-label="Illustrated library shelves">
                <img className="mochi-archive-scene-image" src="/mochi-world/illustrated/painted-library.webp" alt="" width={1648} height={928} draggable={false}/>
                {[0,1,2].map(row=><div key={row} className="mochi-archive-shelf" data-row={row}>
                    {books.slice(row*2,row*2+2).map(item=><button type="button" key={item.id} className="mochi-archive-book" data-tone={volumeTone(course(item))} aria-pressed={selected?.id===item.id} title={item.title} onClick={()=>setSelectedId(item.id)} onDoubleClick={()=>{if(item.status!=='REMOVED')onOpen(item.id);}} aria-label={`Select ${item.title}`}>
                        <span className="mochi-archive-book-course">{course(item)==='General study'?'General':course(item)}</span><span className="mochi-archive-short-title">{shortTitle(item)}</span>
                    </button>)}
                </div>)}
            </div>
            <aside className="mochi-shelf-preview" aria-label="Selected volume">
                {selected?<><span className="mochi-shelf-preview-kicker">Selected volume</span><div className="mochi-shelf-preview-cover" data-tone={volumeTone(course(selected))}><BookOpen aria-hidden="true"/><span className="mochi-preview-short-title">{shortTitle(selected)}</span></div><small>{course(selected)}</small><h3>{selected.title}</h3><Button disabled={selected.status==='REMOVED'} onClick={()=>onOpen(selected.id)}><BookOpen/>Open volume</Button></>:<p>{query.trim()?'No matching titles. Try a different search.':empty}</p>}
            </aside>
        </div>}
    </div>;
}
