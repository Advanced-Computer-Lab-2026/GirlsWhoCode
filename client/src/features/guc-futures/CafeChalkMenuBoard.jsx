import cafeMenuInterior from '../../assets/guc-futures/cafe-menu-interior.png';

function ChalkFlourish() {
  return (
    <svg viewBox="0 0 72 34" aria-hidden="true" className="h-5 w-11 shrink-0 text-[#f2efe4] opacity-90 sm:h-7 sm:w-14">
      <path
        d="M4 22 C16 6, 30 6, 34 14 C36 18, 28 22, 26 16 C25 12, 34 8, 46 10 C56 12, 65 20, 62 28 C58 32, 46 28, 38 22 C46 22, 54 24, 58 26 M20 26 C30 22, 42 22, 52 30"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="11" r="1.4" fill="currentColor" />
      <circle cx="52" cy="7" r="1.3" fill="currentColor" />
    </svg>
  );
}

function ChalkWavyLine() {
  return (
    <svg viewBox="0 0 180 10" preserveAspectRatio="none" aria-hidden="true" className="mt-0.5 h-2 w-full text-[#f2efe4] opacity-80">
      <path
        d="M2 5 Q10 1 18 5 T34 5 T50 5 T66 5 T82 5 T98 5 T114 5 T130 5 T146 5 T162 5 T178 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChalkSprig({ flip = false }) {
  return (
    <svg
      viewBox="0 0 16 26"
      aria-hidden="true"
      className={`h-4 w-2.5 shrink-0 text-[#f2efe4] opacity-80 sm:h-5 sm:w-3 ${flip ? '-scale-x-100' : ''}`}
    >
      <path
        d="M8 24 C8 16, 8 10, 9 2 M8 18 C4 16, 3 13, 3 11 M8 13 C12 11, 13 8, 13 6 M8 8 C5 6, 4 4, 4 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function shortPathwayTitle(title) {
  const map = {
    'GUC Career Launch': 'Career Launch',
    'Germany Exchange & International Exposure': 'Germany Exchange',
    'Research & Bachelor Thesis in Germany': 'Research & Thesis',
    'Postgraduate Studies & Scholarships': 'Postgrad Studies',
    'Startup & Entrepreneurship Exploration': 'Startup Explore',
  };
  return map[title] ?? (title.length > 18 ? `${title.slice(0, 17)}…` : title);
}

export function CafeChalkMenuBoard({
  opportunities = [],
  pathways = [],
  savedPathwayIds = new Set(),
  academicEvidence = [],
  evidence = [],
  classifyCategory,
  onNavigate,
}) {
  const eligibleOpps = opportunities.filter((item) => item.eligibility?.state !== 'NOT_ELIGIBLE');
  const counts = {
    INTERNSHIPS: 0,
    WORKSHOPS: 0,
    EXCHANGE: 0,
    RESEARCH: 0,
    POSTGRAD: 0,
    PORTALS: 0,
  };
  for (const item of eligibleOpps) {
    const key = classifyCategory(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }

  const opportunityRows = [
    ['Internships & Jobs', counts.INTERNSHIPS, '/student/guc-futures/opportunities?cat=INTERNSHIPS'],
    ['Germany Workshops', counts.WORKSHOPS, '/student/guc-futures/opportunities?cat=WORKSHOPS'],
    ['Exchange & Abroad', counts.EXCHANGE, '/student/guc-futures/opportunities?cat=EXCHANGE'],
    ['Research & Thesis', counts.RESEARCH, '/student/guc-futures/opportunities?cat=RESEARCH'],
    ['Postgrad & Grants', counts.POSTGRAD, '/student/guc-futures/opportunities?cat=POSTGRAD'],
    ['Portals & Contests', counts.PORTALS, '/student/guc-futures/opportunities?cat=PORTALS'],
  ];

  const scadBoxRows = [
    ['SCAD Rules & FAQ', 'guide', '/student/guc-futures/scad'],
    ['Credit Checker', 'test', '/student/guc-futures/scad'],
    ['PDF Checklist', '5 steps', '/student/guc-futures/scad'],
  ];

  const studioRows = [
    ['Pathways & Sim', pathways.length, '/student/guc-futures/pathways'],
    ['Skills & Map', academicEvidence.length, '/student/guc-futures/counter'],
    ['Evidence Shelf', evidence.length, '/student/guc-futures/shelf'],
    ['Postgrad Routes', 'view', '/student/guc-futures/postgrad'],
  ];

  const pathwayRows = pathways.slice(0, 5).map((item) => [
    shortPathwayTitle(item.title),
    savedPathwayIds.has(item.id) ? 'saved' : 'go',
    '/student/guc-futures/pathways',
  ]);

  const seasonalExtras = [
    ['Usual Order', '/student/guc-futures/order'],
    ['Saved Tracker', '/student/guc-futures/opportunities?view=SAVED'],
    ['SCAD Guide', '/student/guc-futures/scad'],
    ['Prep Counter', '/student/guc-futures/counter'],
    ['Postgrad Compare', '/student/guc-futures/postgrad'],
    ['← Back to Street', '/student/guc-futures'],
  ];

  return (
    <section
      data-guc-futures-pixel
      className="flex min-h-[calc(100vh-5rem)] w-full items-center justify-center bg-[#231914] px-0 py-0"
    >
      <div className="relative aspect-[16/9] w-full max-w-[1440px] max-h-[calc(100vh-5rem)] overflow-hidden border-y-[3px] border-[#2c201b] shadow-[0_7px_0_#6d4432]">
        <img
          src={cafeMenuInterior}
          alt="Inside GUC Futures Café"
          className="gf-pixel-art absolute inset-0 h-full w-full object-fill"
        />

        {/* Chalkboard Inner Canvas — mathematically aligned to the wooden frame of cafe-menu-interior.png */}
        <div className="absolute left-[20.5%] right-[20.5%] top-[17.5%] bottom-[33%] flex items-stretch overflow-hidden px-2 py-1 sm:px-4 sm:py-2">
          <div className="grid h-full w-full grid-cols-12 gap-2.5 sm:gap-4">
            {/* COLUMN 1: OPPORTUNITIES (mirrors COFFEE + flourish + dotted underline + ruled prices) */}
            <div className="col-span-4 flex flex-col justify-between pr-1">
              <div>
                <div className="flex items-end justify-between gap-1">
                  <h1 className="gf-chalk-heading text-2xl leading-none sm:text-4xl lg:text-[2.65rem]">
                    OPPORTUNITIES
                  </h1>
                  <ChalkFlourish />
                </div>
                <p aria-hidden="true" className="mt-0.5 overflow-hidden whitespace-nowrap font-mono text-[8px] tracking-[0.35em] text-[#f2efe4]/80 sm:text-[10px]">
                  •••••••••••••••
                </p>
              </div>

              <ul className="mt-1 flex flex-1 flex-col justify-evenly">
                {opportunityRows.map(([label, value, to]) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => onNavigate(to)}
                      className="gf-chalk-text gf-chalk-row flex w-full items-baseline justify-between gap-2 pb-0.5 text-left text-xs transition hover:translate-x-0.5 sm:text-base lg:text-lg"
                    >
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 tabular-nums opacity-95">{value}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* COLUMN 2: 16oz-style Circle + Framed SCAD GUIDE box (ADD ONS) + MY FUTURES (NON-COFFEE) */}
            <div className="col-span-3 flex flex-col justify-between gap-1.5">
              {/* Top: Circle Stamp + Framed Chalk Box */}
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/student/guc-futures/opportunities')}
                  title="Open all eligible opportunities"
                  className="gf-chalk-text gf-slide-dot hidden h-10 w-10 shrink-0 flex-col items-center justify-center border-[1.5px] border-[#f2efe4]/85 text-center leading-none transition hover:border-[#ffe39c] hover:text-[#ffe39c] lg:flex"
                >
                  <span className="text-sm font-bold">{eligibleOpps.length}</span>
                  <span className="text-[9px] opacity-85">live</span>
                </button>

                <div className="relative flex-1 border-[1.5px] border-[#f2efe4]/85 px-2 py-1">
                  {/* Hand-drawn corner notches like the ADD ONS box */}
                  <span aria-hidden="true" className="absolute -left-1 -top-1 h-2 w-2 border-l-2 border-t-2 border-[#f2efe4]" />
                  <span aria-hidden="true" className="absolute -right-1 -top-1 h-2 w-2 border-r-2 border-t-2 border-[#f2efe4]" />
                  <span aria-hidden="true" className="absolute -bottom-1 -left-1 h-2 w-2 border-b-2 border-l-2 border-[#f2efe4]" />
                  <span aria-hidden="true" className="absolute -bottom-1 -right-1 h-2 w-2 border-b-2 border-r-2 border-[#f2efe4]" />

                  <p className="gf-chalk-heading border-b border-[#f2efe4]/60 pb-0.5 text-center text-base leading-none sm:text-xl">
                    SCAD GUIDE
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {scadBoxRows.map(([label, tag, to]) => (
                      <li key={label}>
                        <button
                          type="button"
                          onClick={() => onNavigate(to)}
                          className="gf-chalk-text flex w-full items-baseline justify-between gap-1 text-left text-[10px] leading-tight transition hover:text-[#ffe39c] sm:text-xs"
                        >
                          <span className="truncate">{label}</span>
                          <span className="shrink-0 opacity-85">{tag}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Bottom: MY FUTURES (mirrors NON-COFFEE with vertical left chalk line) */}
              <div className="flex flex-1 flex-col justify-end border-l-[1.5px] border-[#f2efe4]/55 pl-2">
                <h2 className="gf-chalk-heading text-xl leading-none sm:text-3xl">MY FUTURES</h2>
                <ul className="mt-1 flex flex-col justify-between gap-0.5">
                  {studioRows.map(([label, value, to]) => (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => onNavigate(to)}
                        className="gf-chalk-text gf-chalk-row flex w-full items-baseline justify-between gap-1 pb-0.5 text-left text-[11px] transition hover:translate-x-0.5 sm:text-sm lg:text-[15px]"
                      >
                        <span className="truncate">{label}</span>
                        <span className="shrink-0 opacity-90">{value}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* COLUMN 3: PATHWAYS (mirrors COLD-DRINKS with sprigs + wavy underline + ruled rows) */}
            <div className="col-span-3 flex flex-col justify-between border-l-[1.5px] border-[#f2efe4]/45 pl-2">
              <div>
                <div className="flex items-center justify-center gap-1">
                  <ChalkSprig />
                  <h2 className="gf-chalk-heading text-xl leading-none sm:text-3xl lg:text-[2.15rem]">PATHWAYS</h2>
                  <ChalkSprig flip />
                </div>
                <ChalkWavyLine />
              </div>

              <ul className="mt-1 flex flex-1 flex-col justify-evenly">
                {(pathwayRows.length > 0 ? pathwayRows : [['Explore Pathways', 'go', '/student/guc-futures/pathways']]).map(([label, status, to]) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => onNavigate(to)}
                      className="gf-chalk-text gf-chalk-row flex w-full items-baseline justify-between gap-1 pb-0.5 text-left text-[11px] transition hover:translate-x-0.5 sm:text-sm lg:text-base"
                    >
                      <span className="truncate">{label}</span>
                      <span className={`shrink-0 text-[10px] sm:text-xs ${status === 'saved' ? 'text-[#ffe39c]' : 'opacity-80'}`}>{status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* COLUMN 4: EXTRAS (mirrors SEASONAL with hand-drawn square chalk bullets □) */}
            <div className="col-span-2 flex flex-col justify-between pl-1">
              <div className="border-b border-dashed border-[#f2efe4]/55 pb-0.5">
                <h2 className="gf-chalk-heading text-lg leading-none sm:text-2xl lg:text-[1.85rem]">EXTRAS</h2>
              </div>
              <ul className="mt-1 flex flex-1 flex-col justify-evenly">
                {seasonalExtras.map(([label, to]) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => onNavigate(to)}
                      className="gf-chalk-text flex w-full items-center gap-1 text-left text-[10px] leading-tight transition hover:translate-x-0.5 hover:text-[#ffe39c] sm:text-xs lg:text-sm"
                    >
                      <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 border border-[#f2efe4]/90" />
                      <span className="truncate">{label}</span>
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
