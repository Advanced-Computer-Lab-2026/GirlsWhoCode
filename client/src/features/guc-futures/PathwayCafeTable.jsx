import { useState } from 'react';
import { Bookmark, Sparkles } from 'lucide-react';
import cafeTableTopView from '../../assets/guc-futures/cafe-table-topview.png';
import { PATHWAY_TABLE_CATEGORIES } from './pathwayCategories.js';

export function PathwayCafeTableSkeleton() {
  const renderDrinkSkeleton = (key) => (
    <div key={key} className="flex flex-col items-center">
      <div
        className="h-28 w-28 animate-pulse border-2 border-[#8b5e43]/35 bg-[#f3e4cb]/80 shadow-[0_8px_12px_rgba(44,24,14,0.22)] sm:h-32 sm:w-32 lg:h-36 lg:w-36 xl:h-40 xl:w-40"
        style={{ borderRadius: '9999px' }}
      />
      <div className="mt-1.5 flex w-[215px] flex-col items-center gap-1.5 border-2 border-[#5b3d2e]/45 bg-[#fffdf7]/88 px-3 py-2 shadow-[3px_3px_0_rgba(124,81,59,0.35)]">
        <div className="h-4 w-32 animate-pulse bg-[#d8c1a0]/85" />
        <div className="h-3 w-40 animate-pulse bg-[#e6d5ba]/85" />
      </div>
    </div>
  );

  return (
    <div
      aria-busy="true"
      aria-label="Loading café table pathways"
      className="relative mx-auto mt-2.5 flex w-full max-w-[1540px] flex-1 overflow-hidden border-[3px] border-[#5b3d2e] bg-[#7c513b] shadow-[0_6px_0_#7c513b]"
    >
      <div className="relative flex w-full flex-1 flex-col justify-center overflow-hidden px-4 py-4 sm:px-8 sm:py-5">
        <img
          aria-hidden="true"
          src={cafeTableTopView}
          alt=""
          className="gf-pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />

        <div className="relative z-10 mb-2.5 flex justify-center">
          <div className="h-7 w-72 animate-pulse border border-[#8b5e43]/40 bg-[#fffdf7]/85 shadow-[2px_2px_0_rgba(124,81,59,0.2)] sm:w-96" />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center gap-3.5 lg:gap-4">
          <div className="grid w-full grid-cols-1 place-items-center gap-4 sm:grid-cols-3 lg:gap-8">
            {[1, 2, 3].map((slot) => renderDrinkSkeleton(`top-${slot}`))}
          </div>
          <div className="grid w-full max-w-3xl grid-cols-1 place-items-center gap-4 sm:grid-cols-2 lg:gap-10">
            {[4, 5].map((slot) => renderDrinkSkeleton(`bottom-${slot}`))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PathwayCafeTable({ pathways, savedPathwayIds, onSelectCategory }) {
  const [zooming, setZooming] = useState(null);

  function handleDrinkClick(category) {
    if (zooming) return;
    setZooming(category);
    window.setTimeout(() => {
      onSelectCategory(category.key);
    }, 340);
  }

  const topRow = PATHWAY_TABLE_CATEGORIES.filter((c) => c.row === 'top');
  const bottomRow = PATHWAY_TABLE_CATEGORIES.filter((c) => c.row === 'bottom');

  function renderDrinkSpot(cat) {
    const matching = pathways.filter((p) => p.category === cat.key);
    const savedInCat = matching.filter((p) => savedPathwayIds.has(p.id)).length;
    const isTarget = zooming?.key === cat.key;

    return (
      <button
        key={cat.key}
        type="button"
        onClick={() => handleDrinkClick(cat)}
        className={`group relative flex flex-col items-center focus:outline-none ${
          isTarget ? 'z-30 scale-110 transition-transform duration-300' : 'z-10'
        }`}
      >
        {/* Top-down pixel drink on coaster */}
        <div className="relative flex h-28 w-28 items-center justify-center transition-transform duration-200 ease-out group-hover:-translate-y-1.5 group-hover:scale-105 sm:h-32 sm:w-32 lg:h-36 lg:w-36 xl:h-40 xl:w-40">
          <img
            src={cat.topDownSrc}
            alt={`${cat.label} — ${cat.drinkName}`}
            className="h-full w-full object-contain drop-shadow-[0_8px_8px_rgba(44,24,14,0.36)] transition duration-200 group-hover:drop-shadow-[0_14px_14px_rgba(44,24,14,0.46)]"
          />
          {savedInCat > 0 && (
            <span
              className="absolute -right-1 -top-1 inline-flex items-center gap-1 border-2 border-[#3f523a] bg-[#5d7357] px-1.5 py-0.5 text-xs font-bold text-[#fffaf0] shadow-[2px_2px_0_#322118]"
              title={`${savedInCat} saved in ${cat.label}`}
            >
              <Bookmark size={11} fill="currentColor" /> {savedInCat}
            </span>
          )}
        </div>

        {/* Cozy Kraft Coaster Label Card */}
        <div className="mt-1.5 min-w-[200px] max-w-[245px] border-2 border-[#5b3d2e] bg-[#fffdf7]/95 px-3 py-1.5 text-center shadow-[3px_3px_0_#7c513b] transition duration-200 group-hover:border-[#c96436] group-hover:bg-[#fffaf0] group-hover:shadow-[4px_4px_0_#c96436]">
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-base font-bold leading-tight text-[#322118] sm:text-lg">
              {cat.label}
            </span>
            <span className="shrink-0 bg-[#5d7357] px-1.5 py-0.5 text-xs font-bold text-[#fffaf0]">
              {matching.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-semibold leading-tight text-[#6d5446] sm:text-[13px]">
            {cat.tagline}
          </p>
        </div>
      </button>
    );
  }

  return (
    <div className="relative mx-auto mt-2.5 flex w-full max-w-[1540px] flex-1 overflow-hidden border-[3px] border-[#5b3d2e] shadow-[0_6px_0_#7c513b]">
      {/* Animated zoom container that zooms smoothly right into the clicked drink */}
      <div
        style={{
          transformOrigin: zooming?.origin ?? '50% 50%',
        }}
        className={`relative flex w-full flex-1 flex-col justify-center overflow-hidden px-4 py-4 transition-all duration-300 ease-in sm:px-8 sm:py-5 ${
          zooming ? 'scale-[2.05] opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        {/* Top-down pixel-art wooden café table + linen runner background */}
        <img
          aria-hidden="true"
          src={cafeTableTopView}
          alt=""
          className="gf-pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        {/* Subtle helper prompt tucked cleanly at top of linen runner */}
        <div className="relative z-10 mb-2.5 flex justify-center">
          <span className="inline-flex items-center gap-1.5 border border-[#8b5e43]/50 bg-[#fffdf7]/90 px-3.5 py-0.5 text-sm font-bold text-[#5b3d2e] shadow-[2px_2px_0_rgba(124,81,59,0.2)]">
            <Sparkles size={14} className="text-[#c96436]" /> Click any drink on the table to zoom into its pathways
          </span>
        </div>

        {/* Two cozy staggered rows of top-down drinks on the linen runner */}
        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center gap-3.5 lg:gap-4">
          <div className="grid w-full grid-cols-1 place-items-center gap-4 sm:grid-cols-3 lg:gap-8">
            {topRow.map((cat) => renderDrinkSpot(cat))}
          </div>
          <div className="grid w-full max-w-3xl grid-cols-1 place-items-center gap-4 sm:grid-cols-2 lg:gap-10">
            {bottomRow.map((cat) => renderDrinkSpot(cat))}
          </div>
        </div>
      </div>
    </div>
  );
}
