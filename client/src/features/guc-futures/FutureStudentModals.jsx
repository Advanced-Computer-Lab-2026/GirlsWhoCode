import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Check, CheckCircle2, Compass, ExternalLink, GraduationCap, LoaderCircle, Plus, Scale, Sparkles, X } from 'lucide-react';
import api from '../../lib/api.js';
import { evidenceSourceBadge } from './evidenceBadges.js';

export function FutureSimulatorModal({ savedPathways, onClose }) {
  const [selectedIds, setSelectedIds] = useState(() => savedPathways.slice(0, 3).map((p) => p.id));
  const [simState, setSimState] = useState({ key: '', data: null, error: '' });
  const selectionKey = selectedIds.join(',');
  const loading = Boolean(selectionKey) && simState.key !== selectionKey;
  const simulation = selectionKey ? simState.data : null;
  const error = selectionKey ? simState.error : '';

  useEffect(() => {
    if (!selectionKey) return undefined;
    let mounted = true;
    api.post('/guc-futures/me/simulate', { pathwayIds: selectionKey.split(',') })
      .then((response) => {
        if (mounted) setSimState({ key: selectionKey, data: response.data?.data ?? null, error: '' });
      })
      .catch(() => {
        if (mounted) setSimState({ key: selectionKey, data: null, error: 'The Future Simulator could not run right now.' });
      });
    return () => { mounted = false; };
  }, [selectionKey]);

  function toggleSelection(pathwayId) {
    setSelectedIds((current) => {
      if (current.includes(pathwayId)) return current.filter((id) => id !== pathwayId);
      if (current.length >= 3) return current;
      return [...current, pathwayId];
    });
  }

  return (
    <div data-guc-futures-pixel role="dialog" aria-modal="true" aria-label="Future Simulator" className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/65 p-4" onClick={onClose}>
      <section className="max-h-[92vh] w-full max-w-6xl overflow-y-auto border-[3px] border-[#2c201b] bg-[#fff8ea] p-6 shadow-[8px_8px_0_#6d4432] sm:p-8" onClick={(event) => event.stopPropagation()}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Side-by-side comparison · up to 3 pathways</p>
            <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold text-stone-950"><Scale size={22} className="text-[#506047]" /> Future Simulator</h2>
            <p className="mt-1 text-sm text-stone-700">Preview next steps, unlocked opportunity types, postgraduate preparation, and workload implications without changing any official schedule or graduation plan.</p>
          </div>
          <button type="button" onClick={onClose} className="border-2 border-[#2c201b] bg-[#fff1d6] px-3 py-1 font-mono text-xs font-bold text-[#2c201b]">CLOSE ×</button>
        </div>

        {savedPathways.length === 0 ? (
          <div className="mt-6 border-2 border-dashed border-[#6d4432] bg-[#fff1d6] p-6 text-center text-sm text-stone-700">
            Save at least one pathway first to compare directions in the Future Simulator.
          </div>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold uppercase text-stone-600">Select up to 3 saved pathways ({selectedIds.length}/3):</span>
              {savedPathways.map((pathway) => {
                const active = selectedIds.includes(pathway.id);
                const disabled = !active && selectedIds.length >= 3;
                return (
                  <button
                    key={pathway.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleSelection(pathway.id)}
                    className={`border-2 px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${active ? 'border-[#2c201b] bg-[#506047] text-white shadow-[2px_2px_0_#6d4432]' : 'border-[#6d4432] bg-[#fff1d6] text-[#2c201b]'}`}
                  >
                    {active ? '✓ ' : '+ '}{pathway.title}
                  </button>
                );
              })}
            </div>

            {error && <p role="alert" className="mt-4 border-2 border-rose-700 bg-rose-50 px-4 py-2 text-sm text-rose-800">{error}</p>}

            {loading ? (
              <div className="mt-6 flex items-center justify-center gap-2 py-12 text-sm text-stone-600"><LoaderCircle size={18} className="animate-spin" /> Running side-by-side preview…</div>
            ) : simulation?.comparisons?.length ? (
              <>
                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {simulation.comparisons.map((item) => (
                    <article key={item.pathwayId} className="flex flex-col border-2 border-[#2c201b] bg-[#fff1d6] p-4 shadow-[4px_4px_0_#6d4432]">
                      <p className="font-mono text-[0.68rem] font-bold uppercase tracking-wider text-amber-800">{item.category}</p>
                      <h3 className="mt-1 text-lg font-bold text-stone-950">{item.title}</h3>
                      <p className="mt-2 text-xs font-bold text-[#506047]">Current readiness: {item.coveredCount}/{item.totalCount} competencies ({item.readinessPercent}%)</p>

                      <div className="mt-4 border-t border-dashed border-[#6d4432]/40 pt-3">
                        <p className="font-mono text-[0.68rem] font-bold uppercase text-stone-700">Likely next steps</p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-stone-800">
                          {item.likelyNextSteps.length ? item.likelyNextSteps.map((step) => <li key={step}>{step}</li>) : <li>All mapped foundations are already in place.</li>}
                        </ul>
                      </div>

                      <div className="mt-4 border-t border-dashed border-[#6d4432]/40 pt-3">
                        <p className="font-mono text-[0.68rem] font-bold uppercase text-stone-700">Opportunity types unlocked ({item.linkedOpportunityCount})</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {item.opportunityTypesUnlocked.length
                            ? item.opportunityTypesUnlocked.map((type) => <span key={type} className="border border-[#6d4432] bg-[#fff8ea] px-2 py-0.5 text-[0.68rem] font-bold text-stone-800">{type.replaceAll('_', ' ')}</span>)
                            : <span className="text-xs text-stone-600">No published opportunities linked yet.</span>}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-dashed border-[#6d4432]/40 pt-3">
                        <p className="font-mono text-[0.68rem] font-bold uppercase text-stone-700">Postgraduate preparation</p>
                        <p className="mt-1 text-xs leading-5 text-stone-800">{item.postgraduatePreparation}</p>
                      </div>

                      <div className="mt-4 border-t border-dashed border-[#6d4432]/40 pt-3">
                        <p className="font-mono text-[0.68rem] font-bold uppercase text-stone-700">Workload implications</p>
                        <p className="mt-1 text-xs leading-5 text-stone-800">{item.workloadImplication}</p>
                      </div>
                    </article>
                  ))}
                </div>
                <p className="mt-4 text-xs font-medium text-stone-600">{simulation.disclaimer}</p>
              </>
            ) : (
              <p className="mt-6 text-sm text-stone-600">Choose one to three saved pathways above to compare them.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

const POSTGRAD_GROUPS = [
  { key: 'POSTGRAD', label: 'Master’s, PhD & Scholarships', types: ['MASTERS', 'PHD', 'SCHOLARSHIP'] },
  { key: 'RESEARCH', label: 'Research & Thesis', types: ['RESEARCH'] },
  { key: 'EXCHANGE', label: 'Exchange & Abroad', types: ['EXCHANGE'] },
  { key: 'ALL', label: 'All Routes', types: null },
];

function routeTypeStyle(routeType) {
  switch (routeType) {
    case 'SCHOLARSHIP':
      return {
        accent: 'border-l-emerald-600',
        pill: 'bg-emerald-700 text-white',
      };
    case 'MASTERS':
      return {
        accent: 'border-l-indigo-600',
        pill: 'bg-indigo-700 text-white',
      };
    case 'PHD':
      return {
        accent: 'border-l-purple-700',
        pill: 'bg-purple-700 text-white',
      };
    case 'RESEARCH':
      return {
        accent: 'border-l-teal-600',
        pill: 'bg-teal-700 text-white',
      };
    case 'EXCHANGE':
      return {
        accent: 'border-l-[#d85f31]',
        pill: 'bg-[#c9532b] text-white',
      };
    default:
      return {
        accent: 'border-l-slate-600',
        pill: 'bg-slate-700 text-white',
      };
  }
}

function fundingBadgeClass(fundingType) {
  if (fundingType === 'FULL_SCHOLARSHIP') {
    return 'border-emerald-900 bg-emerald-600 text-white shadow-[1px_1px_0_#064e3b]';
  }
  if (fundingType === 'PARTIAL_SCHOLARSHIP' || fundingType === 'STIPEND' || fundingType === 'PAID') {
    return 'border-amber-900 bg-amber-400 text-stone-950';
  }
  return 'border-slate-400 bg-slate-200 text-slate-800';
}

const COLUMN_TOP_ACCENTS = [
  'border-t-emerald-600',
  'border-t-indigo-600',
  'border-t-[#d85f31]',
];

function formatDeadline(dateValue) {
  if (!dateValue) return 'Check official source';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(dateValue));
}

export function PostgraduateRoutesView({ data, loading, onBack }) {
  const [groupKey, setGroupKey] = useState('POSTGRAD');
  const [userSelectedIds, setUserSelectedIds] = useState(null);
  const routes = useMemo(() => data?.routes ?? [], [data?.routes]);

  const activeGroup = POSTGRAD_GROUPS.find((g) => g.key === groupKey) ?? POSTGRAD_GROUPS[0];
  const visibleCatalog = useMemo(() => {
    if (!activeGroup.types) return routes;
    return routes.filter((route) => activeGroup.types.includes(route.routeType));
  }, [routes, activeGroup]);

  // Default to comparing the first 2 postgraduate routes until the student customizes their selection
  const defaultSelectedIds = useMemo(() => {
    const postgradFirst = routes.filter((r) => ['SCHOLARSHIP', 'MASTERS', 'PHD'].includes(r.routeType));
    const seed = postgradFirst.length >= 2 ? postgradFirst : routes;
    return seed.slice(0, 2).map((r) => r.id);
  }, [routes]);

  const selectedIds = userSelectedIds ?? defaultSelectedIds;

  const selectedRoutes = useMemo(
    () => selectedIds.map((id) => routes.find((r) => r.id === id)).filter(Boolean),
    [selectedIds, routes],
  );

  function toggleRoute(routeId) {
    const base = userSelectedIds ?? defaultSelectedIds;
    if (base.includes(routeId)) {
      setUserSelectedIds(base.filter((id) => id !== routeId));
    } else if (base.length < 3) {
      setUserSelectedIds([...base, routeId]);
    }
  }

  function removeRoute(routeId) {
    const base = userSelectedIds ?? defaultSelectedIds;
    setUserSelectedIds(base.filter((id) => id !== routeId));
  }

  function clearSelection() {
    setUserSelectedIds([]);
  }

  function compareTopTwo() {
    setUserSelectedIds(defaultSelectedIds);
  }

  const fullScholarshipTitles = selectedRoutes
    .filter((r) => r.fundingType === 'FULL_SCHOLARSHIP')
    .map((r) => r.title);

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-4 py-4 sm:px-8 sm:py-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="border-2 border-[#2c201b] bg-[#203628] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#fffaf0] shadow-[2px_2px_0_#2c201b] transition hover:bg-[#2f4e3b]"
          >
            ← Café menu
          </button>
          <span className="border-2 border-[#2c201b] border-l-[5px] border-l-[#d85f31] bg-white/95 px-3 py-1.5 text-xs font-bold text-[#2c201b] shadow-[2px_2px_0_rgba(44,32,27,0.18)]">
            {data?.disclaimer || 'Comparison of stated expectations and recorded preparation only — never predicts admission.'}
          </span>
        </div>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="gf-pixel-label inline-flex items-center gap-1.5 bg-[#203628] px-2.5 py-0.5 text-xs font-bold text-[#f2b84b]">
              <GraduationCap size={15} /> Side-by-side comparison
            </p>
            <h1 className="mt-1 text-[#1c1410]">Postgraduate route comparison</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-[#2c201b]">
              Select up to 3 routes below to compare funding, deadlines, entry expectations, evidence you already hold, and what’s left to prepare.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`border-2 border-[#2c201b] px-3.5 py-1.5 text-xs font-bold shadow-[3px_3px_0_#2c201b] ${
                selectedRoutes.length > 0
                  ? 'bg-[#d85f31] text-white'
                  : 'bg-[#2c201b] text-[#f2b84b]'
              }`}
            >
              Comparing {selectedRoutes.length} / 3
            </span>
            {selectedRoutes.length > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="border-2 border-[#2c201b] bg-white px-3 py-1.5 text-xs font-bold text-rose-700 shadow-[2px_2px_0_#2c201b] transition hover:bg-rose-600 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </header>

        {loading ? (
          <div className="h-72 animate-pulse border-[3px] border-[#2c201b] bg-white" />
        ) : routes.length === 0 ? (
          <div className="border-[3px] border-[#2c201b] bg-white p-8 text-center text-sm text-stone-700 shadow-[5px_5px_0_#6d4432]">
            <Compass className="mx-auto mb-2 text-[#203628]" size={28} />
            No published postgraduate, scholarship, research, or exchange routes are available yet.
          </div>
        ) : (
          <>
            {/* STEP 1: Compact Route Selector */}
            <section className="overflow-hidden border-[3px] border-[#2c201b] bg-[#f6f4ef] shadow-[5px_5px_0_#6d4432]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#2c201b] bg-[#203628] px-4 py-3.5 sm:px-5">
                <h2 className="text-[#fffaf0]">1. Choose routes to compare (max 3)</h2>
                <div className="flex flex-wrap gap-1.5">
                  {POSTGRAD_GROUPS.map((group) => {
                    const count = group.types ? routes.filter((r) => group.types.includes(r.routeType)).length : routes.length;
                    const active = groupKey === group.key;
                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => setGroupKey(group.key)}
                        className={`border-2 px-3 py-1 text-xs font-bold transition ${
                          active
                            ? 'border-[#1c1410] bg-[#f2b84b] text-[#1c1410] shadow-[2px_2px_0_#0f1b14]'
                            : 'border-[#7ea18c]/60 bg-[#2d4938] text-[#eef5f0] hover:border-[#f2b84b] hover:bg-[#3a5c47]'
                        }`}
                      >
                        {group.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 sm:p-5">
                {visibleCatalog.length === 0 ? (
                  <p className="text-sm text-stone-600">No routes in this category yet. Switch tabs above to browse other routes.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleCatalog.map((route) => {
                      const isSelected = selectedIds.includes(route.id);
                      const disabled = !isSelected && selectedIds.length >= 3;
                      const typeStyle = routeTypeStyle(route.routeType);
                      return (
                        <button
                          key={route.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleRoute(route.id)}
                          className={`group flex items-start justify-between gap-2.5 border-2 border-l-[5px] p-3.5 text-left transition ${typeStyle.accent} ${
                            isSelected
                              ? 'border-emerald-800 bg-emerald-50 shadow-[4px_4px_0_#1b4d3e]'
                              : 'border-[#2c201b]/25 bg-white shadow-[2px_2px_0_rgba(44,32,27,0.1)] hover:border-[#2c201b] hover:shadow-[4px_4px_0_#2c201b]'
                          } disabled:cursor-not-allowed disabled:opacity-45`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${typeStyle.pill}`}>
                                {route.routeType.replaceAll('_', ' ')}
                              </span>
                              <span className="truncate text-[11px] font-semibold text-stone-600">
                                {route.location || 'International'}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[15px] font-bold leading-snug text-stone-950">{route.title}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-bold ${fundingBadgeClass(route.fundingType)}`}>
                                {route.fundingType === 'FULL_SCHOLARSHIP' && <Sparkles size={11} />}
                                {route.fundingType.replaceAll('_', ' ')}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center border-2 transition ${
                              isSelected
                                ? 'border-emerald-950 bg-emerald-600 text-white'
                                : 'border-[#d85f31] bg-[#fff1ea] text-[#c9532b] group-hover:bg-[#d85f31] group-hover:text-white'
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected ? <Check size={15} /> : <Plus size={15} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* STEP 2: True Side-by-Side Comparison Matrix */}
            <section className="overflow-hidden border-[3px] border-[#2c201b] bg-white shadow-[5px_5px_0_#6d4432]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#2c201b] bg-[#2c201b] px-4 py-3.5 sm:px-6">
                <h2 className="flex items-center gap-2 text-[#fffaf0]">
                  <Scale size={21} className="text-[#f2b84b]" /> 2. Side-by-side comparison
                </h2>
                {fullScholarshipTitles.length > 0 && (
                  <p className="inline-flex items-center gap-1.5 border-2 border-emerald-950 bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-[2px_2px_0_#0f1b14]">
                    <Sparkles size={13} />
                    Full scholarship option{fullScholarshipTitles.length > 1 ? 's' : ''}: {fullScholarshipTitles.length} of {selectedRoutes.length} selected
                  </p>
                )}
              </div>

              <div className="p-4 sm:p-6">
                {selectedRoutes.length === 0 ? (
                  <div className="border-2 border-dashed border-[#203628]/40 bg-[#f6f4ef] p-8 text-center">
                    <p className="text-sm font-semibold text-stone-700">
                      Click any 2 or 3 routes in Step 1 above to compare them side by side here.
                    </p>
                    {defaultSelectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={compareTopTwo}
                        className="mt-3 inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#d85f31] px-4 py-1.5 text-xs font-bold text-white shadow-[3px_3px_0_#2c201b] transition hover:bg-[#b5451d]"
                      >
                        <Scale size={14} /> Compare top {defaultSelectedIds.length} postgraduate routes
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto border-2 border-[#2c201b]">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-[#2c201b] bg-[#f4f2ee]">
                          <th className="w-44 p-3.5 align-middle text-xs font-bold uppercase tracking-wider text-[#203628]">
                            Comparison criteria
                          </th>
                          {selectedRoutes.map((route, colIdx) => {
                            const typeStyle = routeTypeStyle(route.routeType);
                            const topAccent = COLUMN_TOP_ACCENTS[colIdx % COLUMN_TOP_ACCENTS.length];
                            return (
                              <th key={route.id} className={`border-l-2 border-[#2c201b]/20 border-t-[5px] bg-white p-3.5 align-top ${topAccent}`}>
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${typeStyle.pill}`}>
                                      {route.routeType.replaceAll('_', ' ')}
                                    </span>
                                    <p className="mt-1.5 text-base font-bold leading-snug text-stone-950">{route.title}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeRoute(route.id)}
                                    aria-label={`Remove ${route.title} from comparison`}
                                    className="border-2 border-[#2c201b]/40 bg-white p-1 text-stone-600 transition hover:border-rose-700 hover:bg-rose-600 hover:text-white"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#2c201b]/20 bg-white">
                        {/* Funding */}
                        <tr>
                          <th className="bg-[#f4f2ee] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-emerald-900">
                            Funding
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#2c201b]/15 p-3.5 align-top">
                              <span className={`inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-bold ${fundingBadgeClass(route.fundingType)}`}>
                                {route.fundingType === 'FULL_SCHOLARSHIP' && <Sparkles size={12} />}
                                {route.fundingType.replaceAll('_', ' ')}
                              </span>
                            </td>
                          ))}
                        </tr>

                        {/* Location & Deadline */}
                        <tr>
                          <th className="bg-[#f4f2ee] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-indigo-900">
                            <span className="inline-flex items-center gap-1"><Calendar size={13} /> Location & deadline</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#2c201b]/15 p-3.5 align-top text-xs text-stone-800">
                              <p className="text-sm font-bold text-stone-950">{route.location || 'See official source'}</p>
                              <span className="mt-1.5 inline-block border border-sky-400 bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-950">
                                Deadline: {formatDeadline(route.deadline)}
                              </span>
                            </td>
                          ))}
                        </tr>

                        {/* Eligibility Check */}
                        <tr>
                          <th className="bg-[#f4f2ee] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-stone-800">
                            Your status
                          </th>
                          {selectedRoutes.map((route) => {
                            const state = route.eligibility?.state;
                            const cls = state === 'ELIGIBLE'
                              ? 'border-emerald-900 bg-emerald-600 text-white'
                              : state === 'NEEDS_CONFIRMATION'
                                ? 'border-amber-900 bg-amber-400 text-stone-950'
                                : 'border-rose-900 bg-rose-600 text-white';
                            return (
                              <td key={route.id} className="border-l-2 border-[#2c201b]/15 p-3.5 align-top">
                                <span className={`inline-block border px-2.5 py-0.5 text-xs font-bold ${cls}`}>
                                  {state?.replaceAll('_', ' ') || 'CONFIRM'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>

                        {/* Stated Entry Expectations */}
                        <tr>
                          <th className="bg-[#f4f2ee] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-stone-800">
                            Entry expectations
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#2c201b]/15 p-3.5 align-top">
                              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-stone-800 marker:text-[#d85f31]">
                                {(route.entryExpectations ?? []).map((item) => <li key={item}>{item}</li>)}
                              </ul>
                            </td>
                          ))}
                        </tr>

                        {/* Evidence Already Held */}
                        <tr className="bg-emerald-50/70">
                          <th className="bg-emerald-100/90 p-3.5 align-top text-xs font-bold uppercase tracking-wider text-emerald-950">
                            <span className="inline-flex items-center gap-1"><CheckCircle2 size={14} className="text-emerald-700" /> Already held</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-emerald-700/20 p-3.5 align-top">
                              {route.academicEvidenceHeld?.length ? (
                                <ul className="space-y-1.5 text-xs text-stone-900">
                                  {route.academicEvidenceHeld.map((ev) => (
                                    <li key={ev.competencyKey}>
                                      <span className="font-bold text-emerald-950">{ev.competencyKey.replaceAll('_', ' ')}: </span>
                                      {ev.sources.map((src, idx) => {
                                        const badge = evidenceSourceBadge(src.kind);
                                        return (
                                          <span key={idx} className={`mr-1 inline-block border px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                            {badge.label} · {src.label}
                                          </span>
                                        );
                                      })}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs italic text-stone-600">No mapped competencies recorded yet.</p>
                              )}
                            </td>
                          ))}
                        </tr>

                        {/* Remaining Preparation */}
                        <tr className="bg-amber-50/75">
                          <th className="bg-amber-100/95 p-3.5 align-top text-xs font-bold uppercase tracking-wider text-amber-950">
                            <span className="inline-flex items-center gap-1"><AlertTriangle size={14} className="text-[#d85f31]" /> To prepare</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-amber-700/20 p-3.5 align-top">
                              {route.remainingPreparation?.length ? (
                                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-stone-900 marker:text-[#d85f31]">
                                  {route.remainingPreparation.map((item) => <li key={item}>{item}</li>)}
                                </ul>
                              ) : (
                                <p className="text-xs font-bold text-emerald-800">Mapped preparation items are documented.</p>
                              )}
                            </td>
                          ))}
                        </tr>

                        {/* Official Source */}
                        <tr className="bg-[#f4f2ee]">
                          <th className="p-3.5 align-middle text-xs font-bold uppercase tracking-wider text-[#2c201b]">
                            Official link
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#2c201b]/15 p-3.5 align-middle">
                              <a
                                href={route.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#d85f31] px-3.5 py-1.5 text-xs font-bold text-white shadow-[2px_2px_0_#2c201b] transition hover:bg-[#b5451d]"
                              >
                                Open official source <ExternalLink size={13} />
                              </a>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </section>
  );
}
