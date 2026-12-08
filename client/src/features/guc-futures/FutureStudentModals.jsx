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
        accent: 'border-l-[#5d7357]',
        pill: 'bg-[#5d7357] text-[#fffaf0]',
      };
    case 'MASTERS':
      return {
        accent: 'border-l-[#8b5a3c]',
        pill: 'bg-[#7c513b] text-[#fffaf0]',
      };
    case 'PHD':
      return {
        accent: 'border-l-[#4e7a74]',
        pill: 'bg-[#4e7a74] text-[#fffaf0]',
      };
    case 'RESEARCH':
      return {
        accent: 'border-l-[#b57a2e]',
        pill: 'bg-[#a66e28] text-[#fffaf0]',
      };
    case 'EXCHANGE':
      return {
        accent: 'border-l-[#c96436]',
        pill: 'bg-[#c96436] text-[#fffaf0]',
      };
    default:
      return {
        accent: 'border-l-[#7c6a5c]',
        pill: 'bg-[#6e5c4e] text-[#fffaf0]',
      };
  }
}

function fundingBadgeClass(fundingType) {
  if (fundingType === 'FULL_SCHOLARSHIP') {
    return 'border-[#3f573a] bg-[#55704e] text-[#fffaf0]';
  }
  if (fundingType === 'PARTIAL_SCHOLARSHIP' || fundingType === 'STIPEND' || fundingType === 'PAID') {
    return 'border-[#b57a24] bg-[#f4cd7c] text-[#3a250a]';
  }
  return 'border-[#bfa98e] bg-[#efe5d5] text-[#5c4536]';
}

