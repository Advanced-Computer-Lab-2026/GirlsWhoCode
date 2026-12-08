import { Bookmark, LockKeyhole, Share2 } from 'lucide-react';
import hotChocolateMug from '../../assets/guc-futures/pathway-mug-card.png';
import hotMatchaMug from '../../assets/guc-futures/pathway-drink-matcha.png';
import icedCoffeeCup from '../../assets/guc-futures/pathway-drink-iced-coffee.png';
import icedMatchaCup from '../../assets/guc-futures/pathway-drink-iced-matcha.png';
import herbalTeaMug from '../../assets/guc-futures/pathway-drink-tea.png';

const DRINK_PRESETS = {
  hot_chocolate: {
    src: hotChocolateMug,
    aspect: 'aspect-[0.924]',
    shadow: 'left-[12%] right-[26%]',
    overlay: 'left-[11%] right-[26%] top-[50%] bottom-[21%]',
  },
  iced_coffee: {
    src: icedCoffeeCup,
    aspect: 'aspect-[0.752]',
    shadow: 'left-[16%] right-[16%]',
    overlay: 'left-[9%] right-[9%] top-[53%] bottom-[24%]',
  },
  hot_matcha: {
    src: hotMatchaMug,
    aspect: 'aspect-[0.923]',
    shadow: 'left-[12%] right-[26%]',
    overlay: 'left-[11%] right-[26%] top-[51%] bottom-[21%]',
  },
  iced_matcha: {
    src: icedMatchaCup,
    aspect: 'aspect-[0.718]',
    shadow: 'left-[16%] right-[16%]',
    overlay: 'left-[9%] right-[9%] top-[52%] bottom-[24%]',
  },
  herbal_tea: {
    src: herbalTeaMug,
    aspect: 'aspect-[0.942]',
    shadow: 'left-[14%] right-[26%]',
    overlay: 'left-[14%] right-[26%] top-[51%] bottom-[21%]',
  },
};

const DRINK_CYCLE = ['hot_chocolate', 'iced_coffee', 'hot_matcha', 'iced_matcha', 'herbal_tea'];

function pickDrinkForPathway(pathway, drinkIndex = 0) {
  const title = (pathway?.title ?? '').toLowerCase();
  if (title.includes('ai') || title.includes('data')) return DRINK_PRESETS.hot_chocolate;
  if (title.includes('career launch')) return DRINK_PRESETS.iced_coffee;
  if (title.includes('startup') || title.includes('entrepreneur')) return DRINK_PRESETS.hot_matcha;
  if (title.includes('exchange') || title.includes('germany exchange') || title.includes('abroad')) return DRINK_PRESETS.iced_matcha;
  if (title.includes('postgrad') || title.includes('scholarship')) return DRINK_PRESETS.herbal_tea;
  if (title.includes('research') || title.includes('thesis')) return DRINK_PRESETS.iced_coffee;
  const fallbackKey = DRINK_CYCLE[Math.abs(drinkIndex) % DRINK_CYCLE.length];
  return DRINK_PRESETS[fallbackKey];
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
        large ? 'h-[305px] sm:h-[355px] lg:h-[405px] xl:h-[430px]' : 'h-[255px]'
      } max-w-full transition duration-200 ${onOpen ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
    >
      <div className={`relative h-full max-w-full ${drink.aspect}`}>
        {/* Grounded contact shadow where the drink base meets the linen tray */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-[-3%] h-5 bg-[#3b2010]/35 blur-[5px] ${drink.shadow}`}
          style={{ borderRadius: '9999px' }}
        />

        <img
          aria-hidden="true"
          src={drink.src}
          alt=""
          className="gf-pixel-art pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_6px_8px_rgba(44,24,14,0.22)]"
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

        {/* Title & Save/Share controls centered cleanly on the smooth cream belly/sleeve */}
        <div
          className={`pointer-events-none absolute z-20 flex min-h-0 flex-col items-center justify-between text-center ${drink.overlay}`}
        >
          <h3 className="max-w-[96%] text-lg font-bold leading-snug text-[#322118] sm:text-xl xl:text-2xl">
            {pathway.title}
          </h3>

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className={`inline-flex items-center justify-center gap-1.5 border-2 px-3 py-1 text-xs font-bold uppercase tracking-wider transition disabled:opacity-60 sm:text-sm ${
                saved
                  ? 'border-[#3f523a] bg-[#e2eedf] text-[#283f23] shadow-[2px_2px_0_#5d7357]'
                  : 'border-[#5b3d2e] bg-[#fffaf0] text-[#322118] shadow-[2px_2px_0_#8b5e43] hover:translate-y-0.5 hover:shadow-none'
              }`}
            >
              <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
              {saved ? 'Saved' : 'Save'}
            </button>

            {saved && isAdvising && (
              <button
                type="button"
                onClick={onShare}
                className="inline-flex items-center gap-1 border border-[#8b5e43] bg-[#fffaf0]/95 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#5b3d2e] shadow-[1px_1px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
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
      </div>
    </article>
  );
}
