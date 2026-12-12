import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpFromLine, Bookmark, Briefcase, Check, ChevronLeft, ChevronRight, Coffee, Copy, ExternalLink, FlaskConical, Globe2, GraduationCap, Landmark, LoaderCircle, Mail, Pencil, Scale, Search, ShieldCheck, Wrench } from 'lucide-react';
import api from '../lib/api.js';
import { useAuth } from '../context/useAuth.js';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import FutureHotChocolateOnboarding from '../features/guc-futures/FutureHotChocolateOnboarding.jsx';
import { FutureRecipeCard } from '../features/guc-futures/FutureRecipeCard.jsx';
import { FutureSimulatorModal, PostgraduateRoutesView } from '../features/guc-futures/FutureStudentModals.jsx';
import { ScadGuideView } from '../features/guc-futures/ScadGuideView.jsx';
import { CafeChalkMenuBoard } from '../features/guc-futures/CafeChalkMenuBoard.jsx';
import { GfCheckbox } from '../features/guc-futures/GfCheckbox.jsx';
import { PathwayCafeTable, PathwayCafeTableSkeleton } from '../features/guc-futures/PathwayCafeTable.jsx';
import { PATHWAY_TABLE_CATEGORIES } from '../features/guc-futures/pathwayCategories.js';
import { evidenceSourceBadge } from '../features/guc-futures/evidenceBadges.js';
import opportunityChalkboard from '../assets/guc-futures/opportunity-chalkboard.png';
import baristaPrepCounter from '../assets/guc-futures/barista-prep-counter.png';
import serviceTicket from '../assets/guc-futures/service-ticket.png';
import pathwayCounter from '../assets/guc-futures/pathway-counter.png';
import pantryShelfPixel from '../assets/guc-futures/pantry-shelf-pixel.png';
import cafeStorefront from '../assets/guc-futures/cafe-storefront.jpg';
import classicMugImg from '../assets/guc-futures/finished-mug-v2.png';
import snowmanMugImg from '../assets/guc-futures/drinks/hot-chocolate-1.png';
import bearMugImg from '../assets/guc-futures/drinks/hot-chocolate-3.png';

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
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-3 sm:px-6">
          <h2 className="flex items-center gap-2 text-[#fffaf0]">
            <Coffee size={21} className="text-[#f2ca7e]" /> Your preparation ticket
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
          >
            Close ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-4 sm:p-5">
          {saved.length === 0 ? (
            <div className="border-2 border-dashed border-[#c9b496] bg-[#f8efe0] p-6 text-center">
              <p className="text-lg font-bold text-[#322118]">No saved pathways yet</p>
              <p className="gf-readable-font mt-1 text-sm text-[#5a4336]">
                Save a pathway to see milestones and next steps.
              </p>
            </div>
          ) : (
            <>
              {/* Pathway Selector Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e5d5bc] pb-3" role="tablist" aria-label="Saved pathways">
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
                      className={`inline-flex items-center gap-2 border-2 px-3.5 py-1.5 text-sm font-bold transition sm:text-base ${
                        isActive
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[3px_3px_0_#7c513b]'
                          : 'border-[#d6c2a5] bg-[#f6ecdc] text-[#543b2e] hover:border-[#8b5e43] hover:bg-[#efe1ca]'
                      }`}
                    >
                      <span>{pathway.title}</span>
                      <span
                        className={`px-1.5 py-0.5 text-xs font-bold ${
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
                <div className="mt-4 space-y-4">
                  {/* Overall Progress Bar */}
                  <div className="border-2 border-[#d6c2a5] bg-[#f8efe0] px-4 py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#322118]">{activePathway.title}</h3>
                      <span className="text-sm font-bold text-[#466141]">
                        {activeCovered.length}/{activeTotal} skills ready ({activePct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden border border-[#8b5e43]/40 bg-[#efe2cc]">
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
                        1. Milestone roadmap
                      </p>
                      <div className="mt-2 grid gap-3 md:grid-cols-3">
                        {milestones.map((m, idx) => {
                          const reached = m.status === 'REACHED';
                          return (
                            <div
                              key={m.stage}
                              className={`flex flex-col justify-between border-2 border-t-[4px] p-3 ${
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
                                    {reached ? '✓ Reached' : `Step ${idx + 1}`}
                                  </span>
                                  <span className="gf-readable-font text-xs font-medium text-[#6d5446]">{m.termHorizon}</span>
                                </div>
                                <p className="mt-2 text-base font-bold leading-snug text-[#322118]">
                                  {m.stage}
                                </p>
                                <p className="gf-readable-font mt-1 text-xs leading-5 text-[#4a3226]">
                                  {m.focus}
                                </p>
                              </div>
                              <p className="gf-readable-font mt-2.5 border-t border-dashed border-[#c9b496] pt-1.5 text-xs font-semibold text-[#5d7357]">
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
                      2. Next steps
                    </p>
                    {actions.length > 0 ? (
                      <ul className="gf-readable-font mt-2 space-y-2">
                        {actions.slice(0, 3).map((action, index) => (
                          <li
                            key={`${action.title}-${index}`}
                            className="flex items-start gap-2.5 border-2 border-[#e3c8a4] border-l-[4px] border-l-[#c96436] bg-[#fdf6ea] px-3.5 py-2.5"
                          >
                            <span
                              className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center bg-[#c96436] text-xs font-bold text-[#fffaf0]"
                              style={{ borderRadius: '9999px' }}
                            >
                              {index + 1}
                            </span>
                            <div className="text-sm leading-5">
                              <p className="font-semibold text-[#322118]">{action.title}</p>
                              <p className="mt-0.5 text-xs text-[#543b2e]">{action.reason}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="gf-readable-font mt-2 border-2 border-[#5d7357]/60 bg-[#ebf3e8] px-3.5 py-2.5 text-sm font-medium text-[#2f452b]">
                        ✓ All mapped skills for this pathway are documented.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          <p className="gf-readable-font mt-4 border-t border-dashed border-[#d6c2a5] pt-2.5 text-xs text-[#6d5446]">
            Private guide only — never alters your official graduation plan.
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
  const recommendedActions = guidance?.recommendedActions ?? [];
  const routesList = pathway.futureRoutes ?? [];
  const prepList = pathway.suggestedExperiences ?? [];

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
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-3 sm:px-6">
          <h2 className="text-[#fffaf0]">{pathway.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
          >
            Close ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {/* Plain-English Summary */}
          <p className="gf-readable-font text-sm leading-6 text-[#3d281e]">
            {pathway.summary}
          </p>

          {/* Skill Match Progress Card */}
          <section className="border-2 border-[#d6c2a5] bg-[#f8efe0] px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-bold uppercase tracking-wider text-[#5b3d2e]">
                Your skill match
              </h3>
              <span className="text-base font-bold text-[#466141]">
                {matched.length} of {total} skills ready ({matchPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden border border-[#8b5e43]/35 bg-[#efe2cc]">
              <div
                className="h-full bg-[#5d7357] transition-all duration-300"
                style={{ width: `${matchPct}%` }}
              />
            </div>
            <div className="gf-readable-font mt-2.5 flex flex-wrap gap-1.5">
              {pathway.competencyKeys.map((key) => {
                const hasIt = evidenceKeys.has(key);
                return (
                  <span
                    key={key}
                    className={`border px-2.5 py-0.5 text-xs font-semibold ${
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
            <div className="grid gap-3 md:grid-cols-2">
              {routesList.length > 0 && (
                <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#4e7a74] bg-[#fffdf7] px-3.5 py-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#3b605b]">
                    Where this can lead
                  </h3>
                  <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5 text-[#3d281e] marker:text-[#4e7a74]">
                    {routesList.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </section>
              )}

              {prepList.length > 0 && (
                <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#c96436] bg-[#fffdf7] px-3.5 py-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                    How to prepare
                  </h3>
                  <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5 text-[#3d281e] marker:text-[#c96436]">
                    {prepList.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Personalized Next Steps (only when gaps exist, top 3) */}
          {recommendedActions.length > 0 && (
            <section className="border-2 border-[#e3c8a4] border-l-[4px] border-l-[#c96436] bg-[#fdf6ea] px-3.5 py-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
                Your recommended next steps
              </h3>
              <ul className="gf-readable-font mt-1.5 space-y-1.5">
                {recommendedActions.slice(0, 3).map((action, index) => (
                  <li key={`${action.title}-${index}`} className="text-sm leading-5 text-[#3d281e]">
                    <span className="font-semibold text-[#322118]">{index + 1}. {action.title}</span>
                    {action.reason ? <span className="text-[#5a4336]"> — {action.reason}</span> : null}
                  </li>
                ))}
              </ul>
              <p className="gf-readable-font mt-2 text-xs text-[#6d5446]">
                Guidance only — does not determine official course eligibility.
              </p>
            </section>
          )}

          {/* Optional Advisor Sharing (when saved & advising student) */}
          {saved && isAdvising && (
            <section className="border-2 border-[#d6c2a5] bg-[#f5ebd9] px-3.5 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#466141]">
                Share with advisor (optional · read-only)
              </p>
              <label className="gf-readable-font mt-1.5 block text-xs font-medium text-[#3d281e]">
                Preparation goal
                <input
                  value={goalDraft}
                  onChange={(event) => setGoalDraft(event.target.value)}
                  maxLength={300}
                  placeholder="e.g. Build data portfolio before Sem 7"
                  className="mt-1 w-full px-3 py-1.5 text-sm font-normal"
                />
              </label>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onShare({ sharedWithAdvisor: true, preparationGoal: goalDraft })}
                  className="border-2 border-[#3f523a] bg-[#5d7357] px-3.5 py-1 text-sm font-bold text-[#fffaf0] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#4e6349]"
                >
                  {shared ? 'Update shared goal' : 'Share pathway & goal'}
                </button>
                {shared && (
                  <button
                    type="button"
                    onClick={() => onShare({ sharedWithAdvisor: false, preparationGoal: '' })}
                    className="border-2 border-[#b35450] bg-[#fffdf7] px-3.5 py-1 text-sm font-bold text-[#9c3e3a] transition hover:bg-[#b85c57] hover:text-[#fffaf0]"
                  >
                    Revoke access
                  </button>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Footer Bar so Save is always visible */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3 sm:px-6">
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
          <PathwayCafeTableSkeleton />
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
            key={JSON.stringify([selected.id, sharingByPathwayId.get(selected.id)])}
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

function capitalizeFirst(text) {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseRequirementsCard(raw) {
  const text = (raw ?? '').trim();
  if (!text) return { bullets: [], fee: '' };

  let mainPart = text;
  let fee = '';
  const priceMatch = text.match(/(?:^|\.\s+)(?:Price|Fee|Cost):\s*(.+)$/i);
  if (priceMatch) {
    fee = priceMatch[1].trim().replace(/\.$/, '');
    mainPart = text.slice(0, priceMatch.index).trim().replace(/\.$/, '');
  }

  const rawParts = mainPart.includes(';')
    ? mainPart.split(';').map((s) => s.trim()).filter(Boolean)
    : [mainPart];

  const bullets = rawParts.map((part) => capitalizeFirst(part.replace(/\.$/, '')));
  return { bullets, fee };
}

function parseHowToApplyCard(raw) {
  const text = (raw ?? '').trim();
  if (!text) return { email: '', subject: '', attachment: '', url: '', steps: [], note: '' };

  let body = text;
  let note = '';
  const noteMatch = body.match(/(?:^|\.\s+)Note:\s*(.+)$/i);
  if (noteMatch) {
    note = noteMatch[1].trim();
    if (/confirm 4-week extension for MET\/IET SCAD credit/i.test(note)) {
      note = 'Ask the company to confirm a 4-week extension if you want this to count toward MET/IET SCAD credit.';
    } else if (/does not count as a(?: valid)? SCAD internship|workshops do not count/i.test(note)) {
      note = 'Workshops do not count toward your SCAD internship requirement.';
    }
    body = body.slice(0, noteMatch.index).trim();
  }

  const emailMatch = body.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  const email = emailMatch ? emailMatch[1] : '';

  const subjectMatch = body.match(/Subject:\s*["“]([^"”]+)["”]/i);
  const subject = subjectMatch ? subjectMatch[1].trim() : '';

  let attachment = '';
  if (email) {
    if (/portfolio\s*(&|and)\s*CV/i.test(body)) attachment = 'your portfolio & CV';
    else if (/\bCV\b/i.test(body)) attachment = 'your CV';
  }

  const urlMatch = body.match(/(https?:\/\/[^\s)]+)/i);
  const url = urlMatch ? urlMatch[1].replace(/[.,;]+$/, '') : '';

  // Clean remaining prose into readable step(s) when not purely an email instruction
  let steps = [];
  if (!email) {
    let cleaned = body
      .replace(/\s*\(https?:\/\/[^\s)]+\)/gi, '')
      .replace(/\s+at\s+https?:\/\/[^\s)]+/gi, '')
      .trim();
    if (cleaned) {
      // Split multi-step workshop instructions cleanly into numbered steps
      const splitSteps = cleaned
        .split(/\.\s+(?=[A-Z])|,\s+then\s+|,\s+and\s+(?=(?:submit|hand in|complete|pay))/i)
        .map((s) => capitalizeFirst(s.trim().replace(/\.$/, '')))
        .filter(Boolean);
      steps = splitSteps;
    }
  }

  return { email, subject, attachment, url, steps, note };
}

function RequirementsFeesCard({ text }) {
  const { bullets, fee } = parseRequirementsCard(text);
  return (
    <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#4e7a74] bg-[#fffdf7] px-3.5 py-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-[#3b605b]">
        Requirements &amp; fees
      </h3>
      <div className="gf-readable-font mt-2 space-y-2 text-sm leading-5 text-[#3d281e]">
        {bullets.length > 1 ? (
          <ul className="list-disc space-y-1 pl-4 marker:text-[#4e7a74]">
            {bullets.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p>{bullets[0]}</p>
        )}
        {fee && (
          <div className="border-l-[3px] border-l-[#4e7a74] bg-[#e7f1ef]/75 px-2.5 py-1.5 text-xs leading-5 text-[#23413d]">
            <span className="font-bold uppercase tracking-wide text-[#3b605b]">Fee: </span>
            {fee}
          </div>
        )}
      </div>
    </section>
  );
}

function HowToApplyCard({ text }) {
  const [copiedKey, setCopiedKey] = useState('');
  const { email, subject, attachment, url, steps, note } = parseHowToApplyCard(text);

  async function copyText(key, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? '' : current)), 1600);
    } catch {
      setCopiedKey('');
    }
  }

  const mailtoHref = email
    ? `mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`
    : '';
  const isGoogleForm = /forms\.gle|docs\.google\.com\/forms/i.test(url);

  return (
    <section className="border-2 border-[#d6c2a5] border-t-[4px] border-t-[#c96436] bg-[#fffdf7] px-3.5 py-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-[#b5552b]">
        How to apply
      </h3>

      <div className="gf-readable-font mt-2 space-y-2 text-sm leading-5 text-[#3d281e]">
        {/* Online application link (when a form/portal URL is provided alongside or alone) */}
        {url && (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#d6c2a5] bg-[#fdf6ea] px-2.5 py-1.5">
            <span className="text-xs font-semibold text-[#543b2e]">
              {email ? 'Option 1 — Apply online' : isGoogleForm ? 'Online application form' : 'Apply online'}
            </span>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#b5552b] underline decoration-[#c96436]/60 underline-offset-2 hover:text-[#8f3f1b]"
            >
              {isGoogleForm ? 'Open form' : 'Open application page'} <ExternalLink size={12} />
            </a>
          </div>
        )}

        {/* Email application breakdown */}
        {email && (
          <div className="space-y-1.5 border border-[#e3d2b8] bg-[#fffaf0] p-2.5 text-xs">
            {url && (
              <p className="font-bold text-[#7c513b]">Option 2 — Apply by email</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="min-w-0">
                <span className="font-semibold text-[#6d5446]">Send {attachment ? `${attachment} ` : ''}to: </span>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1 break-all font-bold text-[#322118] underline decoration-[#c96436]/60 underline-offset-2 hover:text-[#b5552b]"
                >
                  <Mail size={12} className="shrink-0 text-[#c96436]" />
                  {email}
                </a>
              </div>
              <button
                type="button"
                onClick={() => copyText('email', email)}
                className="inline-flex shrink-0 items-center gap-1 border border-[#c9b496] bg-[#fffdf7] px-2 py-0.5 text-[11px] font-bold text-[#5b3d2e] transition hover:border-[#c96436] hover:bg-[#faeae2]"
              >
                {copiedKey === 'email' ? <Check size={11} /> : <Copy size={11} />}
                {copiedKey === 'email' ? 'Copied' : 'Copy'}
              </button>
            </div>

            {subject && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-dashed border-[#e3d2b8] pt-1.5">
                <div className="min-w-0">
                  <span className="font-semibold text-[#6d5446]">Email subject: </span>
                  <span className="font-semibold text-[#322118]">{subject}</span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('subject', subject)}
                  className="inline-flex shrink-0 items-center gap-1 border border-[#c9b496] bg-[#fffdf7] px-2 py-0.5 text-[11px] font-bold text-[#5b3d2e] transition hover:border-[#c96436] hover:bg-[#faeae2]"
                >
                  {copiedKey === 'subject' ? <Check size={11} /> : <Copy size={11} />}
                  {copiedKey === 'subject' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Regular / multi-step portal instructions */}
        {steps.length > 1 ? (
          <ol className="list-decimal space-y-1 pl-4 text-sm leading-5 marker:font-bold marker:text-[#c96436]">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : steps.length === 1 ? (
          <p>{steps[0]}.</p>
        ) : null}

        {/* Separated important note (e.g. SCAD duration or workshop notice) */}
        {note && (
          <div className="flex items-start gap-1.5 border-l-[3px] border-l-[#c48d32] bg-[#fdf3d9] px-2.5 py-1.5 text-xs leading-5 text-[#5e3d0b]">
            <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[#b57a1e]" />
            <span>
              <strong className="font-bold">Important: </strong>
              {note}
            </span>
          </div>
        )}
      </div>
    </section>
  );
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
    ? 'Heavy load / conflict'
    : wil?.status === 'COMPATIBLE'
      ? 'Fits your schedule'
      : 'Check weekly hours';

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
        <div className="border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-3 sm:px-6">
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
              className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
            >
              Close ×
            </button>
          </div>

          {/* Instant At-a-Glance Status Pills */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 border px-2 py-0.5 text-xs font-bold ${statusPillClass}`}>
              <ShieldCheck size={12} /> {statusLabel}
            </span>
            {hasScadCheck && (
              <span className="inline-flex items-center border border-[#3f573a] bg-[#fffaf0] px-2 py-0.5 text-xs font-bold text-[#283f23]">
                {scad.badge}
              </span>
            )}
            {wil?.status === 'OVERLOAD_OR_CONFLICT' && (
              <span className="inline-flex items-center gap-1 border border-[#94423f] bg-[#fae9e7] px-2 py-0.5 text-xs font-bold text-[#6e2421]">
                <AlertTriangle size={12} /> Heavy load
              </span>
            )}
          </div>
        </div>

        {/* Quick Facts Strip (Always Visible) */}
        <div className="grid grid-cols-2 gap-2 border-b-2 border-[#e3d2b8] bg-[#f8efe0] px-5 py-2.5 sm:grid-cols-4 sm:px-6">
          <div className="border-l-[3px] border-l-[#4e7a74] bg-[#fffdf7] px-2.5 py-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">Where</p>
            <p className="gf-readable-font mt-0.5 text-xs font-semibold leading-snug text-[#322118]">
              {locationText}
              {opportunity.workMode ? ` · ${friendlyLabel(opportunity.workMode)}` : ''}
            </p>
          </div>
          <div className="border-l-[3px] border-l-[#c96436] bg-[#fffdf7] px-2.5 py-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#b5552b]">Deadline</p>
            <p className="gf-readable-font mt-0.5 text-xs font-semibold leading-snug text-[#322118]">{deadlineText}</p>
          </div>
          <div className="border-l-[3px] border-l-[#5d7357] bg-[#fffdf7] px-2.5 py-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#466141]">Duration &amp; Pay</p>
            <p className="gf-readable-font mt-0.5 text-xs font-semibold leading-snug text-[#322118]">
              {durationText}{fundingText ? ` · ${fundingText}` : ''}
            </p>
          </div>
          <div className="border-l-[3px] border-l-[#8b5a3c] bg-[#fffdf7] px-2.5 py-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7c513b]">Time</p>
            <p className="gf-readable-font mt-0.5 text-xs font-semibold leading-snug text-[#322118]">
              {opportunity.estimatedWeeklyHours != null ? `~${opportunity.estimatedWeeklyHours} hrs/wk` : 'Check site'}
            </p>
          </div>
        </div>

        {/* Focused 2-Tab Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e3d2b8] bg-[#f5ebd9] px-5 py-2 sm:px-6" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={detailTab === 'OVERVIEW'}
            onClick={() => setDetailTab('OVERVIEW')}
            className={`border-2 px-3.5 py-1 text-sm font-bold transition ${
              detailTab === 'OVERVIEW'
                ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                : 'border-[#d6c2a5] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
            }`}
          >
            1. Overview &amp; Apply
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={detailTab === 'FIT'}
            onClick={() => setDetailTab('FIT')}
            className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1 text-sm font-bold transition ${
              detailTab === 'FIT'
                ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                : 'border-[#d6c2a5] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
            }`}
          >
            2. Eligibility &amp; Fit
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
        <div className="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {detailTab === 'OVERVIEW' ? (
            <>
              <p className="gf-readable-font text-sm leading-6 text-[#3d281e]">{opportunity.summary}</p>

              {/* Requirements & How to Apply side-by-side */}
              {(opportunity.entryExpectations || opportunity.applicationInstructions) && (
                <div className="grid gap-3 md:grid-cols-2">
                  {opportunity.entryExpectations && (
                    <RequirementsFeesCard text={opportunity.entryExpectations} />
                  )}
                  {opportunity.applicationInstructions && (
                    <HowToApplyCard text={opportunity.applicationInstructions} />
                  )}
                </div>
              )}

              {/* Why it matched */}
              {(opportunity.matchingReasons ?? []).length > 0 && (
                <section className="border-2 border-[#5d7357]/50 border-l-[4px] border-l-[#5d7357] bg-[#ebf3e8] px-3.5 py-2.5">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#2f452b]">
                    Why it matched you
                  </h3>
                  <ul className="gf-readable-font mt-1 list-disc space-y-0.5 pl-4 text-sm leading-5 text-[#2f452b]">
                    {opportunity.matchingReasons.map((reason) => <li key={reason}>{reason}</li>)}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <>
              {/* 1. Eligibility Check */}
              <section className={`border-2 border-l-[4px] px-3.5 py-3 ${statusBoxClass}`}>
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <ShieldCheck size={17} /> Eligibility: {statusLabel}
                </h3>
                {opportunity.eligibility?.reasons?.length ? (
                  <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5">
                    {opportunity.eligibility.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                  </ul>
                ) : (
                  <p className="gf-readable-font mt-1 text-sm leading-5">
                    Confirm details on the official provider page before applying.
                  </p>
                )}
                {needsConfirmation && (
                  <p className="gf-readable-font mt-2 border-t border-current/15 pt-1.5 text-xs font-medium">
                    Not a rejection — just confirm one detail on the official site.
                  </p>
                )}
              </section>

              {/* 2. SCAD Credit Check */}
              {hasScadCheck && (
                <section
                  className={`border-2 border-l-[4px] px-3.5 py-3 ${
                    scad.status === 'COUNTS'
                      ? 'border-[#5d7357] bg-[#ebf3e8] text-[#283f23]'
                      : scad.status === 'EXPERIENCE_ONLY'
                        ? 'border-[#4e7a74] bg-[#e7f1ef] text-[#23413d]'
                        : 'border-[#c48d32] bg-[#fdf4df] text-[#593a0c]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold">SCAD credit: {scad.badge}</h3>
                    {onOpenScadGuide && (
                      <button
                        type="button"
                        onClick={() => { onClose(); onOpenScadGuide(); }}
                        className="border-2 border-current bg-[#fffdf7]/85 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider transition hover:bg-[#fffdf7]"
                      >
                        SCAD Guide →
                      </button>
                    )}
                  </div>
                  {scad.notes?.length > 0 && (
                    <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5">
                      {scad.notes.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  )}
                </section>
              )}

              {/* 3. Timetable & Weekly Load Check */}
              {wil && (
                <section
                  className={`border-2 border-l-[4px] px-3.5 py-3 ${
                    wil.status === 'OVERLOAD_OR_CONFLICT'
                      ? 'border-[#b35450] bg-[#fae9e7] text-[#66221f]'
                      : wil.status === 'COMPATIBLE'
                        ? 'border-[#5d7357] bg-[#ebf3e8] text-[#283f23]'
                        : 'border-[#c48d32] bg-[#fdf4df] text-[#593a0c]'
                  }`}
                >
                  <h3 className="flex items-center gap-2 text-base font-bold">
                    <AlertTriangle size={16} /> Workload: {wilHeadline}
                  </h3>
                  {wil.notes?.length > 0 && (
                    <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5">
                      {wil.notes.map((note) => <li key={note}>{note}</li>)}
                    </ul>
                  )}
                  {wil.warnings?.length > 0 && (
                    <ul className="gf-readable-font mt-1.5 list-disc space-y-1 pl-4 text-sm font-semibold leading-5">
                      {wil.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                    </ul>
                  )}
                  <p className="gf-readable-font mt-2 border-t border-current/15 pt-1.5 text-xs opacity-85">
                    Advisory only — never alters your official schedule.
                  </p>
                </section>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer: Apply & Track Status Always Accessible */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3 sm:px-6">
          <a
            className="inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#c96436] px-4 py-1.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b]"
            href={opportunity.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open official source <ExternalLink size={15} />
          </a>

          <label className="inline-flex items-center gap-2 text-sm font-bold text-[#322118]">
            <span>Progress:</span>
            <select
              value={opportunity.trackingStatus ?? ''}
              onChange={(event) => onTrack(opportunity, event.target.value || null)}
              className="gf-readable-font px-2.5 py-1 text-sm font-normal"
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
    <section data-guc-futures-pixel className="min-h-[calc(100vh-4.5rem)] px-3 py-3 sm:px-6 sm:py-4">
      <div className="mx-auto flex min-h-[calc(100vh-6.5rem)] w-full max-w-[1540px] flex-col">
        {/* Clean Top Back Link Only */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
          >
            ← Café menu
          </button>
        </div>

        {/* Clean Title + Single Compact Filter Bar (No Button Sprawl) */}
        <header className="mt-2.5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="guc-futures-opportunities" className="text-[#322118]">
              Opportunities for you
            </h1>
            <p className="mt-0.5 text-base font-semibold text-[#543b2e]">
              Matched to your faculty, semester &amp; skills
              {ineligibleCount > 0 && eligibilityFilter === 'ELIGIBLE_FOR_ME'
                ? ` · ${ineligibleCount} ineligible hidden`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center">
              <span className="sr-only">Category</span>
              <select
                value={activeMeta.key}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Opportunity category"
                className="gf-readable-font py-1.5 pl-3 pr-8 text-sm font-semibold text-[#322118]"
              >
                {OPPORTUNITY_CATEGORIES.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label} ({countsByCategory[key] ?? 0})
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center">
              <span className="sr-only">Filter by eligibility</span>
              <select
                value={eligibilityFilter}
                onChange={(e) => setEligibilityFilter(e.target.value)}
                aria-label="Filter by eligibility"
                className="gf-readable-font py-1.5 pl-3 pr-8 text-sm font-semibold text-[#322118]"
              >
                <option value="ELIGIBLE_FOR_ME">Eligible for you ({eligibleForMeCount})</option>
                <option value="ELIGIBLE">Fully eligible ({fullyEligibleCount})</option>
                <option value="NEEDS_CONFIRMATION">Needs confirmation ({confirmableCount})</option>
                <option value="SAVED">Saved &amp; tracked ({savedCount})</option>
                <option value="NOT_ELIGIBLE">Hidden ineligible ({ineligibleCount})</option>
              </select>
            </label>

            <label className="relative inline-flex items-center">
              <Search size={15} className="pointer-events-none absolute left-3 text-[#6d5446]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, role, city..."
                aria-label="Search opportunities"
                className="gf-readable-font w-52 py-1.5 pl-8 pr-3 text-sm text-[#322118] placeholder:text-[#8b7361] sm:w-64"
              />
            </label>
          </div>
        </header>

        {/* Full-Viewport Hero Pixel Chalkboard */}
        {loading ? (
          <div className="mt-3 min-h-[540px] w-full flex-1 animate-pulse border-4 border-[#6d4432] bg-emerald-950/75" />
        ) : (
          <section
            style={CHALKBOARD_FRAME_STYLE}
            className="relative mt-3 flex min-h-[540px] flex-1 flex-col justify-center border-y-[44px] border-x-[68px] shadow-[0_10px_0_rgba(44,32,27,0.3)] sm:border-y-[66px] sm:border-x-[106px] lg:min-h-[590px]"
          >
            <div className="-mx-10 -my-3 flex flex-1 flex-col justify-between sm:-mx-14 sm:-my-4">
              {/* Chalkboard Header */}
              <div
                className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-dashed pb-3"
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
                    className="border-b-2 border-[#f7dfb3]/75 pb-0.5 text-base font-bold text-[#fff1d6] transition hover:border-[#f2ca7e] hover:text-[#f2ca7e]"
                  >
                    SCAD Credit Guide →
                  </button>
                )}
                {activeMeta.key === 'POSTGRAD' && onOpenPostgrad && (
                  <button
                    type="button"
                    onClick={onOpenPostgrad}
                    className="border-b-2 border-[#f7dfb3]/75 pb-0.5 text-base font-bold text-[#fff1d6] transition hover:border-[#f2ca7e] hover:text-[#f2ca7e]"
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
                                  <p className="gf-readable-font mt-2.5 line-clamp-2 text-sm leading-6 text-[#4a3226]">
                                    {opportunity.matchingReasons?.[0] ?? 'Matched to your recorded profile.'}
                                  </p>
                                  <p className="gf-readable-font mt-2 text-xs font-semibold text-[#6d5446] sm:text-[13px]">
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
                    <div className="mt-2 flex items-center justify-center gap-4">
                      <button
                        type="button"
                        onClick={() => setSlideFor(activeMeta.key, Math.max(0, safeSlide - 1))}
                        disabled={safeSlide === 0}
                        aria-label="Previous slide"
                        className="inline-flex h-8 w-8 items-center justify-center text-[#fff8ea] transition hover:text-[#f2ca7e] disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronLeft size={20} />
                      </button>

                      <span className="text-sm font-bold tracking-widest text-[#fff8ea]/90">
                        {safeSlide + 1} / {slideCount}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSlideFor(activeMeta.key, Math.min(slideCount - 1, safeSlide + 1))}
                        disabled={safeSlide === slideCount - 1}
                        aria-label="Next slide"
                        className="inline-flex h-8 w-8 items-center justify-center text-[#fff8ea] transition hover:text-[#f2ca7e] disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronRight size={20} />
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

const SHELF_TIER_LAYOUTS = [
  { key: 'top', top: '13.5%', height: '24.2%', paddingX: '15.2%' },
  { key: 'middle', top: '42.2%', height: '24.0%', paddingX: '8.5%' },
  { key: 'bottom', top: '70.4%', height: '23.8%', paddingX: '15.0%' },
];

function ShelfEvidenceCard({ item, busy, isJustPlaced, onOpenEdit, onRetire }) {
  const shortType = item.type === 'EXTERNAL_EXPERIENCE' ? 'EXPERIENCE' : item.type.replaceAll('_', ' ');
  const visibleKeys = (item.competencyKeys ?? []).slice(0, 2);
  const extraKeys = Math.max(0, (item.competencyKeys ?? []).length - visibleKeys.length);

  return (
    <article
      className={`group flex min-h-[82%] max-h-[94%] w-[32.5%] min-w-[205px] max-w-[335px] flex-col justify-between border-2 border-[#4a2e1d] border-b-[4px] border-b-[#362013] bg-[#fffaf0]/97 px-4 py-2.5 text-left shadow-[0_6px_12px_rgba(18,8,3,0.48),0_2px_0_rgba(32,16,8,0.55)] transition-transform duration-150 hover:-translate-y-1 lg:px-4 lg:py-3 ${
        isJustPlaced ? 'gf-card-just-placed ring-2 ring-[#f2ca7e]' : ''
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold uppercase tracking-wider text-[#4e6448] lg:text-[13px]">
            {shortType}
          </span>
          {item.completedOn && (
            <span className="shrink-0 text-xs font-semibold text-[#7c513b] lg:text-[13px]">
              {new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(item.completedOn))}
            </span>
          )}
        </div>
        <h3 className="mt-1 line-clamp-2 text-lg font-bold leading-tight text-[#2c1c12] lg:text-[1.25rem]">
          {item.title}
        </h3>
        {/^https?:\/\//i.test(item.sourceUrl ?? '') && (
          <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#466141] underline">
            <ExternalLink size={12} /> View source
          </a>
        )}
        {visibleKeys.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {visibleKeys.map((key) => (
              <span
                key={key}
                className="max-w-[145px] truncate border border-amber-700/45 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 lg:text-xs"
              >
                {key}
              </span>
            ))}
            {extraKeys > 0 && (
              <span className="border border-amber-700/35 bg-amber-50/85 px-1.5 py-0.5 text-[11px] font-bold text-amber-900 lg:text-xs">
                +{extraKeys}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-[#8b5e43]/40 pt-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onOpenEdit(item)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#466141] transition hover:text-[#2c4228] hover:underline lg:text-sm"
        >
          <Pencil size={13} /> Edit
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onRetire(item.id)}
          className="text-xs font-bold text-[#7c4832] transition hover:text-[#a8382c] hover:underline lg:text-sm"
        >
          Remove
        </button>
      </div>
    </article>
  );
}

function EvidenceShelf({
  evidence,
  loading,
  onOpenAdd,
  onOpenEdit,
  onRetire,
  onBack,
  busy,
  justSaved,
  justPlacedId,
  shelfNotice,
  showForm,
  editingId,
  form,
  setForm,
  onSubmit,
  onCloseForm,
}) {
  const PAGE_SIZE = 9;
  const [shelfPage, setShelfPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(evidence.length / PAGE_SIZE));
  const safePage = Math.min(shelfPage, pageCount - 1);
  const visibleItems = useMemo(
    () => evidence.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE),
    [evidence, safePage],
  );
  const shelfRows = useMemo(
    () => [visibleItems.slice(0, 3), visibleItems.slice(3, 6), visibleItems.slice(6, 9)],
    [visibleItems],
  );

  return (
    <section
      data-guc-futures-pixel
      data-gf-fullbleed="viewport"
      className="flex flex-col overflow-x-hidden px-3 py-2 sm:px-6 sm:py-2.5 md:h-[calc(100vh-70px)] md:overflow-hidden"
    >
      <div className="mx-auto flex w-full max-w-[1560px] flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <button
              type="button"
              onClick={onBack}
              className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
            >
              ← Café menu
            </button>
            <h1 className="!text-[2rem] leading-none text-[#322118] sm:!text-[2.35rem]">
              Your pantry shelf
            </h1>
            <p className="text-[16px] font-semibold leading-tight text-[#4a3226] sm:text-[17px]">
              Private projects, certifications &amp; experience — never shared with students or official records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {shelfNotice && (
              <span
                role="status"
                className="gf-shelf-btn-pop inline-flex items-center gap-1.5 border-2 border-[#3f523a] bg-[#e6f2e2] px-2.5 py-1 text-sm font-bold text-[#283f23] shadow-[2px_2px_0_#3f523a]"
              >
                <Check size={14} /> {shelfNotice}
              </span>
            )}
            {pageCount > 1 && (
              <div className="inline-flex items-center gap-1.5 border-2 border-[#5b3d2e] bg-[#fffaf0] px-2 py-0.5 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#8b5e43]">
                <button
                  type="button"
                  onClick={() => setShelfPage((current) => Math.max(0, current - 1))}
                  disabled={safePage === 0}
                  aria-label="Previous shelf page"
                  className="inline-flex h-6 w-6 items-center justify-center transition hover:text-[#b5552b] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="tracking-wider">{safePage + 1} / {pageCount}</span>
                <button
                  type="button"
                  onClick={() => setShelfPage((current) => Math.min(pageCount - 1, current + 1))}
                  disabled={safePage === pageCount - 1}
                  aria-label="Next shelf page"
                  className="inline-flex h-6 w-6 items-center justify-center transition hover:text-[#b5552b] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onOpenAdd}
              className="border-2 border-[#2c201b] bg-[#506047] px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:-translate-y-0.5 hover:bg-[#43523b] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              + Add evidence
            </button>
          </div>
        </header>

        {/* Full-Viewport Transparent Wooden Pantry Shelf (Fits Cleanly Without Scrolling) */}
        <div className="relative mt-2 flex flex-1 items-center justify-center">
          {/* Desktop / Tablet: True 2:1 Shelf Cabinet Scaled to Full Viewport Height */}
          <div
            style={{ width: 'min(100%, calc((100vh - 8.25rem) * 2))' }}
            className="relative mx-auto hidden max-w-[1620px] aspect-[2/1] md:block"
          >
            <img
              aria-hidden="true"
              src={pantryShelfPixel}
              alt=""
              className="pointer-events-none h-full w-full select-none object-contain drop-shadow-[0_14px_22px_rgba(38,22,14,0.34)]"
            />

            {loading ? (
              <div className="absolute inset-x-[16%] top-[44%] h-[20%] animate-pulse border-2 border-[#6d4432]/40 bg-[#fffaf0]/60" />
            ) : evidence.length === 0 ? (
              <div className="absolute inset-x-[18%] top-[42.2%] flex h-[24%] items-end justify-center pb-0.5">
                <div className="max-w-md border-2 border-[#4a2e1d] border-b-[4px] border-b-[#362013] bg-[#fffaf0]/96 px-5 py-3 text-center shadow-[0_6px_12px_rgba(18,8,3,0.45)]">
                  <p className="text-base font-bold text-[#322118]">Your shelf is ready for its first item</p>
                  <p className="mt-0.5 text-sm text-[#543b2e]">
                    Click <span className="font-bold text-[#466141]">+ Add evidence</span> to place a project, certification, or experience here.
                  </p>
                </div>
              </div>
            ) : (
              SHELF_TIER_LAYOUTS.map((tier, tierIdx) => (
                <div
                  key={tier.key}
                  style={{ top: tier.top, height: tier.height, paddingLeft: tier.paddingX, paddingRight: tier.paddingX }}
                  className="absolute inset-x-0 flex items-end justify-center gap-3.5 lg:gap-5"
                >
                  {shelfRows[tierIdx].map((item) => (
                    <ShelfEvidenceCard
                      key={item.id}
                      item={item}
                      busy={busy}
                      isJustPlaced={justPlacedId === item.id}
                      onOpenEdit={onOpenEdit}
                      onRetire={onRetire}
                    />
                  ))}
                </div>
              ))
            )}
          </div>

          {/* Mobile Compact Shelf Stack */}
          <div className="flex w-full flex-col gap-3 rounded-sm border-[3px] border-[#4a2e1d] bg-[#6e3e22]/95 p-4 shadow-[0_10px_18px_rgba(38,22,14,0.3)] md:hidden">
            {loading ? (
              <div className="h-32 animate-pulse bg-[#fffaf0]/60" />
            ) : evidence.length === 0 ? (
              <div className="border-2 border-[#4a2e1d] bg-[#fffaf0]/95 p-4 text-center text-sm text-[#4a3226]">
                Your shelf is ready for its first item. Tap <span className="font-bold">+ Add evidence</span> to place one here.
              </div>
            ) : (
              visibleItems.map((item) => (
                <div key={item.id} className="flex justify-center border-b-4 border-[#9e5b30] pb-2">
                  <ShelfEvidenceCard
                    item={item}
                    busy={busy}
                    isJustPlaced={justPlacedId === item.id}
                    onOpenEdit={onOpenEdit}
                    onRetire={onRetire}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4" onClick={onCloseForm}>
          <form onSubmit={onSubmit} onClick={(event) => event.stopPropagation()} className="w-full max-w-lg overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[7px_7px_0_#7c513b]">
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-3">
              <h2 className="text-[#fffaf0]">{editingId ? 'Edit private evidence' : 'Add private evidence'}</h2>
              <button
                type="button"
                onClick={onCloseForm}
                className="shrink-0 border-2 border-[#3f523a] bg-[#fffaf0] px-3 py-1 text-sm font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e]"
              >
                Close ×
              </button>
            </div>
            <div className="grid gap-3.5 p-5 sm:grid-cols-2">
              <label className="text-sm font-bold text-[#3d281e]">
                Type
                <select
                  value={form.type}
                  onChange={(e) => setForm((current) => ({ ...current, type: e.target.value }))}
                  className="gf-readable-font mt-1 w-full px-3 py-1.5 text-sm font-normal text-[#2c1c12]"
                >
                  <option value="PROJECT">Project</option>
                  <option value="CERTIFICATION">Certification</option>
                  <option value="EXTERNAL_EXPERIENCE">External experience</option>
                </select>
              </label>
              <label className="text-sm font-bold text-[#3d281e]">
                Title
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))}
                  className="gf-readable-font mt-1 w-full px-3 py-1.5 text-sm font-normal text-[#2c1c12]"
                  placeholder="e.g. ML Sales Forecast App"
                />
              </label>
              <label className="text-sm font-bold text-[#3d281e]">
                Completion date
                <input
                  type="date"
                  value={form.completedOn}
                  onChange={(e) => setForm((current) => ({ ...current, completedOn: e.target.value }))}
                  className="gf-readable-font mt-1 w-full px-3 py-1.5 text-sm font-normal text-[#2c1c12]"
                />
              </label>
              <label className="text-sm font-bold text-[#3d281e]">
                Source link
                <input
                  type="url"
                  value={form.sourceUrl}
                  onChange={(e) => setForm((current) => ({ ...current, sourceUrl: e.target.value }))}
                  className="gf-readable-font mt-1 w-full px-3 py-1.5 text-sm font-normal text-[#2c1c12]"
                  placeholder="https://..."
                />
              </label>
              <label className="text-sm font-bold text-[#3d281e] sm:col-span-2">
                Related competencies
                <input
                  value={form.competencyKeys}
                  onChange={(e) => setForm((current) => ({ ...current, competencyKeys: e.target.value }))}
                  className="gf-readable-font mt-1 w-full px-3 py-1.5 text-sm font-normal text-[#2c1c12]"
                  placeholder="e.g. DATA_ANALYSIS, WEB_DEVELOPMENT (optional)"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-3 border-t-2 border-[#d6c2a5] bg-[#f5ebd9] px-5 py-3">
              <button
                type="submit"
                disabled={busy || justSaved}
                className={`group inline-flex items-center gap-2 border-2 px-5 py-2 text-sm font-bold uppercase tracking-wider transition-all duration-150 ${
                  justSaved
                    ? 'gf-shelf-btn-pop border-[#334a2e] bg-[#f2ca7e] text-[#2c1c12] shadow-[2px_2px_0_#334a2e]'
                    : busy
                      ? 'translate-x-[2px] translate-y-[2px] border-[#3f523a] bg-[#465a42] text-[#fffaf0] shadow-none'
                      : 'border-[#334a2e] bg-[#5d7357] text-[#fffaf0] shadow-[3px_3px_0_#2f402a] hover:-translate-y-0.5 hover:bg-[#4e6349] hover:shadow-[4px_4px_0_#2f402a] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none'
                }`}
              >
                {justSaved ? (
                  <>
                    <Check size={16} />
                    {editingId ? 'Updated on shelf!' : 'Placed on shelf!'}
                  </>
                ) : busy ? (
                  <>
                    <LoaderCircle size={15} className="animate-spin" />
                    {editingId ? 'Updating shelf...' : 'Placing on shelf...'}
                  </>
                ) : (
                  <>
                    <ArrowUpFromLine size={15} className="transition-transform duration-150 group-hover:-translate-y-0.5" />
                    {editingId ? 'Update on shelf' : 'Place on shelf'}
                  </>
                )}
              </button>
            </div>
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
          <div><h1 className="text-[#322118]">Skills & Milestones</h1><p className="mt-0.5 text-base leading-6 text-[#4a3226] whitespace-nowrap overflow-hidden text-ellipsis">Combining verified GUC courses with your projects and experiences — grades are never shown.</p>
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
                No mapped evidence yet. A coordinator can connect relevant courses to pathway skills.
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

const MUG_IMAGES_MAP = {
  CLASSIC: classicMugImg,
  SNOWMAN: snowmanMugImg,
  BEAR: bearMugImg,
};

const RULED_PAPER_STYLE = {
  backgroundColor: '#fae8c8',
  backgroundImage:
    'repeating-linear-gradient(to bottom, transparent 0px, transparent 50px, rgba(168, 128, 78, 0.42) 50px, rgba(168, 128, 78, 0.42) 52px)',
  backgroundSize: '100% 52px',
  backgroundPosition: '0 26px',
};

function MyOrderAndMug({ mug, savingMug, mugNotice, onSaveMug, preferences, setPreferences, onSavePreferences, onBack }) {
  const [savedPrefs, setSavedPrefs] = useState(false);
  const [editingMug, setEditingMug] = useState(false);
  const [draftName, setDraftName] = useState(mug?.name ?? '');
  const [draftDesign, setDraftDesign] = useState(mug?.design ?? 'CLASSIC');

  const displayImage = MUG_IMAGES_MAP[mug?.design] ?? classicMugImg;
  const displayName  = mug?.name?.trim() || 'My future mug';
  const designs = [
    { id: 'CLASSIC', label: 'Classic cocoa' },
    { id: 'SNOWMAN', label: 'Snowman' },
    { id: 'BEAR',    label: 'Winter bear' },
  ];

  async function handleMugSave() {
    if (savingMug) return;
    if (await onSaveMug({ name: draftName.trim(), design: draftDesign })) setEditingMug(false);
  }

  async function handlePreferencesSubmit(event) {
    const ok = await onSavePreferences(event);
    if (ok) {
      setSavedPrefs(true);
      window.setTimeout(() => setSavedPrefs(false), 2000);
    }
  }

  return (
    <section data-guc-futures-pixel data-gf-fullbleed="scene" className="min-h-[calc(100vh-70px)] w-full">
      <form
        id="guc-futures-preferences"
        onSubmit={handlePreferencesSubmit}
        style={RULED_PAPER_STYLE}
        className="relative isolate flex w-full items-start justify-center overflow-clip border-y-[3px] border-[#2c201b] px-4 py-10 shadow-[0_7px_0_#6d4432] sm:px-10 sm:py-12"
      >
        <img aria-hidden="true" src={serviceTicket} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top" />

        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-3.5 z-20 border-2 border-[#5b3d2e] bg-[#fffaf0] px-3.5 py-1 text-sm font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf] sm:left-6 sm:top-4"
        >
          ← Café menu
        </button>

        {/* Two-column layout directly on the background — no inner card */}
        <div className="relative z-10 grid w-full max-w-[76rem] items-start md:w-4/5 md:grid-cols-2">

            {/* ── Left: Preferences — capped width so mug gets space ── */}
            <div className="min-w-0 px-6 pt-[86px] md:pt-[94px] md:pr-8 lg:pl-10">
              {/* Line 1 eyebrow — sits on line 1 (h=52px, starts at 26px offset) */}
              <p className="flex h-[52px] items-end pb-1.5 text-sm font-bold uppercase tracking-[0.18em] text-[#b5552b]">
                <span className="max-md:bg-[#fae8c8]">Private career preferences</span>
              </p>
              {/* Line 2 title */}
              <div className="flex h-[52px] items-end pb-1">
                <h1 className="m-0 flex items-center gap-2.5 leading-none text-[#322118]">
                  <Coffee size={28} className="shrink-0 text-[#c96436]" /> Your usual order
                </h1>
              </div>
              {/* Line 3 subtitle */}
              <p className="flex h-[52px] items-center text-base text-[#543b2e]">
                Private career choices (never visible to other students).
              </p>

              {/* Row 1: Favourite fields + Places to explore */}
              <div className="grid gap-x-6 sm:grid-cols-2">
                <label className="flex flex-col">
                  <span className="flex h-[52px] items-end pb-1.5 text-base font-bold text-[#322118]">
                    Favourite fields <span className="ml-1.5 text-sm font-normal text-[#7c513b]">(comma-separated)</span>
                  </span>
                  <span className="flex h-[52px] items-center">
                    <input
                      value={preferences.industries}
                      onChange={(e) => setPreferences((c) => ({ ...c, industries: e.target.value }))}
                      className="gf-readable-font h-[42px] w-full px-3 text-[14px] font-normal text-[#322118]"
                      placeholder="e.g. FinTech, AI"
                    />
                  </span>
                </label>
                <label className="flex flex-col">
                  <span className="flex h-[52px] items-end pb-1.5 text-base font-bold text-[#322118]">
                    Places to explore <span className="ml-1.5 text-sm font-normal text-[#7c513b]">(comma-separated)</span>
                  </span>
                  <span className="flex h-[52px] items-center">
                    <input
                      value={preferences.locations}
                      onChange={(e) => setPreferences((c) => ({ ...c, locations: e.target.value }))}
                      className="gf-readable-font h-[42px] w-full px-3 text-[14px] font-normal text-[#322118]"
                      placeholder="e.g. Egypt, Germany"
                    />
                  </span>
                </label>
              </div>

              {/* Row 2: Work mode + Hours */}
              <div className="grid gap-x-6 sm:grid-cols-2">
                <label className="flex flex-col">
                  <span className="flex h-[52px] items-end pb-1.5 text-base font-bold text-[#322118]">Preferred work mode</span>
                  <span className="flex h-[52px] items-center">
                    <select
                      value={preferences.workMode}
                      onChange={(e) => setPreferences((c) => ({ ...c, workMode: e.target.value }))}
                      className="gf-readable-font h-[42px] w-full px-3 text-[14px] font-normal text-[#322118]"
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
                  <span className="flex h-[52px] items-end pb-1.5 text-base font-bold text-[#322118]">Sustainable hours / week</span>
                  <span className="flex h-[52px] items-center">
                    <input
                      type="number" min="0" max="80"
                      value={preferences.sustainableWeeklyHours}
                      onChange={(e) => setPreferences((c) => ({ ...c, sustainableWeeklyHours: e.target.value }))}
                      className="gf-readable-font h-[42px] w-full px-3 text-[14px] font-normal text-[#322118]"
                    />
                  </span>
                </label>
              </div>

              {/* Row 5: Postgrad checkbox */}
              <label className="flex h-[52px] cursor-pointer items-end gap-2.5 pb-2 text-base font-bold text-[#322118]">
                <GfCheckbox
                  checked={preferences.postgraduateInterest}
                  onChange={(e) => setPreferences((c) => ({ ...c, postgraduateInterest: e.target.checked }))}
                />
                I am considering postgraduate study
              </label>

              {/* Row 6: Save button */}
              <div className="flex h-[52px] items-center gap-3">
                <button
                  type="submit"
                  className={`inline-flex h-[42px] items-center gap-2 border-2 px-6 text-base font-bold transition-all duration-150 ${
                    savedPrefs
                      ? 'gf-shelf-btn-pop border-[#334a2e] bg-[#f2ca7e] text-[#2c1c12] shadow-[2px_2px_0_#334a2e]'
                      : 'border-[#3f523a] bg-[#5d7357] text-[#fffaf0] shadow-[3px_3px_0_#3f523a] hover:-translate-y-0.5 hover:bg-[#4e6349] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none'
                  }`}
                >
                  {savedPrefs ? <><Check size={16} /> Order saved!</> : 'Save my order'}
                </button>
              </div>
            </div>

            {/* Right: The editor expands within the mug column. */}
            <div className={`flex min-w-0 flex-col items-center border-t-2 border-[#c9b08a]/50 px-4 pt-8 md:border-l md:border-t-0 md:px-6 ${editingMug ? 'md:pt-10' : 'md:pt-[94px]'}`}>
              <div className={`relative w-full ${editingMug ? 'max-w-[clamp(12rem,calc(100dvh-28rem),23rem)]' : 'max-w-[27rem]'}`}>
                <img
                  src={displayImage}
                  alt={displayName}
                  className="aspect-square w-full object-contain drop-shadow-2xl"
                />
                {/* Pencil button */}
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(mug?.name ?? '');
                    setDraftDesign(mug?.design ?? 'CLASSIC');
                    setEditingMug((v) => !v);
                  }}
                  aria-label="Edit mug"
                  aria-expanded={editingMug}
                  className="absolute right-0 top-0 flex h-8 w-8 items-center justify-center border-2 border-[#5b3d2e] bg-[#fffaf0] shadow-[2px_2px_0_#5b3d2e] transition hover:bg-[#f2ca7e]"
                >
                  <Pencil size={13} className="text-[#5b3d2e]" />
                </button>
              </div>

              {/* Name tag */}
              <div className="mt-3 border border-[#c9a57a] bg-[#fffdf7] px-4 py-1 text-sm font-bold text-[#503625]">
                {displayName}
              </div>

              {mugNotice && (
                <p role="status" className="mt-1.5 text-xs font-bold text-[#506047]">{mugNotice}</p>
              )}

              {/* Edit card — wider, compact height, horizontal design row */}
              {editingMug && (
                <div className="relative mt-3 w-full max-w-[26rem] border-2 border-[#5b3d2e] bg-[#fffdf7] px-4 py-3 shadow-[3px_3px_0_#6d4432]">
                  <button
                    type="button"
                    onClick={() => setEditingMug(false)}
                    className="absolute right-2 top-1.5 text-sm font-bold leading-none text-[#8b5e43] hover:text-[#2c201b]"
                    aria-label="Close"
                  >×</button>

                  <label className="block text-sm font-semibold text-[#503625]">
                    Name <span className="font-normal text-[#8b5e43]">(optional)</span>
                    <input
                      className="mt-1 block w-full border border-[#c9a57a] bg-white px-2 py-1.5 text-sm font-normal text-[#322118]"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                        event.preventDefault();
                        void handleMugSave();
                      }}
                      maxLength={36}
                    />
                  </label>

                  <fieldset className="mt-2.5 text-sm text-[#503625]">
                    <legend className="mb-1.5 font-semibold">Design</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {designs.map((item) => (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-center gap-1.5 border px-2 py-1 text-sm ${
                            draftDesign === item.id ? 'border-[#6d4432] bg-[#f5dbad]' : 'border-[#c9a57a] bg-[#fffdf7]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="draftMugDesign"
                            value={item.id}
                            checked={draftDesign === item.id}
                            onChange={() => setDraftDesign(item.id)}
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <button
                    type="button"
                    disabled={savingMug}
                    onClick={handleMugSave}
                    className="mt-3 w-full border-2 border-[#322118] bg-[#654431] py-1.5 text-sm font-bold text-white shadow-[2px_2px_0_#322118] transition hover:bg-[#7a5240] disabled:opacity-60"
                  >
                    {savingMug ? 'Saving…' : 'Save mug'}
                  </button>
                </div>
              )}
            </div>

          </div>
      </form>
    </section>
  );
}


const emptyEvidenceForm = { type: 'PROJECT', title: '', completedOn: '', sourceUrl: '', competencyKeys: '' };

export default function GucFuturesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const accountId = user?.id ?? user?._id ?? user?.gucEmail ?? user?.email;
  const [mugProfile, setMugProfile] = useState(null);
  const [savingMug, setSavingMug] = useState(false);
  const [mugNotice, setMugNotice] = useState('');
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
  const [evidenceJustSaved, setEvidenceJustSaved] = useState(false);
  const [justPlacedId, setJustPlacedId] = useState(null);
  const [shelfNotice, setShelfNotice] = useState('');
  const [evidenceForm, setEvidenceForm] = useState(emptyEvidenceForm);
  const [error, setError] = useState('');
  const [showSimulator, setShowSimulator] = useState(false);
  const [showPreparationTicket, setShowPreparationTicket] = useState(false);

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
        const profile = profileRes.data?.data ?? {};
        applyProfile(profile);
        let previouslyCompleted = false;
        if (accountId && !profile.onboardingCompleted) {
          try {
            previouslyCompleted = window.localStorage.getItem(`guc-futures-hot-chocolate-v1:${accountId}`) === 'complete';
          } catch {
            // The account-level setting is still available when browser storage is blocked.
          }
          if (previouslyCompleted) {
            void api.patch('/guc-futures/me/mug', { onboardingCompleted: true }).catch(() => {});
          }
        }
        setMugProfile({
          mug: profile.mug,
          onboardingCompleted: profile.onboardingCompleted || previouslyCompleted,
        });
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
  }, [accountId]);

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
      const nextStatus = selectedStatus === undefined ? 'INTERESTED' : selectedStatus;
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
      let savedItem = null;
      if (editId) {
        const response = await api.patch(`/guc-futures/me/evidence/${editId}`, body);
        savedItem = response.data.data;
        setEvidence((items) => items.map((item) => (item.id === editId ? savedItem : item)));
      } else {
        const response = await api.post('/guc-futures/me/evidence', body);
        savedItem = response.data.data;
        setEvidence((items) => [savedItem, ...items]);
      }
      await refreshDerivedViews();
      return savedItem ?? true;
    } catch {
      setError('Your evidence could not be saved. Check the details and try again.');
      return null;
    } finally {
      setEvidenceSubmitting(false);
    }
  }

  async function submitEvidence(event) {
    event.preventDefault();
    const wasEditing = Boolean(editingEvidenceId);
    const savedTitle = evidenceForm.title.trim();
    const saved = await saveEvidencePayload(evidenceForm, editingEvidenceId);
    if (saved) {
      setEvidenceJustSaved(true);
      await new Promise((resolve) => window.setTimeout(resolve, 550));
      setEvidenceJustSaved(false);
      setEvidenceForm(emptyEvidenceForm);
      setEditingEvidenceId(null);
      setShowEvidenceForm(false);
      if (saved?.id) {
        setJustPlacedId(saved.id);
        window.setTimeout(() => {
          setJustPlacedId((current) => (current === saved.id ? null : current));
        }, 2200);
      }
      const notice = wasEditing
        ? `Updated "${savedTitle}" on your shelf`
        : `Placed "${savedTitle}" on your shelf`;
      setShelfNotice(notice);
      window.setTimeout(() => {
        setShelfNotice((current) => (current === notice ? '' : current));
      }, 3200);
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

  async function saveMug(mug, completeOnboarding = false) {
    setSavingMug(true);
    setMugNotice('');
    setError('');
    try {
      const { data } = await api.patch('/guc-futures/me/mug', {
        ...(mug ? { mug } : {}),
        ...(completeOnboarding ? { onboardingCompleted: true } : {}),
      });
      setMugProfile({
        mug: data.data.mug,
        onboardingCompleted: data.data.onboardingCompleted,
      });
      if (completeOnboarding) navigate('/student/guc-futures/order', { replace: true });
      else setMugNotice('Your mug was saved.');
      return true;
    } catch {
      setError('Your mug settings could not be saved. Please try again.');
      return false;
    } finally {
      setSavingMug(false);
    }
  }

  const savedPathways = useMemo(() => pathways.filter((p) => savedPathwayIds.has(p.id)), [pathways, savedPathwayIds]);
  const completedCourseEvidence = academicEvidence.filter(({ sources }) => sources.some(({ kind }) => kind === 'COMPLETED_COURSE'));
  const caféView = location.pathname.split('/').filter(Boolean).at(-1);
  const errorBanner = error ? <p role="alert" className="mx-auto mt-3 max-w-5xl border-2 border-rose-700 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800">{error}</p> : null;

  if (['hot-chocolate', 'order'].includes(caféView) && !mugProfile) {
    return loading ? <p role="status" className="p-6 text-sm">Opening GUC Futures…</p> : errorBanner;
  }

  // Redirect base /student/guc-futures to the street view
  if (caféView === 'guc-futures') {
    return <Navigate to="/student/guc-futures/street" replace />;
  }

  // Old /mug route: redirect to the combined order page
  if (caféView === 'mug') {
    return <Navigate to="/student/guc-futures/order" replace />;
  }

  if (caféView === 'hot-chocolate' && mugProfile?.onboardingCompleted) {
    return <Navigate to="/student/guc-futures/order" replace />;
  }

  if (caféView === 'hot-chocolate' && !mugProfile.onboardingCompleted) {
    return (
      <>
        {errorBanner}
        <FutureHotChocolateOnboarding
          onComplete={(mug) => saveMug(mug, true)}
          mug={mugProfile.mug}
          savingMug={savingMug}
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
      </>
    );
  }

  if (caféView === 'menu') {
    return (
      <>
        {errorBanner}
        <CafeChalkMenuBoard
          opportunities={opportunities}
          pathways={pathways}
          academicEvidence={academicEvidence}
          evidence={evidence}
          onboardingCompleted={mugProfile?.onboardingCompleted}
          mug={mugProfile?.mug ?? null}
          onNavigate={(to) => navigate(to)}
        />
      </>
    );
  }

  if (!['pathways', 'opportunities', 'scad', 'postgrad', 'shelf', 'counter', 'order'].includes(caféView)) {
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
            disabled={loading}
            onClick={() => {
              if (!mugProfile) return;
              navigate(mugProfile.onboardingCompleted ? '/student/guc-futures/menu' : '/student/guc-futures/hot-chocolate');
            }}
            aria-label="Open GUC Futures Café"
            className="gf-door-sign group absolute left-[51.7%] top-[47%] flex -translate-x-1/2 flex-col items-center focus:outline-none disabled:cursor-wait disabled:opacity-70"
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
          evidenceKeys={new Set(completedCourseEvidence.map((item) => item.competencyKey))}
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
          onOpenAdd={() => { setEditingEvidenceId(null); setEvidenceForm(emptyEvidenceForm); setEvidenceJustSaved(false); setShowEvidenceForm(true); }}
          onOpenEdit={openEditEvidence}
          onRetire={retireEvidence}
          onBack={() => navigate('/student/guc-futures/menu')}
          busy={evidenceSubmitting}
          justSaved={evidenceJustSaved}
          justPlacedId={justPlacedId}
          shelfNotice={shelfNotice}
          showForm={showEvidenceForm}
          editingId={editingEvidenceId}
          form={evidenceForm}
          setForm={setEvidenceForm}
          onSubmit={submitEvidence}
          onCloseForm={() => { setShowEvidenceForm(false); setEditingEvidenceId(null); setEvidenceJustSaved(false); }}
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
            academicEvidence={completedCourseEvidence}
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
      <MyOrderAndMug
        mug={mugProfile?.mug ?? null}
        savingMug={savingMug}
        mugNotice={mugNotice}
        onSaveMug={saveMug}
        preferences={preferences}
        setPreferences={setPreferences}
        onSavePreferences={savePreferences}
        onBack={() => navigate('/student/guc-futures/menu')}
      />
    </>
  );
}