const COLUMN_TOP_ACCENTS = [
  'border-t-[#5d7357]',
  'border-t-[#c96436]',
  'border-t-[#4e7a74]',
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
            className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
          >
            ← Café menu
          </button>
          <span className="border-2 border-[#8b5e43]/55 border-l-[5px] border-l-[#c96436] bg-[#fffdf7]/95 px-3 py-1.5 text-xs font-bold text-[#4a3226] shadow-[2px_2px_0_rgba(109,68,50,0.12)]">
            {data?.disclaimer || 'Comparison of stated expectations and recorded preparation only — never predicts admission.'}
          </span>
        </div>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="gf-pixel-label inline-flex items-center gap-1.5 border border-[#55704e]/50 bg-[#e6efe3] px-2.5 py-0.5 text-xs font-bold text-[#3a5235]">
              <GraduationCap size={15} /> Side-by-side comparison
            </p>
            <h1 className="mt-1 text-[#322118]">Postgraduate route comparison</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-[#543b2e]">
              Select up to 3 routes below to compare funding, deadlines, entry expectations, evidence you already hold, and what’s left to prepare.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`border-2 px-3.5 py-1.5 text-xs font-bold shadow-[2px_2px_0_#6d4432] ${
                selectedRoutes.length > 0
                  ? 'border-[#5b3d2e] bg-[#c96436] text-[#fffaf0]'
                  : 'border-[#5b3d2e] bg-[#7c513b] text-[#f8dfb5]'
              }`}
            >
              Comparing {selectedRoutes.length} / 3
            </span>
            {selectedRoutes.length > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="border-2 border-[#b35450] bg-[#fffdf7] px-3 py-1.5 text-xs font-bold text-[#9c3e3a] shadow-[2px_2px_0_rgba(179,84,80,0.2)] transition hover:bg-[#b85c57] hover:text-[#fffaf0]"
              >
                Clear
              </button>
            )}
          </div>
        </header>

        {loading ? (
          <div className="h-72 animate-pulse border-2 border-[#8b5e43] bg-[#fffdf7]" />
        ) : routes.length === 0 ? (
          <div className="border-[3px] border-[#5b3d2e] bg-[#fffdf7] p-8 text-center text-sm text-[#543b2e] shadow-[5px_5px_0_#8b5e43]">
            <Compass className="mx-auto mb-2 text-[#5d7357]" size={28} />
            No published postgraduate, scholarship, research, or exchange routes are available yet.
          </div>
        ) : (
          <>
            {/* STEP 1: Compact Route Selector */}
            <section className="overflow-hidden border-[3px] border-[#5b3d2e] bg-[#f5ebd9] shadow-[5px_5px_0_#8b5e43]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-4 py-3.5 sm:px-5">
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
                            ? 'border-[#4a2e1d] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#364731]'
                            : 'border-[#c4d8be]/50 bg-[#6e8568] text-[#fffaf0] hover:border-[#f2ca7e] hover:bg-[#7b9474]'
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
                  <p className="text-sm text-[#6d5446]">No routes in this category yet. Switch tabs above to browse other routes.</p>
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
                              ? 'border-[#55704e] bg-[#ebf3e8] shadow-[4px_4px_0_rgba(85,112,78,0.35)]'
                              : 'border-[#d6c2a5] bg-[#fffdf7] shadow-[2px_2px_0_rgba(109,68,50,0.1)] hover:border-[#8b5e43] hover:shadow-[3px_3px_0_rgba(109,68,50,0.25)]'
                          } disabled:cursor-not-allowed disabled:opacity-45`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${typeStyle.pill}`}>
                                {route.routeType.replaceAll('_', ' ')}
                              </span>
                              <span className="truncate text-[11px] font-semibold text-[#6d5446]">
                                {route.location || 'International'}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[15px] font-bold leading-snug text-[#322118]">{route.title}</p>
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
                                ? 'border-[#3f573a] bg-[#5d7357] text-[#fffaf0]'
                                : 'border-[#c96436] bg-[#faeae2] text-[#a64920] group-hover:bg-[#c96436] group-hover:text-[#fffaf0]'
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
            <section className="overflow-hidden border-[3px] border-[#5b3d2e] bg-[#fffdf7] shadow-[5px_5px_0_#8b5e43]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#5b3d2e] bg-[#7c513b] px-4 py-3.5 sm:px-6">
                <h2 className="flex items-center gap-2 text-[#fffaf0]">
                  <Scale size={21} className="text-[#f2ca7e]" /> 2. Side-by-side comparison
                </h2>
                {fullScholarshipTitles.length > 0 && (
                  <p className="inline-flex items-center gap-1.5 border-2 border-[#3f573a] bg-[#e6f2e2] px-3 py-1 text-xs font-bold text-[#283f23] shadow-[2px_2px_0_rgba(44,32,27,0.2)]">
                    <Sparkles size={13} className="text-[#4e6b47]" />
                    Full scholarship option{fullScholarshipTitles.length > 1 ? 's' : ''}: {fullScholarshipTitles.length} of {selectedRoutes.length} selected
                  </p>
                )}
              </div>

              <div className="p-4 sm:p-6">
                {selectedRoutes.length === 0 ? (
                  <div className="border-2 border-dashed border-[#bfa98e] bg-[#f8efe0] p-8 text-center">
                    <p className="text-sm font-semibold text-[#543b2e]">
                      Click any 2 or 3 routes in Step 1 above to compare them side by side here.
                    </p>
                    {defaultSelectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={compareTopTwo}
                        className="mt-3 inline-flex items-center gap-1.5 border-2 border-[#5b3d2e] bg-[#c96436] px-4 py-1.5 text-xs font-bold text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b]"
                      >
                        <Scale size={14} /> Compare top {defaultSelectedIds.length} postgraduate routes
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto border-2 border-[#8b5e43]/60">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-[#8b5e43]/50 bg-[#f6ecdc]">
                          <th className="w-44 p-3.5 align-middle text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
                            Comparison criteria
                          </th>
                          {selectedRoutes.map((route, colIdx) => {
                            const typeStyle = routeTypeStyle(route.routeType);
                            const topAccent = COLUMN_TOP_ACCENTS[colIdx % COLUMN_TOP_ACCENTS.length];
                            return (
                              <th key={route.id} className={`border-l-2 border-[#d6c2a5] border-t-[5px] bg-[#fffdf7] p-3.5 align-top ${topAccent}`}>
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${typeStyle.pill}`}>
                                      {route.routeType.replaceAll('_', ' ')}
                                    </span>
                                    <p className="mt-1.5 text-base font-bold leading-snug text-[#322118]">{route.title}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeRoute(route.id)}
                                    aria-label={`Remove ${route.title} from comparison`}
                                    className="border-2 border-[#c4ad8e] bg-[#fffdf7] p-1 text-[#6d5446] transition hover:border-[#b35450] hover:bg-[#b85c57] hover:text-[#fffaf0]"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#e3d2b8] bg-[#fffdf7]">
                        {/* Funding */}
                        <tr>
                          <th className="bg-[#f6ecdc] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#466141]">
                            Funding
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#e3d2b8] p-3.5 align-top">
                              <span className={`inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-bold ${fundingBadgeClass(route.fundingType)}`}>
                                {route.fundingType === 'FULL_SCHOLARSHIP' && <Sparkles size={12} />}
                                {route.fundingType.replaceAll('_', ' ')}
                              </span>
                            </td>
                          ))}
                        </tr>

                        {/* Location & Deadline */}
                        <tr>
                          <th className="bg-[#f6ecdc] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#3b605b]">
                            <span className="inline-flex items-center gap-1"><Calendar size={13} /> Location & deadline</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#e3d2b8] p-3.5 align-top text-xs text-[#4a3226]">
                              <p className="text-sm font-bold text-[#322118]">{route.location || 'See official source'}</p>
                              <span className="mt-1.5 inline-block border border-[#8fb3ae] bg-[#e7f1ef] px-2 py-0.5 text-[11px] font-bold text-[#254541]">
                                Deadline: {formatDeadline(route.deadline)}
                              </span>
                            </td>
                          ))}
                        </tr>

                        {/* Eligibility Check */}
                        <tr>
                          <th className="bg-[#f6ecdc] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
                            Your status
                          </th>
                          {selectedRoutes.map((route) => {
                            const state = route.eligibility?.state;
                            const cls = state === 'ELIGIBLE'
                              ? 'border-[#3f573a] bg-[#55704e] text-[#fffaf0]'
                              : state === 'NEEDS_CONFIRMATION'
                                ? 'border-[#b57a24] bg-[#f4cd7c] text-[#3a250a]'
                                : 'border-[#94423f] bg-[#b85c57] text-[#fffaf0]';
                            return (
                              <td key={route.id} className="border-l-2 border-[#e3d2b8] p-3.5 align-top">
                                <span className={`inline-block border px-2.5 py-0.5 text-xs font-bold ${cls}`}>
                                  {state?.replaceAll('_', ' ') || 'CONFIRM'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>

                        {/* Stated Entry Expectations */}
                        <tr>
                          <th className="bg-[#f6ecdc] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
                            Entry expectations
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#e3d2b8] p-3.5 align-top">
                              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-[#4a3226] marker:text-[#c96436]">
                                {(route.entryExpectations ?? []).map((item) => <li key={item}>{item}</li>)}
                              </ul>
                            </td>
                          ))}
                        </tr>

                        {/* Evidence Already Held */}
                        <tr className="bg-[#eef5eb]">
                          <th className="bg-[#e1eedc] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#2f452b]">
                            <span className="inline-flex items-center gap-1"><CheckCircle2 size={14} className="text-[#4e6b47]" /> Already held</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#c7dcc0] p-3.5 align-top">
                              {route.academicEvidenceHeld?.length ? (
                                <ul className="space-y-1.5 text-xs text-[#322118]">
                                  {route.academicEvidenceHeld.map((ev) => (
                                    <li key={ev.competencyKey}>
                                      <span className="font-bold text-[#2f452b]">{ev.competencyKey.replaceAll('_', ' ')}: </span>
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
                                <p className="text-xs italic text-[#6d5446]">No mapped competencies recorded yet.</p>
                              )}
                            </td>
                          ))}
                        </tr>

                        {/* Remaining Preparation */}
                        <tr className="bg-[#fdf4e3]">
                          <th className="bg-[#f8e7c7] p-3.5 align-top text-xs font-bold uppercase tracking-wider text-[#6e3b14]">
                            <span className="inline-flex items-center gap-1"><AlertTriangle size={14} className="text-[#c96436]" /> To prepare</span>
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#ebd4ab] p-3.5 align-top">
                              {route.remainingPreparation?.length ? (
                                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-5 text-[#4a3226] marker:text-[#c96436]">
                                  {route.remainingPreparation.map((item) => <li key={item}>{item}</li>)}
                                </ul>
                              ) : (
                                <p className="text-xs font-bold text-[#466141]">Mapped preparation items are documented.</p>
                              )}
                            </td>
                          ))}
                        </tr>

                        {/* Official Source */}
                        <tr className="bg-[#f6ecdc]">
                          <th className="p-3.5 align-middle text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
                            Official link
                          </th>
                          {selectedRoutes.map((route) => (
                            <td key={route.id} className="border-l-2 border-[#e3d2b8] p-3.5 align-middle">
                              <a
                                href={route.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 border-2 border-[#5b3d2e] bg-[#c96436] px-3.5 py-1.5 text-xs font-bold text-[#fffaf0] shadow-[2px_2px_0_#6d4432] transition hover:bg-[#b5552b]"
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
