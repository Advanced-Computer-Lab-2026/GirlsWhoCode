import { Bookmark, LockKeyhole, Share2 } from 'lucide-react';

// 6 distinct Hot Chocolate mugs (Careers)
import hotChoc1 from '../../assets/guc-futures/drinks/hot-chocolate-1.png';
import hotChoc2 from '../../assets/guc-futures/drinks/hot-chocolate-2.png';
import hotChoc3 from '../../assets/guc-futures/drinks/hot-chocolate-3.png';
import hotChoc4 from '../../assets/guc-futures/drinks/hot-chocolate-4.png';
import hotChoc5 from '../../assets/guc-futures/drinks/hot-chocolate-5.png';
import hotChoc6 from '../../assets/guc-futures/drinks/hot-chocolate-6.png';

// 6 distinct Hot Matcha mugs (Startup & Entrepreneurship)
import hotMatcha1 from '../../assets/guc-futures/drinks/hot-matcha-1.png';
import hotMatcha2 from '../../assets/guc-futures/drinks/hot-matcha-2.png';
import hotMatcha3 from '../../assets/guc-futures/drinks/hot-matcha-3.png';
import hotMatcha4 from '../../assets/guc-futures/drinks/hot-matcha-4.png';
import hotMatcha5 from '../../assets/guc-futures/drinks/hot-matcha-5.png';
import hotMatcha6 from '../../assets/guc-futures/drinks/hot-matcha-6.png';

// 6 distinct Iced Matcha cups (Germany & Exchange)
import icedMatcha1 from '../../assets/guc-futures/drinks/iced-matcha-1.png';
import icedMatcha2 from '../../assets/guc-futures/drinks/iced-matcha-2.png';
import icedMatcha3 from '../../assets/guc-futures/drinks/iced-matcha-3.png';
import icedMatcha4 from '../../assets/guc-futures/drinks/iced-matcha-4.png';
import icedMatcha5 from '../../assets/guc-futures/drinks/iced-matcha-5.png';
import icedMatcha6 from '../../assets/guc-futures/drinks/iced-matcha-6.png';

// 6 distinct Iced Coffee cups (Research & Thesis)
import icedCoffee1 from '../../assets/guc-futures/drinks/iced-coffee-1.png';
import icedCoffee2 from '../../assets/guc-futures/drinks/iced-coffee-2.png';
import icedCoffee3 from '../../assets/guc-futures/drinks/iced-coffee-3.png';
import icedCoffee4 from '../../assets/guc-futures/drinks/iced-coffee-4.png';
import icedCoffee5 from '../../assets/guc-futures/drinks/iced-coffee-5.png';
import icedCoffee6 from '../../assets/guc-futures/drinks/iced-coffee-6.png';

// 6 distinct Herbal Tea mugs (Postgraduate & Scholarships)
import herbalTea1 from '../../assets/guc-futures/drinks/herbal-tea-1.png';
import herbalTea2 from '../../assets/guc-futures/drinks/herbal-tea-2.png';
import herbalTea3 from '../../assets/guc-futures/drinks/herbal-tea-3.png';
import herbalTea4 from '../../assets/guc-futures/drinks/herbal-tea-4.png';
import herbalTea5 from '../../assets/guc-futures/drinks/herbal-tea-5.png';
import herbalTea6 from '../../assets/guc-futures/drinks/herbal-tea-6.png';

const DRINK_FAMILIES = {
  hot_chocolate: {
    variants: [hotChoc1, hotChoc2, hotChoc3, hotChoc4, hotChoc5, hotChoc6],
    aspect: 'aspect-[0.878]',
    shadow: 'left-[11%] right-[29%]',
    overlay: 'left-[10%] right-[29%] top-[66%] bottom-[8%]',
    isIced: false,
  },
  hot_matcha: {
    variants: [hotMatcha1, hotMatcha2, hotMatcha3, hotMatcha4, hotMatcha5, hotMatcha6],
    aspect: 'aspect-[0.878]',
    shadow: 'left-[11%] right-[29%]',
    overlay: 'left-[10%] right-[29%] top-[66%] bottom-[8%]',
    isIced: false,
  },
  iced_matcha: {
    variants: [icedMatcha1, icedMatcha2, icedMatcha3, icedMatcha4, icedMatcha5, icedMatcha6],
    aspect: 'aspect-[0.725]',
    shadow: 'left-[16%] right-[16%]',
    overlay: 'left-[8%] right-[8%] top-[55%] bottom-[25%]',
    isIced: true,
  },
  iced_coffee: {
    variants: [icedCoffee1, icedCoffee2, icedCoffee3, icedCoffee4, icedCoffee5, icedCoffee6],
    aspect: 'aspect-[0.750]',
    shadow: 'left-[16%] right-[16%]',
    overlay: 'left-[8%] right-[8%] top-[55%] bottom-[25%]',
    isIced: true,
  },
  herbal_tea: {
    variants: [herbalTea1, herbalTea2, herbalTea3, herbalTea4, herbalTea5, herbalTea6],
    aspect: 'aspect-[0.878]',
    shadow: 'left-[11%] right-[29%]',
    overlay: 'left-[10%] right-[29%] top-[66%] bottom-[8%]',
    isIced: false,
  },
};

