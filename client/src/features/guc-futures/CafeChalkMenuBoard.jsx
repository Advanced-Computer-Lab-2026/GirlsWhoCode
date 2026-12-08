import cafeMenuInterior from '../../assets/guc-futures/cafe-menu-interior.png';

function ChalkFlourish() {
  return (
    <svg viewBox="0 0 64 26" aria-hidden="true" className="h-5 w-10 shrink-0 text-[#f4f1e6] opacity-85 sm:h-6 sm:w-12">
      <path
        d="M4 18 C14 5, 26 5, 30 12 C32 15, 25 18, 24 13 C23 9, 32 6, 42 8 C50 10, 58 16, 55 22 C51 25, 41 22, 34 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="13" cy="9" r="1.3" fill="currentColor" />
      <circle cx="46" cy="5" r="1.2" fill="currentColor" />
    </svg>
  );
}

function ChalkWavyLine() {
  return (
    <svg viewBox="0 0 160 10" preserveAspectRatio="none" aria-hidden="true" className="mt-1 h-2 w-full text-[#f4f1e6] opacity-75">
      <path
        d="M2 5 Q10 1 18 5 T34 5 T50 5 T66 5 T82 5 T98 5 T114 5 T130 5 T146 5 T158 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CafeChalkMenuBoard({
  opportunities = [],
  pathways = [],
  academicEvidence = [],
  evidence = [],
  onNavigate,
}) {
  const eligibleCount = opportunities.filter((item) => item.eligibility?.state !== 'NOT_ELIGIBLE').length;

  const exploreItems = [
    ['Pathways & Simulator', pathways.length, '/student/guc-futures/pathways'],
    ['Opportunities for You', eligibleCount, '/student/guc-futures/opportunities'],
    ['SCAD Internship Guide', 'guide', '/student/guc-futures/scad'],
    ['Postgraduate Routes', 'compare', '/student/guc-futures/postgrad'],
  ];

  const studioItems = [
    ['Skills & Milestones', academicEvidence.length, '/student/guc-futures/counter'],
    ['Evidence Shelf', evidence.length, '/student/guc-futures/shelf'],
    ['Your Usual Order', 'prefs', '/student/guc-futures/order'],
    ['← Back to Street', '', '/student/guc-futures'],
  ];

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] w-full">
      <div className="relative isolate min-h-[560px] w-full overflow-hidden border-y-[3px] border-[#2c201b] shadow-[0_7px_0_#6d4432]">
        <img
          src={cafeMenuInterior}
          alt="Inside GUC Futures Café"
          className="gf-pixel-art absolute inset-0 h-full w-full object-cover"
        />

        {/* Safe inner chalkboard canvas — clear of wooden frame and all 4 corner leaves */}
        <div className="absolute inset-x-[25%] top-[18%] bottom-[35%] flex flex-col justify-between px-3 py-1 sm:px-6 sm:py-2">
          {/* Header */}
          <div className="text-center">
            <p className="gf-chalk-text text-xs tracking-[0.22em] text-[#e7bc6b] uppercase sm:text-sm">
              GUC Futures Café
            </p>
            <div className="mt-0.5 flex items-center justify-center gap-2">
              <h1 className="gf-chalk-heading text-3xl leading-none sm:text-5xl">TODAY’S MENU</h1>
              <ChalkFlourish />
            </div>
          </div>

          {/* Spacious 2-Column Chalk Menu */}
          <div className="mt-2 grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-2 sm:gap-10">
            {/* Left Column: EXPLORE */}
            <div>
              <div className="flex items-end justify-between">
                <h2 className="gf-chalk-heading text-2xl leading-none sm:text-3xl">EXPLORE</h2>
                <span aria-hidden="true" className="gf-chalk-text text-xs tracking-[0.3em] opacity-75">•••••••</span>
              </div>
              <ul className="mt-2 space-y-2 sm:space-y-2.5">
                {exploreItems.map(([label, tag, to]) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => onNavigate(to)}
                      className="gf-chalk-text gf-chalk-row flex w-full items-baseline justify-between gap-3 pb-1 text-left text-base transition hover:translate-x-1 sm:text-xl lg:text-2xl"
                    >
                      <span>{label}</span>
                      {tag !== '' && <span className="shrink-0 text-sm opacity-80 sm:text-base">{tag}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Column: MY STUDIO */}
            <div className="sm:border-l-[1.5px] sm:border-[#f4f1e6]/40 sm:pl-8">
              <div>
                <h2 className="gf-chalk-heading text-2xl leading-none sm:text-3xl">MY STUDIO</h2>
                <ChalkWavyLine />
              </div>
              <ul className="mt-2 space-y-2 sm:space-y-2.5">
                {studioItems.map(([label, tag, to]) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => onNavigate(to)}
                      className="gf-chalk-text gf-chalk-row flex w-full items-baseline justify-between gap-3 pb-1 text-left text-base transition hover:translate-x-1 sm:text-xl lg:text-2xl"
                    >
                      <span>{label}</span>
                      {tag !== '' && <span className="shrink-0 text-sm opacity-80 sm:text-base">{tag}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
