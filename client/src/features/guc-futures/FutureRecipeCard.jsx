import { Bookmark, LockKeyhole, Share2 } from 'lucide-react';
import pathwayMug from '../../assets/guc-futures/pathway-mug-card.png';

export function FutureRecipeCard({ pathway, saved, saving, isAdvising, shared, onSave, onShare, onOpen, large = false }) {
  return (
    <article
      className={`relative mx-auto aspect-[1.094] w-full ${large ? 'max-w-[23rem] xl:max-w-[25rem]' : 'max-w-[19rem]'} transition duration-200 ${onOpen ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
    >
      {/* Grounded contact shadow where ceramic mug base meets the linen tray */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[-3%] left-[12%] right-[25%] h-4 bg-[#3b2010]/35 blur-[5px]"
        style={{ borderRadius: '9999px' }}
      />

      <img
        aria-hidden="true"
        src={pathwayMug}
        alt=""
        className="gf-pixel-art pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_6px_8px_rgba(44,24,14,0.22)]"
      />

      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          className="absolute inset-0 z-10 focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500"
          style={{ borderRadius: '42%' }}
          aria-label={`Open details for ${pathway.title}`}
        />
      )}

      {/* Title & Save/Share controls centered cleanly on the smooth cream belly of the mug */}
      <div className="pointer-events-none absolute left-[13%] right-[25%] top-[49%] bottom-[21%] z-20 flex min-h-0 flex-col items-center justify-between text-center">
        <h3 className="max-w-[94%] text-lg font-bold leading-snug text-[#322118] sm:text-xl">
          {pathway.title}
        </h3>

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className={`inline-flex items-center justify-center gap-1.5 border-2 px-3 py-1 text-xs font-bold uppercase tracking-wider transition disabled:opacity-60 ${
              saved
                ? 'border-[#3f523a] bg-[#e2eedf] text-[#283f23] shadow-[2px_2px_0_#5d7357]'
                : 'border-[#5b3d2e] bg-[#fffaf0] text-[#322118] shadow-[2px_2px_0_#8b5e43] hover:translate-y-0.5 hover:shadow-none'
            }`}
          >
            <Bookmark size={13} fill={saved ? 'currentColor' : 'none'} />
            {saved ? 'Saved' : 'Save'}
          </button>

          {saved && isAdvising && (
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1 border border-[#8b5e43] bg-[#fffaf0]/95 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#5b3d2e] shadow-[1px_1px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
            >
              {shared ? (
                <>
                  <LockKeyhole size={12} /> Private
                </>
              ) : (
                <>
                  <Share2 size={12} /> Share
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
