import { Bookmark, LockKeyhole, Share2 } from 'lucide-react';
import pathwayMug from '../../assets/guc-futures/pathway-mug-card.png';

export function FutureRecipeCard({ pathway, evidenceKeys, saved, saving, isAdvising, shared, onSave, onShare, onOpen, large = false }) {
  return <article onClick={onOpen} onKeyDown={(event) => { if (onOpen && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen(); } }} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} className={`relative mx-auto aspect-[.79] w-full ${large ? 'max-w-[33rem]' : 'max-w-sm'} transition duration-200 ${onOpen ? 'cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500' : ''} hover:-translate-y-1`} aria-label={`${pathway.title} pathway${onOpen ? '. Open pathway details.' : ''}`}>
      <img aria-hidden="true" src={pathwayMug} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-xl" />
      <div className="absolute left-[18%] right-[27%] top-[57%] bottom-[18%] flex min-h-0 flex-col items-center text-center">
      <h3 className="max-w-[94%] text-base font-bold leading-5 text-stone-950 sm:text-lg">{pathway.title}</h3>
      <div className="mt-auto flex flex-wrap items-center justify-center gap-2"><button type="button" onClick={(event) => { event.stopPropagation(); onSave(); }} disabled={saving} className={`inline-flex items-center justify-center gap-1.5 border-2 border-[#2c201b] px-3 py-1.5 font-mono text-xs font-bold transition disabled:opacity-60 ${saved ? 'bg-[#dceee2] text-[#244534] shadow-[2px_2px_0_#6d4432]' : 'bg-[#fff1d6] text-[#2c201b] shadow-[2px_2px_0_#6d4432] hover:translate-y-0.5 hover:shadow-none'}`}><Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />{saved ? 'SAVED' : 'SAVE'}</button>{saved && isAdvising && <button type="button" onClick={(event) => { event.stopPropagation(); onShare(); }} className="inline-flex items-center gap-1 border-b-2 border-[#7e5035] px-1 pb-0.5 font-mono text-[0.68rem] font-bold text-[#5b3829] hover:text-[#2c201b]">{shared ? <><LockKeyhole size={13} /> PRIVATE</> : <><Share2 size={13} /> SHARE</>}</button>}</div>
      </div>
    </article>;
}
