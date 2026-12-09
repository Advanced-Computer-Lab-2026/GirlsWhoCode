import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bookmark, Briefcase, ChevronLeft, ChevronRight, Coffee, ExternalLink, FlaskConical, Globe2, GraduationCap, Landmark, Pencil, Scale, Search, ShieldCheck, Wrench } from 'lucide-react';
import api from '../lib/api.js';
import { useAuth } from '../context/useAuth.js';
import { useLocation, useNavigate } from 'react-router-dom';
import FutureHotChocolateOnboarding from '../features/guc-futures/FutureHotChocolateOnboarding.jsx';
import { FutureRecipeCard } from '../features/guc-futures/FutureRecipeCard.jsx';
import { FutureSimulatorModal, PostgraduateRoutesView } from '../features/guc-futures/FutureStudentModals.jsx';
import { ScadGuideView } from '../features/guc-futures/ScadGuideView.jsx';
import { CafeChalkMenuBoard } from '../features/guc-futures/CafeChalkMenuBoard.jsx';
import { PathwayCafeTable } from '../features/guc-futures/PathwayCafeTable.jsx';
import { PATHWAY_TABLE_CATEGORIES } from '../features/guc-futures/pathwayCategories.js';
import { evidenceSourceBadge } from '../features/guc-futures/evidenceBadges.js';
import opportunityChalkboard from '../assets/guc-futures/opportunity-chalkboard.png';
import baristaPrepCounter from '../assets/guc-futures/barista-prep-counter.png';
import serviceTicket from '../assets/guc-futures/service-ticket.png';
import pathwayCounter from '../assets/guc-futures/pathway-counter.png';
import pantryShelfPixel from '../assets/guc-futures/pantry-shelf-pixel.png';
import cafeStorefront from '../assets/guc-futures/cafe-storefront.jpg';

const pathwayGuides = {
  'AI & Data Career': {
    focus: 'This direction is for students who enjoy using data, code, and analytical thinking to answer real questions and build intelligent systems. It is broader than one job title: it can lead toward analytics, data engineering, machine learning, business intelligence, and AI-focused postgraduate study.',
    possibilities: ['Data analyst or business-intelligence analyst', 'Data engineer or analytics engineer', 'Machine-learning or AI engineer', 'Research assistant or postgraduate AI/data route'],
    build: ['Strengthen programming, mathematics, statistics, and data-analysis foundations.', 'Create a small portfolio: dashboards, data stories, prediction models, or data-cleaning projects.', 'Look for GUC-approved internships, research exposure, competitions, and relevant electives.'],
  },
};

const readableKey = (key) => key.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