const DRINK_CYCLE = ['hot_chocolate', 'hot_matcha', 'iced_matcha', 'iced_coffee', 'herbal_tea'];

const CATEGORY_TO_DRINK = {
  CAREER: 'hot_chocolate',
  ENTREPRENEURSHIP: 'hot_matcha',
  EXPLORATION: 'iced_matcha',
  RESEARCH: 'iced_coffee',
  POSTGRADUATE: 'herbal_tea',
};

function pickDrinkForPathway(pathway, drinkIndex = 0) {
  const familyKey =
    (pathway?.category && CATEGORY_TO_DRINK[pathway.category]) ||
    DRINK_CYCLE[Math.abs(drinkIndex) % DRINK_CYCLE.length];
  const family = DRINK_FAMILIES[familyKey] ?? DRINK_FAMILIES.hot_chocolate;
  const variantSrc = family.variants[Math.abs(drinkIndex) % family.variants.length];
  return {
    src: variantSrc,
    aspect: family.aspect,
    shadow: family.shadow,
    overlay: family.overlay,
    isIced: family.isIced,
  };
}

export function FutureRecipeCard({
  pathway,
  drinkIndex = 0,
  saved,
  saving,
  isAdvising,
  shared,
  onSave,
  onShare,
  onOpen,
  large = false,
}) {
  const drink = pickDrinkForPathway(pathway, drinkIndex);

  return (
    <article
      className={`relative mx-auto flex items-end justify-center ${
        large ? 'h-[285px] sm:h-[330px] lg:h-[365px] xl:h-[395px]' : 'h-[250px]'
      } max-w-full transition duration-200 ${onOpen ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
    >
      <div className={`relative h-full max-w-full ${drink.aspect}`}>
        {/* Grounded contact shadow where the drink base meets the linen tray */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-[-2.5%] h-5 bg-[#3b2010]/35 blur-[5px] ${drink.shadow}`}
          style={{ borderRadius: '9999px' }}
        />

        <img
          aria-hidden="true"
          src={drink.src}
          alt=""
          className="pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_6px_8px_rgba(44,24,14,0.22)]"
        />

        {onOpen && (
          <button
            type="button"
            onClick={onOpen}
            className="absolute inset-0 z-10 focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500"
            style={{ borderRadius: '40%' }}
            aria-label={`Open details for ${pathway.title}`}
          />
        )}

        {/* Title & Save/Share controls seated cleanly on the lower mug belly with a soft cream label plate so scarves never hide text */}
        <div
          className={`pointer-events-none absolute z-20 flex min-h-0 flex-col items-center justify-center gap-1.5 text-center ${drink.overlay}`}
        >
          <h3
            className={`max-w-[98%] font-bold leading-tight text-[#322118] ${
              drink.isIced
                ? 'text-sm sm:text-base xl:text-lg'
                : 'border border-[#8b5e43]/45 bg-[#fffaf0]/95 px-2.5 py-0.5 text-[15px] shadow-[0_2px_6px_rgba(44,24,14,0.18)] sm:text-base xl:text-[1.08rem]'
            }`}
          >
            {pathway.title}
          </h3>

          <div className="pointer-events-auto flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className={`inline-flex h-6 w-[74px] items-center justify-center gap-1 border-[1.5px] px-1.5 text-[11px] font-bold uppercase leading-none tracking-wider transition disabled:opacity-60 ${
                saved
                  ? 'border-[#3f523a] bg-[#e2eedf] text-[#283f23] shadow-[1.5px_1.5px_0_#5d7357]'
                  : 'border-[#5b3d2e] bg-[#fffaf0] text-[#322118] shadow-[1.5px_1.5px_0_#8b5e43] hover:translate-y-0.5 hover:shadow-none'
              }`}
            >
              <Bookmark size={11} fill={saved ? 'currentColor' : 'none'} className="shrink-0" />
              <span>{saved ? 'Saved' : 'Save'}</span>
            </button>

            {saved && isAdvising && (
              <button
                type="button"
                onClick={onShare}
                className="inline-flex h-6 w-[74px] items-center justify-center gap-1 border-[1.5px] border-[#8b5e43] bg-[#fffaf0]/95 px-1.5 text-[11px] font-bold uppercase leading-none tracking-wider text-[#5b3d2e] shadow-[1.5px_1.5px_0_#8b5e43] transition hover:translate-y-0.5 hover:bg-[#f4e6cf] hover:shadow-none"
              >
                {shared ? (
                  <>
                    <LockKeyhole size={11} className="shrink-0" />
                    <span>Private</span>
                  </>
                ) : (
                  <>
                    <Share2 size={11} className="shrink-0" />
                    <span>Share</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
