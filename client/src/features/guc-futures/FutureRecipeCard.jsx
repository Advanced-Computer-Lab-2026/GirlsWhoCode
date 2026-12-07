import { Bookmark, LockKeyhole, Share2 } from 'lucide-react';
import pathwayMug from '../../assets/guc-futures/pathway-mug-card.png';

export function FutureRecipeCard({ pathway, evidenceKeys, saved, saving, isAdvising, shared, onSave, onShare, onOpen, large = false }) {
  return <article onClick={onOpen} onKeyDown={(event) => { if (onOpen && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen(); } }} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} className={`relative mx-auto aspect-[.79] w-full ${large ? 'max-w-[33rem]' : 'max-w-sm'} transition duration-200 ${onOpen ? 'cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500' : ''} hover:-translate-y-1`} aria-label={`${pathway.title} pathway${onOpen ? '. Open pathway details.' : ''}`}>
      <img aria-hidden="true" src={pathwayMug} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-xl" />
      <div className="absolute left-[18%] right-[27%] top-[47%] bottom-[24%] flex min-h-0 flex-col items-center text-center">
      <h3 className="text-xl font-bold leading-7 text-stone-950 sm:text-2xl">{pathway.title}</h3>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3"><button type="button" onClick={(event) => { event.stopPropagation(); onSave(); }} disabled={saving} className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition disabled:opacity-60 ${saved ? 'border border-emerald-700 bg-emerald-50 text-emerald-900' : 'bg-stone-900 text-white hover:bg-stone-800'}`}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>{saved && isAdvising && <button type="button" onClick={(event) => { event.stopPropagation(); onShare(); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-950 hover:underline">{shared ? <><LockKeyhole size={15} /> Private</> : <><Share2 size={15} /> Share</>}</button>}</div>
      </div>
    </article>;
}