function PreparationTicket({ pathways, savedPathwayIds, academicEvidence, pathwayGuidance, onClose }) {
  const saved = useMemo(
    () => pathways.filter((pathway) => savedPathwayIds.has(pathway.id)),
    [pathways, savedPathwayIds],
  );
  const [selectedId, setSelectedId] = useState(() => saved[0]?.id ?? null);
  const guidanceById = useMemo(
    () => new Map((pathwayGuidance ?? []).map((item) => [item.pathwayId, item])),
    [pathwayGuidance],
  );

  const activePathway = saved.find((p) => p.id === selectedId) ?? saved[0] ?? null;
  const activeGuide = activePathway ? guidanceById.get(activePathway.id) : null;
  const activeCovered = activePathway
    ? (activeGuide?.coveredKeys ?? activePathway.competencyKeys.filter((key) => academicEvidence.some((item) => item.competencyKey === key)))
    : [];
  const activeTotal = activePathway?.competencyKeys.length ?? 0;
  const activePct = activeTotal > 0 ? Math.round((activeCovered.length / activeTotal) * 100) : 0;
  const milestones = activeGuide?.milestones ?? [];
  const actions = activeGuide?.recommendedActions ?? [];

  return (
    <div
      data-guc-futures-pixel
      role="dialog"
      aria-modal="true"
      aria-label="Preparation ticket"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4 sm:p-6"
      onClick={onClose}
    >
      <section
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[7px_7px_0_#7c513b]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Warm Sage Header */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f6deb0]">
              Private Preparation Guide
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 text-[#fffaf0]">
              <Coffee size={22} className="text-[#f2ca7e]" /> Your preparation ticket
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1.5 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
          >
            Close ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-5 sm:p-7">
          {saved.length === 0 ? (
            <div className="border-2 border-dashed border-[#c9b496] bg-[#f8efe0] p-8 text-center">
              <p className="text-lg font-bold text-[#322118]">No saved pathways yet</p>
              <p className="mt-1 text-base text-[#5a4336]">
                Save one or more pathways first to see your step-by-step milestones and what to work on next.
              </p>
            </div>
          ) : (
            <>
              {/* Pathway Selector Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e5d5bc] pb-4" role="tablist" aria-label="Saved pathways">
                {saved.map((pathway) => {
                  const g = guidanceById.get(pathway.id);
                  const cov = g?.coveredKeys ?? pathway.competencyKeys.filter((key) => academicEvidence.some((item) => item.competencyKey === key));
                  const tot = pathway.competencyKeys.length;
                  const isActive = pathway.id === activePathway?.id;
                  const allDone = tot > 0 && cov.length >= tot;
                  return (
                    <button
                      key={pathway.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedId(pathway.id)}
                      className={`inline-flex items-center gap-2 border-2 px-4 py-2 text-base font-bold transition ${
                        isActive
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[3px_3px_0_#7c513b]'
                          : 'border-[#d6c2a5] bg-[#f6ecdc] text-[#543b2e] hover:border-[#8b5e43] hover:bg-[#efe1ca]'
                      }`}
                    >
                      <span>{pathway.title}</span>
                      <span
                        className={`px-2 py-0.5 text-xs font-bold ${
                          allDone
                            ? 'bg-[#5d7357] text-[#fffaf0]'
                            : 'bg-[#7c513b] text-[#fffaf0]'
                        }`}
                      >
                        {cov.length}/{tot}{allDone ? ' ✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activePathway && (
                <div className="mt-5 space-y-6">
                  {/* Overall Progress Bar */}
                  <div className="border-2 border-[#d6c2a5] bg-[#f8efe0] p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-xl font-bold text-[#322118]">{activePathway.title}</h3>
                      <span className="text-base font-bold text-[#466141]">
                        {activeCovered.length} of {activeTotal} skills backed by your record ({activePct}%)
                      </span>
                    </div>
                    <div className="mt-2.5 h-3 w-full overflow-hidden border border-[#8b5e43]/40 bg-[#efe2cc]">
                      <div
                        className="h-full bg-[#5d7357] transition-all duration-300"
                        style={{ width: `${activePct}%` }}
                      />
                    </div>
                  </div>

                  {/* Step 1: 3-Step Future-Term Milestones */}
                  {milestones.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7c513b]">
                        1. Your milestone roadmap
                      </p>
                      <div className="mt-2.5 grid gap-3.5 md:grid-cols-3">
                        {milestones.map((m, idx) => {
                          const reached = m.status === 'REACHED';
                          return (
                            <div
                              key={m.stage}
                              className={`flex flex-col justify-between border-2 border-t-[5px] p-4 ${
                                reached
                                  ? 'border-[#5d7357]/70 border-t-[#5d7357] bg-[#ebf3e8]'
                                  : 'border-[#d6c2a5] border-t-[#dfa644] bg-[#fffdf7]'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`px-2 py-0.5 text-xs font-bold ${
                                      reached
                                        ? 'bg-[#5d7357] text-[#fffaf0]'
                                        : 'bg-[#f4cd7c] text-[#3a250a]'
                                    }`}
                                  >
                                    {reached ? '✓ Reached' : `Step ${idx + 1} · Next`}
                                  </span>
                                  <span className="text-xs font-bold text-[#6d5446]">{m.termHorizon}</span>
                                </div>
                                <p className="mt-2.5 text-lg font-bold leading-snug text-[#322118]">
                                  {m.stage}
                                </p>
                                <p className="mt-1.5 text-sm leading-6 text-[#4a3226]">
                                  {m.focus}
                                </p>
                              </div>
                              <p className="mt-3 border-t border-dashed border-[#c9b496] pt-2 text-xs font-bold text-[#5d7357]">
                                {m.progressText}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Step 2: What To Work On Next */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#b5552b]">
                      2. What to work on next
                    </p>
                    {actions.length > 0 ? (
                      <ul className="mt-2.5 space-y-3">
                        {actions.slice(0, 3).map((action, index) => (
                          <li
                            key={`${action.title}-${index}`}
                            className="flex items-start gap-3 border-2 border-[#e3c8a4] border-l-[5px] border-l-[#c96436] bg-[#fdf6ea] p-4"
                          >
                            <span
                              className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center bg-[#c96436] text-sm font-bold text-[#fffaf0]"
                              style={{ borderRadius: '9999px' }}
                            >
                              {index + 1}
                            </span>
                            <div>
                              <p className="text-base font-bold text-[#322118]">{action.title}</p>
                              <p className="mt-0.5 text-sm leading-6 text-[#543b2e]">{action.reason}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="mt-2.5 border-2 border-[#5d7357]/60 bg-[#ebf3e8] p-4 text-base font-semibold text-[#2f452b]">
                        ✓ All mapped competencies for this pathway are already documented in your record!
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Single clean non-repetitive disclaimer */}
          <p className="mt-6 border-t border-dashed border-[#d6c2a5] pt-3 text-xs text-[#6d5446]">
            Private preparation guide only — never assigns courses to terms, determines eligibility, or replaces your official graduation plan.
          </p>
        </div>
      </section>
    </div>
  );
}

function PathwayDetail({ pathway, guidance, evidenceKeys, saved, saving, isAdvising, shared, preparationGoal, onSave, onShare, onClose }) {
  const [goalDraft, setGoalDraft] = useState(preparationGoal ?? '');
  const matched = pathway.competencyKeys.filter((key) => evidenceKeys.has(key));
  const total = pathway.competencyKeys.length;
  const matchPct = total > 0 ? Math.round((matched.length / total) * 100) : 0;
  const guide = pathwayGuides[pathway.title];
  const recommendedActions = guidance?.recommendedActions ?? [];
  const routesList = guide?.possibilities ?? pathway.futureRoutes ?? [];
  const prepList = guide?.build ?? pathway.suggestedExperiences ?? [];

  return (
    <div
      data-guc-futures-pixel
      role="dialog"
      aria-modal="true"
      aria-label={`${pathway.title} pathway details`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4 sm:p-6"
      onClick={onClose}
    >
      <article
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[7px_7px_0_#7c513b]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Warm Sage Header */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-4 sm:px-7">
          <div>
            <p className="gf-readable-font text-xs font-semibold uppercase tracking-[0.14em] text-[#f6deb0]">
              Future Direction
            </p>
            <h2 className="mt-0.5 text-[#fffaf0]">{pathway.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1.5 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
          >
            Close ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-5 overflow-y-auto p-5 sm:p-7">
          {/* Plain-English Summary */}
          <p className="gf-readable-font text-[15px] leading-relaxed text-[#3d281e]">
            {guide?.focus ?? pathway.summary}
          </p>

          {/* Skill Match Progress Card */}
          <section className="border-2 border-[#d6c2a5] bg-[#f8efe0] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-bold uppercase tracking-wider text-[#5b3d2e]">
                Your skill match
              </h3>
              <span className="text-base font-bold text-[#466141]">
                {matched.length} of {total} skills ready ({matchPct}%)
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden border border-[#8b5e43]/35 bg-[#efe2cc]">
              <div
                className="h-full bg-[#5d7357] transition-all duration-300"
                style={{ width: `${matchPct}%` }}
              />
            </div>
            <div className="gf-readable-font mt-3 flex flex-wrap gap-2">
              {pathway.competencyKeys.map((key) => {
                const hasIt = evidenceKeys.has(key);
                return (
                  <span
                    key={key}
                    className={`border px-3 py-1 text-xs font-semibold sm:text-[13px] ${
                      hasIt
                        ? 'border-[#5d7357] bg-[#e2eedf] text-[#283f23]'
                        : 'border-[#c48d32] bg-[#fdf4df] text-[#6b440d]'
                    }`}
                  >
                    {hasIt ? '✓ ' : '○ '}{readableKey(key)}
                  </span>
                );
              })}
            </div>
          </section>

          {/* 2-Column Side-by-Side Overview: Roles + Preparation */}
          {(routesList.length > 0 || prepList.length > 0) && (
            <div className="grid gap-4 md:grid-cols-2">
              {routesList.length > 0 && (
                <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#4e7a74] bg-[#fffdf7] p-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#3b605b]">
                    Where this can lead
                  </h3>
                  <ul className="gf-readable-font mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-[#3d281e] marker:text-[#4e7a74]">
                    {routesList.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </section>
              )}

              {prepList.length > 0 && (
                <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#c96436] bg-[#fffdf7] p-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                    How to prepare
                  </h3>
                  <ul className="gf-readable-font mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-[#3d281e] marker:text-[#c96436]">
                    {prepList.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Personalized Next Steps (only when gaps exist) */}
          {recommendedActions.length > 0 && (
            <section className="border-2 border-[#e3c8a4] border-l-[5px] border-l-[#c96436] bg-[#fdf6ea] p-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                Your recommended next steps
              </h3>
              <ul className="gf-readable-font mt-2.5 space-y-2.5">
                {recommendedActions.map((action, index) => (
                  <li key={`${action.title}-${index}`} className="text-sm leading-6 text-[#3d281e]">
                    <p className="font-semibold text-[#322118]">{index + 1}. {action.title}</p>
                    <p className="text-[#5a4336]">{action.reason}</p>
                  </li>
                ))}
              </ul>
              <p className="gf-readable-font mt-2.5 text-xs text-[#6d5446]">
                Course relevance is guidance only and never determines official course eligibility.
              </p>
            </section>
          )}

          {/* Optional Advisor Sharing (when saved & advising student) */}
          {saved && isAdvising && (
            <section className="border-2 border-[#d6c2a5] bg-[#f5ebd9] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#466141]">
                Share with your advisor (optional · read-only · revocable anytime)
              </p>
              <label className="gf-readable-font mt-2 block text-sm font-medium text-[#3d281e]">
                Add a short preparation goal for your advisor
                <input
                  value={goalDraft}
                  onChange={(event) => setGoalDraft(event.target.value)}
                  maxLength={300}
                  placeholder="e.g. Build a data-analysis portfolio before Semester 7 internship"
                  className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onShare({ sharedWithAdvisor: true, preparationGoal: goalDraft })}
                  className="border-2 border-[#3f523a] bg-[#5d7357] px-3.5 py-1.5 text-sm font-bold text-[#fffaf0] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#4e6349]"
                >
                  {shared ? 'Update shared goal' : 'Share pathway & goal'}
                </button>
                {shared && (
                  <button
                    type="button"
                    onClick={() => onShare({ sharedWithAdvisor: false, preparationGoal: '' })}
                    className="border-2 border-[#b35450] bg-[#fffdf7] px-3.5 py-1.5 text-sm font-bold text-[#9c3e3a] transition hover:bg-[#b85c57] hover:text-[#fffaf0]"
                  >
                    Revoke access
                  </button>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Footer Bar so Save is always visible */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3.5 sm:px-7">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className={`inline-flex items-center gap-2 border-2 px-4 py-2 text-sm font-bold transition disabled:opacity-60 ${
              saved
                ? 'border-[#3f523a] bg-[#5d7357] text-[#fffaf0] shadow-[2px_2px_0_#3f523a]'
                : 'border-[#5b3d2e] bg-[#c96436] text-[#fffaf0] shadow-[3px_3px_0_#6d4432] hover:bg-[#b5552b]'
            }`}
          >
            <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
            {saved ? 'Saved to my futures' : 'Save this pathway'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="border-2 border-[#8b5e43] bg-[#fffdf7] px-4 py-2 text-sm font-bold text-[#4a3226] transition hover:bg-[#efe1ca]"
          >
            Done
          </button>
        </div>
      </article>
    </div>
  );
}

function PathwayCarousel({ pathways, pathwayGuidance, loading, evidenceKeys, savedPathwayIds, savingId, isAdvising, sharingByPathwayId, onSave, onShare, onOpenSimulator, onBack }) {
  const [activeCategory, setActiveCategory] = useState(null);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [slideDirection, setSlideDirection] = useState('next');

  const activeCategoryMeta = PATHWAY_TABLE_CATEGORIES.find((c) => c.key === activeCategory) ?? null;
  const filteredPathways = useMemo(
    () => (activeCategory ? pathways.filter((p) => p.category === activeCategory) : pathways),
    [pathways, activeCategory],
  );

  const perPage = 3;
  const pageCount = Math.max(1, Math.ceil(filteredPathways.length / perPage));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filteredPathways.slice(safePage * perPage, safePage * perPage + perPage);
  const selected = pathways.find((item) => item.id === selectedId) ?? null;
  const guidanceById = new Map((pathwayGuidance ?? []).map((item) => [item.pathwayId, item]));
  const changePage = (direction) => {
    setSlideDirection(direction > 0 ? 'next' : 'previous');
    setPage((current) => (current + direction + pageCount) % pageCount);
  };

  function handleSelectCategory(catKey) {
    setActiveCategory(catKey);
    setPage(0);
  }

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-4.5rem)] overflow-hidden bg-transparent px-4 py-2.5 sm:px-6 sm:py-3">
      <style>{`@keyframes gf-pathway-slide-next { from { opacity:0; transform:translateX(72px); } to { opacity:1; transform:translateX(0); } } @keyframes gf-pathway-slide-previous { from { opacity:0; transform:translateX(-72px); } to { opacity:1; transform:translateX(0); } } .gf-pathway-slide-next { animation:gf-pathway-slide-next .45s cubic-bezier(.22,1,.36,1) both; } .gf-pathway-slide-previous { animation:gf-pathway-slide-previous .45s cubic-bezier(.22,1,.36,1) both; } @media (prefers-reduced-motion: reduce) { .gf-pathway-slide-next,.gf-pathway-slide-previous { animation:none; } }`}</style>
      <div className="mx-auto flex min-h-[calc(100vh-6rem)] w-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {activeCategory ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectCategory(null)}
                  className="border-2 border-[#5b3d2e] bg-[#f2ca7e] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#322118] shadow-[2px_2px_0_#7c513b] transition hover:bg-[#e8bc68]"
                >
                  ← Back to Café Table
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
                >
                  Café menu
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onBack}
                className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
              >
                ← Café menu
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-2 border-2 border-[#3f523a] bg-[#5d7357] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#fffaf0] shadow-[3px_3px_0_#3f523a] transition hover:bg-[#4e6349]"
          >
            <Scale size={15} /> Compare / Future Simulator ({savedPathwayIds.size} saved)
          </button>
        </div>

        <header className="relative mt-2 w-full overflow-hidden rounded-[1.25rem] border-[3px] border-[#5b3829] bg-[#fff1cf] shadow-[0_5px_0_rgba(83,48,27,0.32)]">
          <div aria-hidden="true" className="absolute inset-x-6 top-1.5 border-t-2 border-dashed border-amber-800/45" />
          <div aria-hidden="true" className="absolute inset-x-6 bottom-1.5 border-t-2 border-dashed border-amber-800/45" />
          <div className="relative z-10 flex flex-col items-center justify-center px-6 py-2.5 text-center sm:px-10 sm:py-3">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#b5552b] sm:text-sm">
              {activeCategoryMeta
                ? `${activeCategoryMeta.drinkName} · ${filteredPathways.length} ${filteredPathways.length === 1 ? 'pathway' : 'pathways'}`
                : 'Choose a future direction · private exploration'}
            </p>
            <h1
              id="guc-futures-pathways"
              className="mt-0.5 font-bold leading-none text-[#322118]"
              style={{ fontSize: 'clamp(2.1rem, 3.2vw, 2.9rem)' }}
            >
              {activeCategoryMeta ? activeCategoryMeta.label : 'Pathways to explore'}
            </h1>
            <p className="mt-1 max-w-6xl text-base leading-snug text-[#4a3226] sm:text-lg">
              {activeCategoryMeta
                ? activeCategoryMeta.bannerSubtitle
                : 'Save multiple directions without committing to one, inspect transparent gaps and next actions, or compare up to 3 in the Future Simulator.'}
            </p>
          </div>
        </header>

        {loading ? (
          <div className="mx-auto mt-8 grid w-full max-w-6xl flex-1 grid-cols-1 gap-5 md:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="min-h-[440px] animate-pulse rounded-[3rem] bg-amber-100/75" />)}</div>
        ) : pathways.length === 0 ? (
          <div className="m-auto max-w-lg rounded-2xl border border-dashed border-stone-300 bg-white/80 p-8 text-center text-stone-600">GUC is preparing the pathway menu.</div>
        ) : !activeCategory ? (
          /* LEVEL 1: Interactive Top-Down Café Table with 5 Drink Categories */
          <PathwayCafeTable
            pathways={pathways}
            savedPathwayIds={savedPathwayIds}
            onSelectCategory={handleSelectCategory}
          />
        ) : (
          /* LEVEL 2: Zoomed-In Side-View Drinks on Wooden Tray for the Selected Category */
          <div key={activeCategory} className="gf-tray-zoom-in flex flex-1 flex-col">
            {/* Quick Category Switcher Strip */}
            <nav
              aria-label="Switch pathway drink category"
              className="mx-auto mt-3 flex flex-wrap items-center justify-center gap-2"
            >
              {PATHWAY_TABLE_CATEGORIES.map((cat) => {
                const count = pathways.filter((p) => p.category === cat.key).length;
                const isCurrent = cat.key === activeCategory;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => handleSelectCategory(cat.key)}
                    className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-sm font-bold transition ${
                      isCurrent
                        ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                        : 'border-[#c9b496] bg-[#fffdf7]/90 text-[#543b2e] hover:border-[#8b5e43] hover:bg-[#f6ecdc]'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className={`px-1.5 py-0.5 text-xs ${isCurrent ? 'bg-[#5d7357] text-[#fffaf0]' : 'bg-[#8b5e43]/15 text-[#4a3226]'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>

            {filteredPathways.length === 0 ? (
              <div className="m-auto max-w-lg border-2 border-dashed border-[#c9b496] bg-[#fffdf7]/95 p-8 text-center text-base text-[#543b2e]">
                No pathways published in {activeCategoryMeta?.label} yet.
              </div>
            ) : (
              <>
                <div className="relative mx-auto flex w-full max-w-[1600px] flex-1 items-center py-2">
                  <div className="grid w-full items-center gap-3 md:grid-cols-[auto_1fr_auto]">
                    <button
                      type="button"
                      aria-label="Previous pathways"
                      onClick={() => changePage(-1)}
                      disabled={pageCount === 1}
                      className="hidden justify-self-center border-2 border-[#5b3d2e] bg-[#fffaf0]/95 p-3.5 text-[#4a3226] shadow-[3px_3px_0_#8b5e43] transition hover:bg-[#f4e6cf] disabled:opacity-30 md:block"
                    >
                      <ChevronLeft size={22} />
                    </button>

                    {/* Larger café drinks physically seated on top of the wide wooden tray */}
                    <div className="relative mx-auto w-full max-w-[1400px]">
                      <div
                        key={`${safePage}-${slideDirection}`}
                        className={`relative z-20 mx-auto grid w-[90%] grid-cols-1 items-end justify-items-center gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8 ${slideDirection === 'next' ? 'gf-pathway-slide-next' : 'gf-pathway-slide-previous'}`}
                      >
                        {visible.map((pathway, idx) => {
                          const sharing = sharingByPathwayId.get(pathway.id);
                          return (
                            <FutureRecipeCard
                              key={pathway.id}
                              pathway={pathway}
                              drinkIndex={safePage * 3 + idx}
                              evidenceKeys={evidenceKeys}
                              saved={savedPathwayIds.has(pathway.id)}
                              saving={savingId === pathway.id}
                              isAdvising={isAdvising}
                              shared={Boolean(sharing?.sharedWithAdvisor)}
                              onSave={() => onSave(pathway.id)}
                              onShare={() => onShare(pathway.id, { sharedWithAdvisor: !sharing?.sharedWithAdvisor })}
                              onOpen={() => setSelectedId(pathway.id)}
                              large
                            />
                          );
                        })}
                      </div>

                      {/* Wide, chunky wooden tray filling the stage directly beneath the drink bases */}
                      <div className="pointer-events-none relative z-10 -mt-[54px] w-full sm:-mt-[68px] lg:-mt-[82px] xl:-mt-[88px]">
                        <img
                          aria-hidden="true"
                          src={pathwayCounter}
                          alt=""
                          className="gf-pixel-art block h-[112px] w-full object-fill drop-shadow-[0_12px_16px_rgba(44,24,14,0.34)] sm:h-[138px] lg:h-[160px] xl:h-[172px]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label="Next pathways"
                      onClick={() => changePage(1)}
                      disabled={pageCount === 1}
                      className="hidden justify-self-center border-2 border-[#5b3d2e] bg-[#fffaf0]/95 p-3.5 text-[#4a3226] shadow-[3px_3px_0_#8b5e43] transition hover:bg-[#f4e6cf] disabled:opacity-30 md:block"
                    >
                      <ChevronRight size={22} />
                    </button>
                  </div>
                </div>
                {pageCount > 1 && (
                  <div className="flex justify-center gap-3 pb-2">
                    {Array.from({ length: pageCount }, (_, index) => (
                      <button
                        key={index}
                        type="button"
                        aria-label={`Show pathway group ${index + 1}`}
                        onClick={() => { setSlideDirection(index > safePage ? 'next' : 'previous'); setPage(index); }}
                        className={`gf-slide-dot h-3.5 cursor-pointer transition-all ${safePage === index ? 'w-11 bg-[#c96436]' : 'w-3.5 bg-[#8b5e43]/40 hover:bg-[#8b5e43]/75'}`}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {selected && (
          <PathwayDetail
            pathway={selected}
            guidance={guidanceById.get(selected.id)}
            evidenceKeys={evidenceKeys}
            saved={savedPathwayIds.has(selected.id)}
            saving={savingId === selected.id}
            isAdvising={isAdvising}
            shared={Boolean(sharingByPathwayId.get(selected.id)?.sharedWithAdvisor)}
            preparationGoal={sharingByPathwayId.get(selected.id)?.preparationGoal ?? ''}
            onSave={() => onSave(selected.id)}
            onShare={(payload) => onShare(selected.id, payload)}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>
    </section>
  );
}

const TRACKING_STATUS_LABELS = [
  ['INTERESTED', 'Interested'],
  ['PREPARING', 'Preparing'],
  ['APPLIED_EXTERNALLY', 'Applied externally'],
  ['INTERVIEWING', 'Interviewing'],
  ['OFFERED', 'Offered'],
  ['DECLINED', 'Declined'],
  ['CLOSED', 'Closed'],
];

function friendlyLabel(raw) {
  if (!raw) return '';
  return raw
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .replace(/\bGuc\b/g, 'GUC')
    .replace(/\bScad\b/g, 'SCAD')
    .replace(/\bPhd\b/g, 'PhD');
}

function OpportunityDetail({ opportunity, trackingId, onTrack, onOpenScadGuide, onClose }) {
  const [detailTab, setDetailTab] = useState('OVERVIEW');
  const state = opportunity.eligibility?.state;
  const eligible = state === 'ELIGIBLE';
  const needsConfirmation = state === 'NEEDS_CONFIRMATION';
  const statusLabel = eligible ? 'Eligible' : needsConfirmation ? 'Needs confirmation' : 'Not eligible';
  const statusPillClass = eligible
    ? 'border-[#3f573a] bg-[#e6f2e2] text-[#283f23]'
    : needsConfirmation
      ? 'border-[#b57a24] bg-[#fdf1cf] text-[#5e3d0b]'
      : 'border-[#94423f] bg-[#fae9e7] text-[#6e2421]';
  const statusBoxClass = eligible
    ? 'border-[#5d7357] bg-[#ebf3e8] text-[#283f23]'
    : needsConfirmation
      ? 'border-[#c48d32] bg-[#fdf4df] text-[#593a0c]'
      : 'border-[#b35450] bg-[#fae9e7] text-[#66221f]';

  const wil = opportunity.wilCompatibility;
  const scad = opportunity.scadCredit;
  const hasScadCheck = Boolean(scad && scad.status !== 'NOT_APPLICABLE');
  const hasFitAlert = !eligible || wil?.status === 'OVERLOAD_OR_CONFLICT';
  const wilHeadline = wil?.status === 'OVERLOAD_OR_CONFLICT'
    ? 'Heavy load or schedule conflict'
    : wil?.status === 'COMPATIBLE'
      ? 'Fits your timetable & weekly capacity'
      : 'Double-check your weekly schedule';

  const locationText = [opportunity.city, opportunity.country].filter(Boolean).join(', ') || 'See official site';
  const deadlineText = opportunity.applicationDeadline
    ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(opportunity.applicationDeadline))
    : 'Check official site';
  const durationText = opportunity.durationWeeks
    ? `${opportunity.durationWeeks} weeks`
    : (opportunity.stageSuitability ? friendlyLabel(opportunity.stageSuitability) : 'Flexible');
  const fundingText = opportunity.fundingType && opportunity.fundingType !== 'UNSPECIFIED'
    ? friendlyLabel(opportunity.fundingType)
    : null;

  return (
    <div
      data-guc-futures-pixel
      role="dialog"
      aria-modal="true"
      aria-label={`${opportunity.title} details`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4 sm:p-6"
      onClick={onClose}
    >
      <article
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[7px_7px_0_#7c513b]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Warm Sage Header */}
        <div className="border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#f6deb0]">
                {friendlyLabel(opportunity.type)} · {opportunity.scadSource ?? friendlyLabel(opportunity.gucRelationship)}
              </p>
              <h2 className="mt-0.5 text-[#fffaf0]">{opportunity.title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1.5 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
            >
              Close ×
            </button>
          </div>

          {/* Instant At-a-Glance Status Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 border px-2.5 py-0.5 text-xs font-bold ${statusPillClass}`}>
              <ShieldCheck size={13} /> {statusLabel}
            </span>
            {hasScadCheck && (
              <span className="inline-flex items-center border border-[#3f573a] bg-[#fffaf0] px-2.5 py-0.5 text-xs font-bold text-[#283f23]">
                {scad.badge}
              </span>
            )}
            {wil?.status === 'OVERLOAD_OR_CONFLICT' && (
              <span className="inline-flex items-center gap-1 border border-[#94423f] bg-[#fae9e7] px-2.5 py-0.5 text-xs font-bold text-[#6e2421]">
                <AlertTriangle size={12} /> Heavy weekly load
              </span>
            )}
          </div>
        </div>

        {/* Quick Facts Strip (Always Visible) */}
        <div className="grid grid-cols-2 gap-2.5 border-b-2 border-[#e3d2b8] bg-[#f8efe0] px-5 py-3.5 sm:grid-cols-4 sm:px-7">
          <div className="border-l-[3px] border-l-[#4e7a74] bg-[#fffdf7] px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">Where</p>
            <p className="mt-0.5 text-sm font-bold leading-snug text-[#322118]">
              {locationText}
              {opportunity.workMode ? ` · ${friendlyLabel(opportunity.workMode)}` : ''}
            </p>
          </div>
          <div className="border-l-[3px] border-l-[#c96436] bg-[#fffdf7] px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#b5552b]">Deadline</p>
            <p className="mt-0.5 text-sm font-bold leading-snug text-[#322118]">{deadlineText}</p>
          </div>
          <div className="border-l-[3px] border-l-[#5d7357] bg-[#fffdf7] px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#466141]">Duration & Pay</p>
            <p className="mt-0.5 text-sm font-bold leading-snug text-[#322118]">
              {durationText}{fundingText ? ` · ${fundingText}` : ''}
            </p>
          </div>
          <div className="border-l-[3px] border-l-[#8b5a3c] bg-[#fffdf7] px-3 py-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7c513b]">Time Needed</p>
            <p className="mt-0.5 text-sm font-bold leading-snug text-[#322118]">
              {opportunity.estimatedWeeklyHours != null ? `~${opportunity.estimatedWeeklyHours} hrs/week` : 'Check provider'}
            </p>
          </div>
        </div>

        {/* Focused 2-Tab Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e3d2b8] bg-[#f5ebd9] px-5 py-2.5 sm:px-7" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={detailTab === 'OVERVIEW'}
            onClick={() => setDetailTab('OVERVIEW')}
            className={`border-2 px-4 py-1.5 text-sm font-bold transition ${
              detailTab === 'OVERVIEW'
                ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                : 'border-[#d6c2a5] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
            }`}
          >
            1. Overview & How to Apply
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={detailTab === 'FIT'}
            onClick={() => setDetailTab('FIT')}
            className={`inline-flex items-center gap-1.5 border-2 px-4 py-1.5 text-sm font-bold transition ${
              detailTab === 'FIT'
                ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                : 'border-[#d6c2a5] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
            }`}
          >
            2. Eligibility & Schedule Fit
            {hasFitAlert && (
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 bg-[#c96436]"
                style={{ borderRadius: '9999px' }}
              />
            )}
          </button>
        </div>

        {/* Scrollable Tab Content */}
        <div className="space-y-4 overflow-y-auto p-5 sm:p-7">
          {detailTab === 'OVERVIEW' ? (
            <>
              {/* About */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#7c513b]">About this opportunity</h3>
                <p className="mt-1.5 text-base leading-7 text-[#3d281e]">{opportunity.summary}</p>
              </div>

              {/* Requirements & How to Apply side-by-side */}
              {(opportunity.entryExpectations || opportunity.applicationInstructions) && (
                <div className="grid gap-4 md:grid-cols-2">
                  {opportunity.entryExpectations && (
                    <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#4e7a74] bg-[#fffdf7] p-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#3b605b]">
                        Requirements & fees
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-[#3d281e]">{opportunity.entryExpectations}</p>
                    </section>
                  )}
                  {opportunity.applicationInstructions && (
                    <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#c96436] bg-[#fffdf7] p-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                        How to apply
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-[#3d281e]">{opportunity.applicationInstructions}</p>
                    </section>
                  )}
                </div>
              )}

              {/* Why this matched you */}
              {(opportunity.matchingReasons ?? []).length > 0 && (
                <section className="border-2 border-[#5d7357]/50 border-l-[5px] border-l-[#5d7357] bg-[#ebf3e8] p-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#2f452b]">
                    Why this matched your profile
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-6 text-[#2f452b]">
                    {opportunity.matchingReasons.map((reason) => <li key={reason}>{reason}</li>)}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <>
              {/* 1. Eligibility Check */}
              <section className={`border-2 border-l-[5px] p-4 ${statusBoxClass}`}>
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <ShieldCheck size={18} /> Can you apply? — {statusLabel}
                </h3>
                {opportunity.eligibility?.reasons?.length ? (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6">
                    {opportunity.eligibility.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm leading-6">
                    Double-check the official provider page for any extra requirements before applying.
                  </p>
                )}
                {needsConfirmation && (
                  <p className="mt-2.5 border-t border-current/15 pt-2 text-sm font-semibold">
                    “Needs confirmation” does not mean you’re rejected — it just means a detail should be verified on the official site.
                  </p>
                )}
              </section>

              {/* 2. SCAD Credit Check */}
              {hasScadCheck && (
                <section
                  className={`border-2 border-l-[5px] p-4 ${
                    scad.status === 'COUNTS'
                      ? 'border-[#5d7357] bg-[#ebf3e8] text-[#283f23]'
                      : scad.status === 'EXPERIENCE_ONLY'
                        ? 'border-[#4e7a74] bg-[#e7f1ef] text-[#23413d]'
                        : 'border-[#c48d32] bg-[#fdf4df] text-[#593a0c]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold">SCAD internship credit: {scad.badge}</h3>
                    {onOpenScadGuide && (
                      <button
                        type="button"
                        onClick={() => { onClose(); onOpenScadGuide(); }}
                        className="border-2 border-current bg-[#fffdf7]/85 px-3 py-1 text-xs font-bold uppercase tracking-wider transition hover:bg-[#fffdf7]"
                      >
                        Open SCAD Guide →
                      </button>
                    )}
                  </div>
                  {scad.notes?.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
                      {scad.notes.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  )}
                </section>
              )}

              {/* 3. Timetable & Weekly Load Check */}
              {wil && (
                <section
                  className={`border-2 border-l-[5px] p-4 ${
                    wil.status === 'OVERLOAD_OR_CONFLICT'
                      ? 'border-[#b35450] bg-[#fae9e7] text-[#66221f]'
                      : wil.status === 'COMPATIBLE'
                        ? 'border-[#5d7357] bg-[#ebf3e8] text-[#283f23]'
                        : 'border-[#c48d32] bg-[#fdf4df] text-[#593a0c]'
                  }`}
                >
                  <h3 className="flex items-center gap-2 text-base font-bold">
                    <AlertTriangle size={17} /> Schedule & workload: {wilHeadline}
                  </h3>
                  {wil.notes?.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
                      {wil.notes.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  )}
                  {wil.warnings?.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-bold leading-6">
                      {wil.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                    </ul>
                  )}
                  {wil.disclaimer && (
                    <p className="mt-2.5 border-t border-current/15 pt-2 text-xs opacity-85">{wil.disclaimer}</p>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer: Apply & Track Status Always Accessible */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3.5 sm:px-7">
          <div className="flex flex-wrap items-center gap-3">
            <a
              className="inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#c96436] px-4 py-2 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b]"
              href={opportunity.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open official source <ExternalLink size={15} />
            </a>
            <span className="text-xs text-[#6d5446]">Opens external provider site</span>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-bold text-[#322118]">
            <span>My progress:</span>
            <select
              value={opportunity.trackingStatus ?? ''}
              onChange={(event) => onTrack(opportunity, event.target.value || 'INTERESTED')}
              className="px-2.5 py-1.5 text-sm font-normal"
              disabled={trackingId === opportunity.id}
            >
              <option value="">Not tracking</option>
              {TRACKING_STATUS_LABELS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </div>
      </article>
    </div>
  );
}

const OPPORTUNITY_CATEGORIES = [
  {
    key: 'INTERNSHIPS',
    label: 'Internships & Jobs',
    heading: 'SCAD Internships & Part-Time Jobs',
    description: 'Verified company internships and student part-time roles matched to your faculty, semester, and skills.',
    chalkAccent: '#f5cf7b',
    pinColor: '#d85f31',
    Icon: Briefcase,
  },
  {
    key: 'WORKSHOPS',
    label: 'Workshops',
    heading: 'Academic & Technical Workshops',
    description: 'Hands-on GUC workshops in Germany and on campus (workshops do not count as SCAD internships).',
    chalkAccent: '#ffb78c',
    pinColor: '#c9562b',
    Icon: Wrench,
  },
  {
    key: 'EXCHANGE',
    label: 'Exchange & Abroad',
    heading: 'Semester Exchange & Study Abroad',
    description: 'Credit-bearing semester exchanges and study-abroad programmes at GUC Berlin, Ulm, Stuttgart, and partner universities.',
    chalkAccent: '#9de3d8',
    pinColor: '#2d8a8a',
    Icon: Globe2,
  },
  {
    key: 'RESEARCH',
    label: 'Research & Thesis',
    heading: 'Bachelor Thesis & Research',
    description: 'Research exposure and Bachelor thesis pathways with GUC partner universities.',
    chalkAccent: '#dcc7ff',
    pinColor: '#7a52b3',
    Icon: FlaskConical,
  },
  {
    key: 'POSTGRAD',
    label: 'Postgrad & Scholarships',
    heading: 'Postgraduate Studies & Scholarships',
    description: 'Master’s, PhD, and scholarship guidance routes.',
    chalkAccent: '#ffc89c',
    pinColor: '#c76f2a',
    Icon: GraduationCap,
  },
  {
    key: 'PORTALS',
    label: 'Portals & Competitions',
    heading: 'Official Portals & Competitions',
    description: 'Ongoing official GUC portals (such as the SCAD Career Portal) and student competitions.',
    chalkAccent: '#c5e898',
    pinColor: '#506047',
    Icon: Landmark,
  },
];

const CHALKBOARD_FRAME_STYLE = {
  backgroundColor: '#163020',
  borderStyle: 'solid',
  borderImageSource: `url(${opportunityChalkboard})`,
  borderImageSlice: '215 345 220 350 fill',
  borderImageRepeat: 'stretch',
  imageRendering: 'pixelated',
};

function classifyOpportunityCategory(item) {
  if (item.type === 'COMPETITION' || (item.gucRelationship === 'GUC_OWNED' && /portal/i.test(item.title ?? ''))) {
    return 'PORTALS';
  }
  if (item.type === 'INTERNSHIP' || item.type === 'PART_TIME_JOB') return 'INTERNSHIPS';
  if (item.type === 'WORKSHOP') return 'WORKSHOPS';
  if (item.type === 'EXCHANGE') return 'EXCHANGE';
  if (item.type === 'RESEARCH') return 'RESEARCH';
  if (['MASTERS', 'PHD', 'SCHOLARSHIP'].includes(item.type)) return 'POSTGRAD';
  return 'PORTALS';
}

function OpportunitiesCarousel({ opportunities, loading, trackingId, onTrack, onOpenScadGuide, onOpenPostgrad, onBack, initialCategory, initialEligibility }) {
  const validCategories = OPPORTUNITY_CATEGORIES.map((c) => c.key);
  const validFilters = ['ELIGIBLE_FOR_ME', 'ELIGIBLE', 'NEEDS_CONFIRMATION', 'SAVED', 'NOT_ELIGIBLE'];
  const [category, setCategory] = useState(() => (validCategories.includes(initialCategory) ? initialCategory : 'INTERNSHIPS'));
  const [eligibilityFilter, setEligibilityFilter] = useState(() => (validFilters.includes(initialEligibility) ? initialEligibility : 'ELIGIBLE_FOR_ME'));
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [slideByCategory, setSlideByCategory] = useState({});
  const [swipeStartX, setSwipeStartX] = useState(null);

  const setSlideFor = (catKey, nextSlide) => {
    setSlideByCategory((current) => ({ ...current, [catKey]: nextSlide }));
  };

  const eligibleForMeCount = opportunities.filter((o) => o.eligibility?.state !== 'NOT_ELIGIBLE').length;
  const fullyEligibleCount = opportunities.filter((o) => o.eligibility?.state === 'ELIGIBLE').length;
  const confirmableCount = opportunities.filter((o) => o.eligibility?.state === 'NEEDS_CONFIRMATION').length;
  const savedCount = opportunities.filter((o) => Boolean(o.trackingStatus)).length;
  const ineligibleCount = opportunities.filter((o) => o.eligibility?.state === 'NOT_ELIGIBLE').length;

  const eligibilityScoped = useMemo(() => {
    if (eligibilityFilter === 'ELIGIBLE_FOR_ME') return opportunities.filter((item) => item.eligibility?.state !== 'NOT_ELIGIBLE');
    if (eligibilityFilter === 'SAVED') return opportunities.filter((item) => Boolean(item.trackingStatus));
    return opportunities.filter((item) => item.eligibility?.state === eligibilityFilter);
  }, [opportunities, eligibilityFilter]);

  const searchScoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return eligibilityScoped;
    return eligibilityScoped.filter((item) => [
      item.title,
      item.summary,
      item.city,
      item.country,
      item.scadSource,
      ...(item.industries ?? []),
      ...(item.matchingReasons ?? []),
    ].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [eligibilityScoped, query]);

  const countsByCategory = useMemo(() => {
    const counts = Object.fromEntries(OPPORTUNITY_CATEGORIES.map((c) => [c.key, 0]));
    for (const item of searchScoped) {
      const cat = classifyOpportunityCategory(item);
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
  }, [searchScoped]);

  // If the active category has 0 items under a search/filter, gracefully show the first non-empty one only when user hasn't explicitly picked an empty tab? No — keep explicit tab selection predictable, or let empty state explain cleanly.
  const activeMeta = OPPORTUNITY_CATEGORIES.find((c) => c.key === category) ?? OPPORTUNITY_CATEGORIES[0];
  const activeItems = useMemo(
    () => searchScoped.filter((item) => classifyOpportunityCategory(item) === activeMeta.key),
    [searchScoped, activeMeta.key],
  );

  const selected = opportunities.find((item) => item.id === selectedId) ?? null;

  const perSlide = 3;
  const slides = [];
  for (let i = 0; i < activeItems.length; i += perSlide) {
    slides.push(activeItems.slice(i, i + perSlide));
  }
  const slideCount = slides.length;
  const safeSlide = Math.min(slideByCategory[activeMeta.key] ?? 0, Math.max(0, slideCount - 1));
  const rangeStart = activeItems.length ? safeSlide * perSlide + 1 : 0;
  const rangeEnd = Math.min((safeSlide + 1) * perSlide, activeItems.length);

  const handleTouchStart = (event) => {
    if (slideCount <= 1) return;
    setSwipeStartX(event.touches[0]?.clientX ?? null);
  };
  const handleTouchEnd = (event) => {
    if (slideCount <= 1 || swipeStartX == null) return;
    const endX = event.changedTouches[0]?.clientX;
    if (endX == null) return;
    const delta = endX - swipeStartX;
    if (delta < -40 && safeSlide < slideCount - 1) setSlideFor(activeMeta.key, safeSlide + 1);
    else if (delta > 40 && safeSlide > 0) setSlideFor(activeMeta.key, safeSlide - 1);
    setSwipeStartX(null);
  };

  const ActiveIcon = activeMeta.Icon;

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-3 py-4 sm:px-6 sm:py-5">
      <div className="mx-auto flex min-h-[calc(100vh-7.5rem)] w-full max-w-[1540px] flex-col">
        {/* Compact Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
          >
            ← Café menu
          </button>
          <button
            type="button"
            onClick={onOpenScadGuide}
            className="border-2 border-[#5b3d2e] bg-[#c96436] px-4 py-1.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b]"
          >
            SCAD Guide & Credit Checker →
          </button>
        </div>

        {/* Clean Title + Unified Controls */}
        <header className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 id="guc-futures-opportunities" className="text-[#322118]">
                Opportunities for you
              </h1>
              <p className="mt-0.5 text-base font-semibold text-[#543b2e]">
                Matched to your faculty, semester & skills
                {ineligibleCount > 0 && eligibilityFilter === 'ELIGIBLE_FOR_ME'
                  ? ` · ${ineligibleCount} ineligible hidden`
                  : ''}
              </p>
            </div>

            {/* Search + Eligibility Filter Dropdown */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative inline-flex items-center">
                <Search size={16} className="pointer-events-none absolute left-3 text-[#6d5446]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search company, role, city..."
                  aria-label="Search opportunities"
                  className="w-60 py-2 pl-9 pr-3 text-sm text-[#322118] placeholder:text-[#8b7361] sm:w-72 sm:text-base"
                />
              </label>

              <label className="inline-flex items-center">
                <span className="sr-only">Filter by eligibility</span>
                <select
                  value={eligibilityFilter}
                  onChange={(e) => setEligibilityFilter(e.target.value)}
                  aria-label="Filter by eligibility"
                  className="py-2 pl-3 pr-8 text-sm font-bold text-[#322118] sm:text-base"
                >
                  <option value="ELIGIBLE_FOR_ME">Eligible for you ({eligibleForMeCount})</option>
                  <option value="ELIGIBLE">Fully eligible ({fullyEligibleCount})</option>
                  <option value="NEEDS_CONFIRMATION">Needs confirmation ({confirmableCount})</option>
                  <option value="SAVED">Saved & tracked ({savedCount})</option>
                  <option value="NOT_ELIGIBLE">Hidden ineligible ({ineligibleCount})</option>
                </select>
              </label>
            </div>
          </div>

          {/* Sleek Single-Row Category Tab Strip */}
          <nav
            aria-label="Opportunity categories"
            className="flex items-center gap-1.5 overflow-x-auto border-b-2 border-[#8b5e43]/35 pb-0.5"
          >
            {OPPORTUNITY_CATEGORIES.map(({ key, label, Icon }) => {
              const isActive = activeMeta.key === key;
              const count = countsByCategory[key] ?? 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(key)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-[3px] px-4 py-2 text-sm font-bold transition sm:text-base ${
                    isActive
                      ? 'border-[#c96436] bg-[#fffaf0]/95 text-[#322118]'
                      : 'border-transparent text-[#543b2e] hover:bg-[#fffaf0]/65 hover:text-[#322118]'
                  }`}
                >
                  <Icon size={16} className={isActive ? 'text-[#c96436]' : 'text-[#7c513b]'} />
                  <span>{label}</span>
                  <span
                    className={`px-2 py-0.5 text-xs font-bold ${
                      isActive ? 'bg-[#5d7357] text-[#fffaf0]' : 'bg-[#8b5e43]/15 text-[#4a3226]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Full-Viewport Hero Pixel Chalkboard */}
        {loading ? (
          <div className="mt-4 min-h-[540px] w-full flex-1 animate-pulse border-4 border-[#6d4432] bg-emerald-950/75" />
        ) : (
          <section
            style={CHALKBOARD_FRAME_STYLE}
            className="relative mt-4 flex min-h-[540px] flex-1 flex-col justify-center border-y-[44px] border-x-[68px] shadow-[0_10px_0_rgba(44,32,27,0.3)] sm:border-y-[66px] sm:border-x-[106px] lg:min-h-[600px]"
          >
            <div className="-mx-10 -my-3 flex flex-1 flex-col justify-between sm:-mx-14 sm:-my-4">
              {/* Chalkboard Header */}
              <div
                className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-dashed pb-3.5"
                style={{ borderColor: `${activeMeta.chalkAccent}55` }}
              >
                <div>
                  <p
                    className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.16em]"
                    style={{ color: activeMeta.chalkAccent }}
                  >
                    <ActiveIcon size={16} />
                    {activeItems.length} {activeItems.length === 1 ? 'listing' : 'listings'}
                    {slideCount > 1 && <span className="opacity-85">· showing {rangeStart}–{rangeEnd}</span>}
                  </p>
                  <h2 className="mt-0.5 text-3xl font-bold tracking-wide text-[#fff8ea] [text-shadow:2px_2px_0_#0f2217] sm:text-4xl">
                    {activeMeta.heading}
                  </h2>
                  <p className="mt-0.5 text-base text-[#e7f1e6]/90">{activeMeta.description}</p>
                </div>

                {activeMeta.key === 'INTERNSHIPS' && (
                  <button
                    type="button"
                    onClick={onOpenScadGuide}
                    className="border-2 border-[#f7dfb3] bg-[#1e3d2a]/90 px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-[#fff1d6] shadow-[2px_2px_0_#0f2217] transition hover:bg-[#2a5239]"
                  >
                    Will SCAD count this? →
                  </button>
                )}
                {activeMeta.key === 'POSTGRAD' && onOpenPostgrad && (
                  <button
                    type="button"
                    onClick={onOpenPostgrad}
                    className="border-2 border-[#f7dfb3] bg-[#1e3d2a]/90 px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-[#fff1d6] shadow-[2px_2px_0_#0f2217] transition hover:bg-[#2a5239]"
                  >
                    Compare postgrad routes →
                  </button>
                )}
              </div>

              {/* Slides or Empty State */}
              {activeItems.length === 0 ? (
                <div className="flex min-h-[290px] flex-1 flex-col items-center justify-center px-4 text-center text-[#fff8ea]">
                  <p className="text-base font-bold uppercase tracking-[0.18em]" style={{ color: activeMeta.chalkAccent }}>
                    Nothing pinned here yet
                  </p>
                  <p className="mt-2 max-w-md text-base text-[#e7f1e6]/90">
                    No {activeMeta.label.toLowerCase()} match your current filter or search. Try switching the filter dropdown or picking another category tab above.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className="my-auto overflow-hidden py-5"
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                  >
                    <div
                      className="flex transition-transform duration-300 ease-out"
                      style={{ transform: `translateX(-${safeSlide * 100}%)` }}
                    >
                      {slides.map((slideItems, slideIndex) => (
                        <div key={`${activeMeta.key}-slide-${slideIndex}`} className="grid w-full shrink-0 grid-cols-1 gap-5 px-0.5 pb-1 md:grid-cols-3">
                          {slideItems.map((opportunity) => {
                            const state = opportunity.eligibility?.state;
                            const badgeClass = state === 'ELIGIBLE'
                              ? 'border-[#5d7357] bg-[#e6f2e2] text-[#283f23]'
                              : state === 'NEEDS_CONFIRMATION'
                                ? 'border-[#c48d32] bg-[#fdf3d9] text-[#5e3d0b]'
                                : 'border-[#b35450] bg-[#fae9e7] text-[#6e2421]';
                            const badgeText = state === 'ELIGIBLE' ? 'Eligible' : state === 'NEEDS_CONFIRMATION' ? 'Needs confirmation' : 'Not eligible';
                            const scadBadge = opportunity.scadCredit?.badge;
                            const scadClass = opportunity.scadCredit?.status === 'COUNTS'
                              ? 'border-[#5d7357] bg-[#e6f2e2] text-[#283f23]'
                              : opportunity.scadCredit?.status === 'EXPERIENCE_ONLY'
                                ? 'border-[#4e7a74] bg-[#e7f1ef] text-[#23413d]'
                                : 'border-[#c48d32] bg-[#fdf3d9] text-[#5e3d0b]';
                            return (
                              <button
                                type="button"
                                key={opportunity.id}
                                onClick={() => setSelectedId(opportunity.id)}
                                className="relative flex min-h-[290px] flex-col justify-between border-2 border-[#2c201b] bg-[#fffaf0] p-5 pt-7 text-left shadow-[5px_5px_0_#0d1e14] transition hover:-translate-y-1 hover:bg-[#fffdf7] lg:min-h-[320px]"
                              >
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundColor: activeMeta.pinColor, borderRadius: '9999px' }}
                                  className="absolute left-1/2 top-2.5 h-3.5 w-3.5 -translate-x-1/2 border-2 border-[#2c201b] shadow-[1px_2px_2px_rgba(44,32,27,0.45)]"
                                />
                                <div>
                                  <p className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                                    {opportunity.city || opportunity.country}
                                    {opportunity.workMode ? ` · ${opportunity.workMode.replaceAll('_', ' ')}` : ''}
                                    {opportunity.durationWeeks ? ` · ${opportunity.durationWeeks}w` : ''}
                                  </p>
                                  <h3 className="mt-2 text-xl font-bold leading-snug text-[#322118] sm:text-[1.35rem]">
                                    {opportunity.title}
                                  </h3>
                                  <p className="mt-2.5 line-clamp-2 text-base leading-6 text-[#4a3226]">
                                    {opportunity.matchingReasons?.[0] ?? 'Matched to your recorded profile.'}
                                  </p>
                                  <p className="mt-2 text-[15px] font-semibold text-[#6d5446]">
                                    {opportunity.fundingType && opportunity.fundingType !== 'UNSPECIFIED' ? `${opportunity.fundingType.replaceAll('_', ' ')}` : opportunity.type.replaceAll('_', ' ')}
                                    {opportunity.estimatedWeeklyHours != null ? ` · ~${opportunity.estimatedWeeklyHours} hrs/wk` : ''}
                                  </p>
                                </div>
                                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#8b5e43]/30 pt-3">
                                  <span className={`inline-flex border px-2.5 py-0.5 text-sm font-bold ${badgeClass}`}>{badgeText}</span>
                                  {scadBadge && <span className={`inline-flex border px-2.5 py-0.5 text-sm font-bold ${scadClass}`}>{scadBadge}</span>}
                                  {opportunity.trackingStatus && <span className="inline-flex border border-[#5d7357] bg-[#e6f2e2] px-2.5 py-0.5 text-sm font-bold text-[#283f23]">{opportunity.trackingStatus.replaceAll('_', ' ')}</span>}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {slideCount > 1 && (
                    <div role="tablist" aria-label={`${activeMeta.heading} slides`} className="mt-2 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSlideFor(activeMeta.key, Math.max(0, safeSlide - 1))}
                        disabled={safeSlide === 0}
                        aria-label="Previous slide"
                        className="inline-flex h-8 w-8 items-center justify-center border border-[#f7dfb3]/50 bg-[#142c1d]/80 text-[#fff8ea] transition hover:bg-[#234832] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronLeft size={16} />
                      </button>

                      <div className="flex items-center gap-2.5">
                        {slides.map((_, index) => {
                          const isActive = safeSlide === index;
                          return (
                            <button
                              key={`${activeMeta.key}-dot-${index}`}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              aria-label={`Show ${activeMeta.heading} slide ${index + 1} of ${slideCount}`}
                              onClick={() => setSlideFor(activeMeta.key, index)}
                              style={{
                                backgroundColor: isActive ? activeMeta.chalkAccent : `${activeMeta.chalkAccent}55`,
                              }}
                              className={`gf-slide-dot h-3 cursor-pointer transition-all duration-200 hover:opacity-100 ${isActive ? 'w-10 shadow-[0_0_0_2px_rgba(15,34,23,0.65)]' : 'w-3 opacity-75'}`}
                            />
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSlideFor(activeMeta.key, Math.min(slideCount - 1, safeSlide + 1))}
                        disabled={safeSlide === slideCount - 1}
                        aria-label="Next slide"
                        className="inline-flex h-8 w-8 items-center justify-center border border-[#f7dfb3]/50 bg-[#142c1d]/80 text-[#fff8ea] transition hover:bg-[#234832] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {selected && <OpportunityDetail opportunity={selected} trackingId={trackingId} onTrack={onTrack} onOpenScadGuide={onOpenScadGuide} onClose={() => setSelectedId(null)} />}
      </div>
    </section>
  );
}

function EvidenceShelf({ evidence, loading, onOpenAdd, onOpenEdit, onRetire, onBack, busy, showForm, editingId, form, setForm, onSubmit, onCloseForm }) {
  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7">
      <div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col">
        <button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button>
        <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Private by default</p>
            <h1 className="mt-2 text-3xl font-bold text-stone-950 sm:text-4xl">Your pantry shelf</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-700">Create, update, or retire private certifications and external experience. Self-reported items are never discoverable by other students and never alter official records.</p>
          </div>
          <button type="button" onClick={onOpenAdd} className="border-2 border-[#2c201b] bg-[#506047] px-4 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432]">+ Add evidence</button>
        </header>

        <div className="relative mt-5 flex-1 overflow-hidden border-[3px] border-[#2c201b] bg-[#f8f2e6] shadow-[6px_6px_0_#6d4432]">
          <img aria-hidden="true" src={pantryShelfPixel} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill" />
          <div className="relative z-10 grid min-h-[calc(100vh-20rem)] content-center gap-5 px-[11%] py-[7%] md:grid-cols-2">
            {loading ? (
              <div className="col-span-full h-40 animate-pulse bg-white/70" />
            ) : evidence.length === 0 ? (
              <div className="col-span-full mx-auto max-w-lg border-2 border-dashed border-[#6d4432] bg-[#fff1d6]/95 p-6 text-center text-stone-700">
                Your shelf is ready for its first item. Add a project, certification, or external experience whenever you want.
              </div>
            ) : (
              evidence.map((item) => (
                <article key={item.id} className="border-2 border-[#6d4432] bg-[#fff8ea]/95 p-4 shadow-[3px_3px_0_#2c201b]">
                  <p className="font-mono text-[0.68rem] font-bold uppercase tracking-wider text-[#506047]">{item.type.replaceAll('_', ' ')} · self-reported</p>
                  <h2 className="mt-2 text-lg font-bold text-stone-950">{item.title}</h2>
                  {item.completedOn && <p className="mt-1 text-sm text-stone-600">Date: {new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(item.completedOn))}</p>}
                  {item.competencyKeys?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.competencyKeys.map((key) => <span key={key} className="border border-amber-700/40 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">{key}</span>)}
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <button type="button" disabled={busy} onClick={() => onOpenEdit(item)} className="inline-flex items-center gap-1 border-b-2 border-[#506047] font-mono text-xs font-bold text-[#506047]"><Pencil size={12} /> EDIT</button>
                    <button type="button" disabled={busy} onClick={() => onRetire(item.id)} className="border-b-2 border-[#6d4432] font-mono text-xs font-bold text-[#5b3829]">RETIRE FROM SHELF</button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/60 p-4">
          <form onSubmit={onSubmit} className="gf-pixel-panel w-full max-w-xl bg-[#fff1d6] p-5">
            <div className="flex justify-between gap-3">
              <div>
                <p className="gf-pixel-label text-xs font-bold text-[#506047]">{editingId ? 'Update shelf item' : 'New shelf item'}</p>
                <h2 className="mt-1 text-xl font-bold text-stone-900">{editingId ? 'Edit private evidence' : 'Add private evidence'}</h2>
              </div>
              <button type="button" onClick={onCloseForm} className="font-mono text-sm font-bold">×</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Type
                <select value={form.type} onChange={(e) => setForm((current) => ({ ...current, type: e.target.value }))} className="mt-1 w-full px-3 py-2">
                  <option value="PROJECT">Project</option>
                  <option value="CERTIFICATION">Certification</option>
                  <option value="EXTERNAL_EXPERIENCE">External experience</option>
                </select>
              </label>
              <label className="text-sm font-semibold">Title<input required value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label>
              <label className="text-sm font-semibold">Completion date<input type="date" value={form.completedOn} onChange={(e) => setForm((current) => ({ ...current, completedOn: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label>
              <label className="text-sm font-semibold">Source link<input type="url" value={form.sourceUrl} onChange={(e) => setForm((current) => ({ ...current, sourceUrl: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label>
              <label className="text-sm font-semibold sm:col-span-2">Related competencies<input value={form.competencyKeys} onChange={(e) => setForm((current) => ({ ...current, competencyKeys: e.target.value }))} className="mt-1 w-full px-3 py-2" placeholder="Comma-separated, optional" /></label>
            </div>
            <button disabled={busy} className="mt-5 border-2 border-[#2c201b] bg-[#506047] px-4 py-2 text-sm font-bold text-white">
              {editingId ? 'Save changes' : 'Save to shelf'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

const PINNED_PAPER_STYLES = [
  { paper: 'bg-[#fffdf4]', tilt: '-rotate-[1.2deg]', pin: 'bg-[#c96436] border-[#7c3518]' },
  { paper: 'bg-[#fef7e2]', tilt: 'rotate-[0.9deg]', pin: 'bg-[#5d7357] border-[#33452f]' },
  { paper: 'bg-[#f4f8f0]', tilt: '-rotate-[0.6deg]', pin: 'bg-[#d69b3a] border-[#825916]' },
  { paper: 'bg-[#fdf4ec]', tilt: 'rotate-[1.1deg]', pin: 'bg-[#b85c57] border-[#6e2d2a]' },
  { paper: 'bg-[#fbf4e4]', tilt: '-rotate-[0.9deg]', pin: 'bg-[#4e7a74] border-[#274541]' },
  { paper: 'bg-[#f3f7f6]', tilt: 'rotate-[0.7deg]', pin: 'bg-[#8b5a3c] border-[#4e2f1d]' },
];

function PrepCounter({ loading, academicEvidence, onBack, onOpenTicket }) {
  const PAGE_SIZE = 6;
  const [page, setPage] = useState(0);

  const pages = useMemo(() => {
    const chunks = [];
    for (let i = 0; i < academicEvidence.length; i += PAGE_SIZE) {
      chunks.push(academicEvidence.slice(i, i + PAGE_SIZE));
    }
    return chunks;
  }, [academicEvidence]);

  const pageCount = pages.length;
  const safePage = pageCount > 0 ? Math.min(page, pageCount - 1) : 0;

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7">
      <div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col">
        <button
          type="button"
          onClick={onBack}
          className="self-start border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
        >
          ← Café menu
        </button>
        <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center border border-[#55704e]/50 bg-[#e6efe3] px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.16em] text-[#3a5235]">
              My Counter · Academic Evidence Map
            </p>
            <h1 className="mt-1.5 text-[#322118]">Skills & Milestones</h1>
            <p className="mt-1.5 max-w-3xl text-base leading-6 text-[#4a3226]">
              See every skill you’ve built so far — combining verified GUC courses and plans with your own projects and experiences (grades are never shown). Open your Milestones & Gaps ticket to see what to work on next.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTicket}
            className="border-2 border-[#5b3d2e] bg-[#c96436] px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:-translate-y-0.5 hover:bg-[#b5552b]"
          >
            Open Milestones & Gaps ↗
          </button>
        </header>

        <div className="relative mt-5 flex min-h-[600px] flex-1 flex-col justify-center overflow-hidden border-[3px] border-[#2c201b] bg-[#f8f2e6] shadow-[6px_6px_0_#6d4432]">
          <img aria-hidden="true" src={baristaPrepCounter} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />

          {/* Wall note board positioned strictly on the open cream wall above the counter */}
          <div className="relative z-10 mx-auto flex w-[64%] flex-col items-center pt-[10%] pb-[18%]">
            {loading ? (
              <div className="h-56 w-full animate-pulse bg-[#fffaf0]/75" />
            ) : academicEvidence.length === 0 ? (
              <div className="w-full border-2 border-dashed border-[#8b5e43] bg-[#fff8ea]/95 p-6 text-center text-sm text-stone-700 shadow-[2px_4px_10px_rgba(68,42,26,0.15)]">
                No mapped academic evidence yet. A coordinator can connect relevant courses and milestones to GUC Futures competencies.
              </div>
            ) : (
              <>
                <div className="w-full overflow-hidden">
                  <div
                    className="flex transition-transform duration-300 ease-out"
                    style={{ transform: `translateX(-${safePage * 100}%)` }}
                  >
                    {pages.map((chunk, chunkIdx) => (
                      <div
                        key={`evidence-page-${chunkIdx}`}
                        className="grid w-full shrink-0 grid-cols-1 gap-x-4 gap-y-5 px-2 pt-3 pb-3 sm:grid-cols-2 lg:grid-cols-3"
                      >
                        {chunk.map((item, slotIdx) => {
                          const style = PINNED_PAPER_STYLES[slotIdx % PINNED_PAPER_STYLES.length];
                          return (
                            <article
                              key={item.competencyKey}
                              className={`relative flex min-h-[128px] flex-col border border-[#d4bfa0] px-3.5 pb-3 pt-4 shadow-[2px_5px_10px_rgba(68,42,26,0.18),0_1px_2px_rgba(68,42,26,0.12)] transition duration-200 hover:z-10 hover:rotate-0 hover:-translate-y-0.5 ${style.paper} ${style.tilt}`}
                            >
                              {/* Pushpin tack at top center */}
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -top-2 left-1/2 flex h-3.5 w-3.5 -translate-x-1/2 items-start justify-start border shadow-[0_2px_3px_rgba(44,28,18,0.45)] ${style.pin}`}
                                style={{ borderRadius: '9999px' }}
                              >
                                <span
                                  className="ml-0.5 mt-0.5 h-1 w-1 bg-white/75"
                                  style={{ borderRadius: '9999px' }}
                                />
                              </span>

                              {/* Subtle folded paper corner */}
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-l border-t border-[#d4bfa0]/80 bg-[#ede0c8]/80"
                              />

                              <h2 className="border-b border-dashed border-[#c9b496] pb-1 text-[1.75rem] leading-tight font-bold text-[#465b41]">
                                {readableKey(item.competencyKey)}
                              </h2>
                              <ul className="mt-2.5 space-y-2 text-[15px] leading-snug text-[#3d281e] sm:text-base">
                                {item.sources.slice(0, 3).map((source, index) => {
                                  const badge = evidenceSourceBadge(source.kind);
                                  return (
                                    <li key={`${source.kind}-${index}`}>
                                      <span className={`mr-2 inline-block border px-2 py-0.5 text-xs font-bold ${badge.className}`}>
                                        {badge.label}
                                      </span>
                                      <span>{source.label}</span>
                                    </li>
                                  );
                                })}
                                {item.sources.length > 3 && (
                                  <li className="text-sm font-semibold italic text-[#7c513b]">
                                    +{item.sources.length - 3} more recorded
                                  </li>
                                )}
                              </ul>
                            </article>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Slide dots + subtle arrows underneath */}
                {pageCount > 1 && (
                  <div
                    className="mt-2 inline-flex items-center gap-2.5 border border-[#c9b496] bg-[#fffaf0]/92 px-3 py-1.5 shadow-[0_2px_8px_rgba(68,42,26,0.16)]"
                    role="tablist"
                    aria-label="Pinned evidence note pages"
                  >
                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.max(0, current - 1))}
                      disabled={safePage === 0}
                      aria-label="Previous 6 pinned notes"
                      className="inline-flex h-6 w-6 items-center justify-center border border-[#c9b496] bg-[#f8efe0] text-[#5b3d2e] transition hover:bg-[#c96436] hover:text-[#fffaf0] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    <div className="flex items-center gap-2">
                      {pages.map((_, idx) => {
                        const isActive = idx === safePage;
                        return (
                          <button
                            key={`prep-dot-${idx}`}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`Show pinned notes page ${idx + 1} of ${pageCount}`}
                            onClick={() => setPage(idx)}
                            className={`gf-slide-dot h-2.5 cursor-pointer transition-all duration-200 ${
                              isActive
                                ? 'w-7 bg-[#c96436] shadow-[0_0_0_2px_rgba(124,81,59,0.28)]'
                                : 'w-2.5 bg-[#8b5e43]/40 hover:bg-[#8b5e43]/75'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                      disabled={safePage === pageCount - 1}
                      aria-label="Next 6 pinned notes"
                      className="inline-flex h-6 w-6 items-center justify-center border border-[#c9b496] bg-[#f8efe0] text-[#5b3d2e] transition hover:bg-[#c96436] hover:text-[#fffaf0] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const USUAL_ORDER_RULED_PAPER = {
  backgroundColor: '#fae8c8',
  backgroundImage:
    'repeating-linear-gradient(to bottom, transparent 0px, transparent 50px, rgba(168, 128, 78, 0.42) 50px, rgba(168, 128, 78, 0.42) 52px)',
  backgroundSize: '100% 52px',
};

function UsualOrder({ preferences, setPreferences, onSave, onBack }) {
  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-4 py-4 sm:px-8 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-6xl flex-col">
        <button
          type="button"
          onClick={onBack}
          className="self-start border-2 border-[#5b3d2e] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
        >
          ← Café menu
        </button>

        <form
          id="guc-futures-preferences"
          onSubmit={onSave}
          className="relative mt-4 flex min-h-[640px] flex-1 items-center justify-center overflow-hidden border-[3px] border-[#5b3d2e] px-4 py-6 shadow-[6px_6px_0_#7c513b] sm:px-10"
        >
          <img aria-hidden="true" src={serviceTicket} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />

          {/* Exact 52px ruled notepad sheet so every heading, label, input & control sits cleanly on a paper line */}
          <div
            style={USUAL_ORDER_RULED_PAPER}
            className="relative z-10 w-full max-w-4xl border-2 border-[#c9b08a] px-6 py-[52px] text-[#322118] shadow-[0_6px_18px_rgba(68,42,26,0.18)] sm:px-12"
          >
            {/* Line 1: Eyebrow */}
            <p className="flex h-[52px] items-end pb-1.5 text-sm font-bold uppercase tracking-[0.18em] text-[#b5552b]">
              Private career preferences
            </p>

            {/* Line 2: Title */}
            <div className="flex h-[52px] items-end pb-1">
              <h1 className="m-0 flex items-center gap-2.5 leading-none text-[#322118]">
                <Coffee size={28} className="shrink-0 text-[#c96436]" /> Your usual order
              </h1>
            </div>

            {/* Line 3 (or 3-4 if wrapped): Subtitle locked to 52px line-height */}
            <p className="min-h-[52px] text-base leading-[52px] text-[#543b2e] sm:text-lg">
              Private career choices (never visible to other students). They guide matching and workload checks without affecting official eligibility.
            </p>

            {/* Row 1 of fields (2 lines = 104px) */}
            <div className="grid gap-x-8 sm:grid-cols-2">
              <label className="flex flex-col">
                <span className="flex h-[52px] items-end pb-1.5 text-lg font-bold text-[#322118]">
                  Favourite fields <span className="ml-1.5 text-base font-normal text-[#7c513b]">(comma-separated)</span>
                </span>
                <span className="flex h-[52px] items-center">
                  <input
                    value={preferences.industries}
                    onChange={(event) => setPreferences((current) => ({ ...current, industries: event.target.value }))}
                    className="h-[42px] w-full px-3 text-base font-normal text-[#322118]"
                    placeholder="e.g. FinTech, AI"
                  />
                </span>
              </label>

              <label className="flex flex-col">
                <span className="flex h-[52px] items-end pb-1.5 text-lg font-bold text-[#322118]">
                  Places to explore <span className="ml-1.5 text-base font-normal text-[#7c513b]">(comma-separated)</span>
                </span>
                <span className="flex h-[52px] items-center">
                  <input
                    value={preferences.locations}
                    onChange={(event) => setPreferences((current) => ({ ...current, locations: event.target.value }))}
                    className="h-[42px] w-full px-3 text-base font-normal text-[#322118]"
                    placeholder="e.g. Egypt, Germany"
                  />
                </span>
              </label>
            </div>

            {/* Row 2 of fields (2 lines = 104px) */}
            <div className="grid gap-x-8 sm:grid-cols-2">
              <label className="flex flex-col">
                <span className="flex h-[52px] items-end pb-1.5 text-lg font-bold text-[#322118]">
                  Preferred work mode
                </span>
                <span className="flex h-[52px] items-center">
                  <select
                    value={preferences.workMode}
                    onChange={(event) => setPreferences((current) => ({ ...current, workMode: event.target.value }))}
                    className="h-[42px] w-full px-3 text-base font-normal text-[#322118]"
                  >
                    <option value="">No preference</option>
                    <option value="ON_SITE">On site</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="REMOTE">Remote</option>
                    <option value="FLEXIBLE">Flexible</option>
                  </select>
                </span>
              </label>

              <label className="flex flex-col">
                <span className="flex h-[52px] items-end pb-1.5 text-lg font-bold text-[#322118]">
                  Sustainable hours / week
                </span>
                <span className="flex h-[52px] items-center">
                  <input
                    type="number"
                    min="0"
                    max="80"
                    value={preferences.sustainableWeeklyHours}
                    onChange={(event) => setPreferences((current) => ({ ...current, sustainableWeeklyHours: event.target.value }))}
                    className="h-[42px] w-full px-3 text-base font-normal text-[#322118]"
                  />
                </span>
              </label>
            </div>

            {/* Postgraduate checkbox (1 line = 52px) */}
            <label className="flex h-[52px] cursor-pointer items-end gap-2.5 pb-2 text-lg font-bold text-[#322118]">
              <input
                type="checkbox"
                checked={preferences.postgraduateInterest}
                onChange={(event) => setPreferences((current) => ({ ...current, postgraduateInterest: event.target.checked }))}
                className="mb-1 h-4 w-4"
              />
              I am considering postgraduate study
            </label>

            {/* Save button aligned cleanly on next line (1 line = 52px) */}
            <div className="flex h-[52px] items-center">
              <button className="h-[42px] border-2 border-[#3f523a] bg-[#5d7357] px-6 text-base font-bold text-[#fffaf0] shadow-[3px_3px_0_#3f523a] transition hover:bg-[#4e6349]">
                Save my order
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

const emptyEvidenceForm = { type: 'PROJECT', title: '', completedOn: '', sourceUrl: '', competencyKeys: '' };

export default function GucFuturesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [pathways, setPathways] = useState([]);
  const [pathwayGuidance, setPathwayGuidance] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [postgradRoutes, setPostgradRoutes] = useState(null);
  const [scadGuide, setScadGuide] = useState(null);
  const [evidence, setEvidence] = useState([]);
  const [academicEvidence, setAcademicEvidence] = useState([]);
  const [preferences, setPreferences] = useState({ industries: '', locations: '', workMode: '', postgraduateInterest: false, sustainableWeeklyHours: '' });
  const [savedPathwayIds, setSavedPathwayIds] = useState(new Set());
  const [sharingByPathwayId, setSharingByPathwayId] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [trackingId, setTrackingId] = useState(null);
  const [showEvidenceForm, setShowEvidenceForm] = useState(false);
  const [editingEvidenceId, setEditingEvidenceId] = useState(null);
  const [evidenceSubmitting, setEvidenceSubmitting] = useState(false);
  const [evidenceForm, setEvidenceForm] = useState(emptyEvidenceForm);
  const [error, setError] = useState('');
  const [showSimulator, setShowSimulator] = useState(false);
  const [showPreparationTicket, setShowPreparationTicket] = useState(false);
  const onboardingKey = `guc-futures-hot-chocolate-v1:${user?.id ?? user?._id ?? user?.gucEmail ?? user?.email ?? 'student'}`;
  const [showOnboarding, setShowOnboarding] = useState(() => window.localStorage.getItem(onboardingKey) !== 'complete');

  function applyProfile(profileData) {
    setSavedPathwayIds(new Set(profileData?.savedPathwayIds ?? []));
    setSharingByPathwayId(new Map((profileData?.pathwaySharing ?? []).map((item) => [item.pathwayId, item])));
    const storedPreferences = profileData?.preferences ?? {};
    setPreferences({
      industries: (storedPreferences.industries ?? []).join(', '),
      locations: (storedPreferences.locations ?? []).join(', '),
      workMode: storedPreferences.workMode ?? '',
      postgraduateInterest: Boolean(storedPreferences.postgraduateInterest),
      sustainableWeeklyHours: storedPreferences.sustainableWeeklyHours ?? '',
    });
  }

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/guc-futures/pathways'),
      api.get('/guc-futures/me'),
      api.get('/guc-futures/opportunities'),
      api.get('/guc-futures/me/evidence'),
      api.get('/guc-futures/me/evidence-map'),
      api.get('/guc-futures/me/pathway-guidance'),
      api.get('/guc-futures/me/postgraduate-routes'),
      api.get('/guc-futures/me/scad-guide'),
    ])
      .then(([pathwaysRes, profileRes, oppRes, evidenceRes, evidenceMapRes, guidanceRes, postgradRes, scadRes]) => {
        if (!mounted) return;
        setPathways(pathwaysRes.data?.data ?? []);
        applyProfile(profileRes.data?.data ?? {});
        setOpportunities(oppRes.data?.data ?? []);
        setEvidence(evidenceRes.data?.data ?? []);
        setAcademicEvidence(evidenceMapRes.data?.data ?? []);
        setPathwayGuidance(guidanceRes.data?.data ?? []);
        setPostgradRoutes(postgradRes.data?.data ?? null);
        setScadGuide(scadRes.data?.data ?? null);
      })
      .catch(() => mounted && setError('GUC Futures is unavailable right now. Please try again.'))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  async function refreshDerivedViews() {
    try {
      const [oppRes, evidenceMapRes, guidanceRes, postgradRes] = await Promise.all([
        api.get('/guc-futures/opportunities'),
        api.get('/guc-futures/me/evidence-map'),
        api.get('/guc-futures/me/pathway-guidance'),
        api.get('/guc-futures/me/postgraduate-routes'),
      ]);
      setOpportunities(oppRes.data?.data ?? []);
      setAcademicEvidence(evidenceMapRes.data?.data ?? []);
      setPathwayGuidance(guidanceRes.data?.data ?? []);
      setPostgradRoutes(postgradRes.data?.data ?? null);
    } catch {
      // Keep current state if background refresh fails.
    }
  }

  async function toggleSaved(pathwayId) {
    const wasSaved = savedPathwayIds.has(pathwayId);
    setSavingId(pathwayId);
    setError('');
    try {
      const response = await api.put('/guc-futures/me/pathways', { pathwayId, saved: !wasSaved });
      applyProfile(response.data?.data ?? {});
      await refreshDerivedViews();
      return true;
    } catch {
      setError('Your saved pathways could not be updated. Please try again.');
      return false;
    } finally {
      setSavingId(null);
    }
  }

  async function updateAdvisorSharing(pathwayId, payload) {
    setError('');
    try {
      const response = await api.patch(`/guc-futures/me/pathways/${pathwayId}/sharing`, payload);
      applyProfile(response.data?.data ?? {});
    } catch {
      setError('Your advisor sharing setting could not be updated. Please try again.');
    }
  }

  async function trackOpportunity(opportunity, selectedStatus) {
    setTrackingId(opportunity.id);
    setError('');
    try {
      const nextStatus = selectedStatus ?? (opportunity.trackingStatus ? 'PREPARING' : 'INTERESTED');
      await api.put('/guc-futures/me/opportunity-tracking', { opportunityId: opportunity.id, status: nextStatus });
      setOpportunities((items) => items.map((item) => item.id === opportunity.id ? { ...item, trackingStatus: nextStatus } : item));
    } catch {
      setError('This opportunity could not be saved to your tracker.');
    } finally {
      setTrackingId(null);
    }
  }

  async function saveEvidencePayload(payload, editId = null) {
    setEvidenceSubmitting(true);
    setError('');
    try {
      const body = {
        type: payload.type,
        title: payload.title,
        completedOn: payload.completedOn || null,
        sourceUrl: payload.sourceUrl || null,
        competencyKeys: (payload.competencyKeys ?? '').split(',').map((key) => key.trim()).filter(Boolean),
      };
      if (editId) {
        const response = await api.patch(`/guc-futures/me/evidence/${editId}`, body);
        setEvidence((items) => items.map((item) => (item.id === editId ? response.data.data : item)));
      } else {
        const response = await api.post('/guc-futures/me/evidence', body);
        setEvidence((items) => [response.data.data, ...items]);
      }
      await refreshDerivedViews();
      return true;
    } catch {
      setError('Your evidence could not be saved. Check the details and try again.');
      return false;
    } finally {
      setEvidenceSubmitting(false);
    }
  }

  async function submitEvidence(event) {
    event.preventDefault();
    const saved = await saveEvidencePayload(evidenceForm, editingEvidenceId);
    if (saved) {
      setEvidenceForm(emptyEvidenceForm);
      setEditingEvidenceId(null);
      setShowEvidenceForm(false);
    }
  }

  function openEditEvidence(item) {
    setEditingEvidenceId(item.id);
    setEvidenceForm({
      type: item.type,
      title: item.title,
      completedOn: item.completedOn ? new Date(item.completedOn).toISOString().slice(0, 10) : '',
      sourceUrl: item.sourceUrl ?? '',
      competencyKeys: (item.competencyKeys ?? []).join(', '),
    });
    setShowEvidenceForm(true);
  }

  async function retireEvidence(evidenceId) {
    setEvidenceSubmitting(true);
    setError('');
    try {
      await api.patch(`/guc-futures/me/evidence/${evidenceId}`, { retired: true });
      setEvidence((items) => items.filter((item) => item.id !== evidenceId));
      await refreshDerivedViews();
    } catch {
      setError('This evidence could not be removed from your shelf.');
    } finally {
      setEvidenceSubmitting(false);
    }
  }

  async function savePreferences(event) {
    event.preventDefault();
    setError('');
    try {
      await api.put('/guc-futures/me/preferences', {
        industries: preferences.industries.split(',').map((item) => item.trim()).filter(Boolean),
        locations: preferences.locations.split(',').map((item) => item.trim()).filter(Boolean),
        workMode: preferences.workMode || null,
        postgraduateInterest: preferences.postgraduateInterest,
        sustainableWeeklyHours: preferences.sustainableWeeklyHours === '' ? null : Number(preferences.sustainableWeeklyHours),
      });
      await refreshDerivedViews();
      return true;
    } catch {
      setError('Your GUC Futures preferences could not be saved.');
      return false;
    }
  }

  function finishOnboarding() {
    window.localStorage.setItem(onboardingKey, 'complete');
    setShowOnboarding(false);
  }

  const savedPathways = useMemo(() => pathways.filter((p) => savedPathwayIds.has(p.id)), [pathways, savedPathwayIds]);
  const caféView = location.pathname.split('/').filter(Boolean).at(-1);
  const hub = location.pathname === '/student/guc-futures';

  if (showOnboarding) {
    return (
      <FutureHotChocolateOnboarding
        onComplete={finishOnboarding}
        preferences={preferences}
        setPreferences={setPreferences}
        onSavePreferences={savePreferences}
        onAddEvidence={(payload) => saveEvidencePayload(payload, null)}
        evidenceSubmitting={evidenceSubmitting}
        academicEvidence={academicEvidence}
        pathways={pathways}
        savedPathwayIds={savedPathwayIds}
        savingPathwayId={savingId}
        onTogglePathway={toggleSaved}
      />
    );
  }

  const errorBanner = error ? <p role="alert" className="mx-auto mt-3 max-w-5xl border-2 border-rose-700 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800">{error}</p> : null;

  if (caféView === 'menu') {
    return (
      <>
        {errorBanner}
        <CafeChalkMenuBoard
          opportunities={opportunities}
          pathways={pathways}
          academicEvidence={academicEvidence}
          evidence={evidence}
          onNavigate={(to) => navigate(to)}
        />
      </>
    );
  }

  if (hub || !['pathways', 'opportunities', 'scad', 'postgrad', 'shelf', 'counter', 'order'].includes(caféView)) {
    return (
      <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] w-full">
        {errorBanner}
        <div className="relative isolate min-h-[560px] overflow-hidden border-y-[3px] border-[#2c201b] shadow-[0_7px_0_#6d4432]">
          <img src={cafeStorefront} alt="GUC Futures Café storefront" className="gf-pixel-art absolute inset-0 h-full w-full object-cover" />

          {/* Centered Wooden Signboard Title */}
          <div className="pointer-events-none absolute left-[28%] right-[25%] top-[4.8%] flex h-[13.5%] flex-col items-center justify-center gap-1 px-4 text-center">
            <h1
              className="m-0 tracking-[0.12em] text-[#fce0aa] [text-shadow:2px_2px_0_#2b1810]"
              style={{ fontSize: 'clamp(1.75rem, min(3.6vw, 6.2vh), 3.4rem)', lineHeight: 0.95 }}
            >
              GUC FUTURES CAFÉ
            </h1>
            <p
              className="m-0 font-bold tracking-[0.16em] text-[#f8dfb5] uppercase [text-shadow:1px_1px_0_#2b1810]"
              style={{ fontSize: 'clamp(0.75rem, min(1.15vw, 2.05vh), 1.15rem)', lineHeight: 1.1 }}
            >
              Explore what your learning can lead to
            </p>
          </div>

          {/* Centered Hanging Door Sign on the Glass Door */}
          <button
            type="button"
            onClick={() => navigate('/student/guc-futures/menu')}
            aria-label="Open GUC Futures Café"
            className="gf-door-sign group absolute left-[51.7%] top-[47%] flex -translate-x-1/2 flex-col items-center focus:outline-none"
          >
            {/* Brass nail + hanging twine */}
            <span aria-hidden="true" className="h-2 w-2 border border-[#2c201b] bg-[#f5cf7b] shadow-[0_1px_2px_rgba(0,0,0,0.6)]" style={{ borderRadius: '9999px' }} />
            <svg viewBox="0 0 64 16" aria-hidden="true" className="-mt-0.5 h-3.5 w-14 text-[#f7dfb3] drop-shadow-[0_1px_1px_rgba(44,32,27,0.85)]">
              <path d="M32 1 L8 15 M32 1 L56 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            {/* Wooden Hanging Plaque */}
            <span className="block border-[3px] border-[#2c201b] bg-[#c9532b] px-4 py-1.5 text-center shadow-[0_5px_0_#2c201b,0_10px_18px_rgba(20,12,8,0.45)] ring-1 ring-inset ring-[#f7dfb3]/50 transition group-hover:bg-[#d85f31] sm:px-6 sm:py-2">
              <span className="block text-[10px] font-bold tracking-[0.22em] text-[#ffe39c] uppercase sm:text-xs">
                Welcome
              </span>
              <span className="gf-chalk-heading block text-2xl leading-none tracking-[0.14em] text-[#fff8ea] [text-shadow:2px_2px_0_#3a1d12] sm:text-4xl">
                OPEN
              </span>
            </span>
          </button>
        </div>
      </section>
    );
  }

  if (caféView === 'pathways') {
    return (
      <>
        {errorBanner}
        <PathwayCarousel
          pathways={pathways}
          pathwayGuidance={pathwayGuidance}
          loading={loading}
          evidenceKeys={new Set(academicEvidence.map((item) => item.competencyKey))}
          savedPathwayIds={savedPathwayIds}
          savingId={savingId}
          isAdvising={user?.role === 'ADVISING_STUDENT'}
          sharingByPathwayId={sharingByPathwayId}
          onSave={toggleSaved}
          onShare={updateAdvisorSharing}
          onOpenSimulator={() => setShowSimulator(true)}
          onBack={() => navigate('/student/guc-futures/menu')}
        />
        {showSimulator && <FutureSimulatorModal savedPathways={savedPathways} onClose={() => setShowSimulator(false)} />}
      </>
    );
  }

  if (caféView === 'opportunities') {
    const searchParams = new URLSearchParams(location.search);
    const initialCategory = searchParams.get('cat');
    const initialEligibility = searchParams.get('view');
    return (
      <>
        {errorBanner}
        <OpportunitiesCarousel
          key={`${initialCategory ?? ''}|${initialEligibility ?? ''}`}
          opportunities={opportunities}
          loading={loading}
          trackingId={trackingId}
          onTrack={trackOpportunity}
          onOpenScadGuide={() => navigate('/student/guc-futures/scad')}
          onOpenPostgrad={() => navigate('/student/guc-futures/postgrad')}
          onBack={() => navigate('/student/guc-futures/menu')}
          initialCategory={initialCategory}
          initialEligibility={initialEligibility}
        />
      </>
    );
  }

  if (caféView === 'scad') {
    return (
      <>
        {errorBanner}
        <ScadGuideView
          data={scadGuide}
          loading={loading}
          onOpenOpportunities={() => navigate('/student/guc-futures/opportunities')}
          onBack={() => navigate('/student/guc-futures/menu')}
        />
      </>
    );
  }

  if (caféView === 'postgrad') {
    return (
      <>
        {errorBanner}
        <PostgraduateRoutesView
          data={postgradRoutes}
          loading={loading}
          onBack={() => navigate('/student/guc-futures/menu')}
        />
      </>
    );
  }

  if (caféView === 'shelf') {
    return (
      <>
        {errorBanner}
        <EvidenceShelf
          evidence={evidence}
          loading={loading}
          onOpenAdd={() => { setEditingEvidenceId(null); setEvidenceForm(emptyEvidenceForm); setShowEvidenceForm(true); }}
          onOpenEdit={openEditEvidence}
          onRetire={retireEvidence}
          onBack={() => navigate('/student/guc-futures/menu')}
          busy={evidenceSubmitting}
          showForm={showEvidenceForm}
          editingId={editingEvidenceId}
          form={evidenceForm}
          setForm={setEvidenceForm}
          onSubmit={submitEvidence}
          onCloseForm={() => { setShowEvidenceForm(false); setEditingEvidenceId(null); }}
        />
      </>
    );
  }

  if (caféView === 'counter') {
    return (
      <>
        {errorBanner}
        <PrepCounter
          loading={loading}
          academicEvidence={academicEvidence}
          onBack={() => navigate('/student/guc-futures/menu')}
          onOpenTicket={() => setShowPreparationTicket(true)}
        />
        {showPreparationTicket && (
          <PreparationTicket
            pathways={pathways}
            savedPathwayIds={savedPathwayIds}
            academicEvidence={academicEvidence}
            pathwayGuidance={pathwayGuidance}
            onClose={() => setShowPreparationTicket(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      {errorBanner}
      <UsualOrder
        preferences={preferences}
        setPreferences={setPreferences}
        onSave={savePreferences}
        onBack={() => navigate('/student/guc-futures/menu')}
      />
    </>
  );
}
