import { useState } from 'react';
import { BookOpen, History, Gift } from 'lucide-react';
import StatsPanel from './StatsPanel.jsx';
import RewardsPanel from './RewardsPanel.jsx';
const pages = [['week','Study week',BookOpen],['history','Session history',History],['collection','Collection',Gift]];
export default function StudyJournal({refreshKey,onStudy}) {
 const [page,setPage]=useState('week');
 return <section className="mochi-journal-final" aria-label="Personal study journal" data-page={page}>
  <header className="mochi-journal-header"><div><p className="mochi-journal-kicker">Your winter study journal</p><h1>Little things add up.</h1></div><nav aria-label="Journal pages">{pages.map(([id,label,Icon])=><button key={id} type="button" aria-pressed={page===id} onClick={()=>setPage(id)}><Icon aria-hidden="true"/>{label}</button>)}</nav></header>
  <div className="mochi-journal-spread"><div className="mochi-journal-paper mochi-journal-left" hidden={page==='collection'}><StatsPanel refreshKey={refreshKey}/></div><div className="mochi-journal-paper mochi-journal-right" hidden={page==='history'}><RewardsPanel refreshKey={refreshKey} onStudy={onStudy} onCollection={()=>setPage('collection')}/></div></div>
 </section>;
}
