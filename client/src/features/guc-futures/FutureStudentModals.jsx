import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Compass, ExternalLink, GraduationCap, LoaderCircle, Plus, Scale, X } from 'lucide-react';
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

function fundingBadgeClass(fundingType) {
  if (fundingType === 'FULL_SCHOLARSHIP') return 'border-emerald-700 bg-emerald-50 text-emerald-900';
  if (fundingType === 'PARTIAL_SCHOLARSHIP' || fundingType === 'STIPEND' || fundingType === 'PAID') {
    return 'border-amber-700 bg-amber-50 text-amber-950';
  }
  return 'border-[#6d4432]/60 bg-[#fff1d6] text-stone-800';
}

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

  const fullScholarshipTitles = selectedRoutes
    .filter((r) => r.fundingType === 'FULL_SCHOLARSHIP')
    .map((r) => r.title);

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-4 py-4 sm:px-8 sm:py-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="text-sm font-bold uppercase tracking-wider text-[#506047] hover:underline">
            ← Café menu
          </button>
          <span className="border border-amber-700/60 bg-[#fff8ea] px-3 py-1 text-xs font-semibold text-amber-950">
            {data?.disclaimer || 'Comparison of stated expectations and recorded preparation only — never predicts admission.'}
          </span>
        </div>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="gf-pixel-label flex items-center gap-1.5 text-xs font-bold text-[#506047]">
              <GraduationCap size={15} /> Side-by-side comparison
            </p>
            <h1 className="mt-0.5 text-stone-950">Postgraduate route comparison</h1>
            <p className="mt-1 max-w-3xl text-sm text-stone-700">
              Select up to 3 routes below to compare funding, deadlines, entry expectations, evidence you already hold, and what’s left to prepare.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="border-2 border-[#2c201b] bg-[#fff1d6] px-3 py-1 text-xs font-bold text-stone-900">
              Comparing {selectedRoutes.length} / 3
            </span>
            {selectedRoutes.length > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="border-2 border-[#6d4432] bg-[#fff8ea] px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-amber-100"
              >
                Clear
              </button>
            )}
          </div>
        </header>

        {loading ? (
          <div className="h-72 animate-pulse border-2 border-[#6d4432] bg-[#fff8ea]" />
        ) : routes.length === 0 ? (
          <div className="gf-pixel-panel bg-[#fff8ea] p-8 text-center text-sm text-stone-700">
            <Compass className="mx-auto mb-2 text-[#506047]" size={28} />
            No published postgraduate, scholarship, research, or exchange routes are available yet.
          </div>
        ) : (
          <>
            {/* STEP 1: Compact Route Selector */}
            <section className="gf-pixel-panel bg-[#fff8ea] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#6d4432]/35 pb-3">
                <h2 className="text-stone-950">1. Choose routes to compare (max 3)</h2>
                <div className="flex flex-wrap gap-1.5">
                  {POSTGRAD_GROUPS.map((group) => {
                    const count = group.types ? routes.filter((r) => group.types.includes(r.routeType)).length : routes.length;
                    const active = groupKey === group.key;
                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => setGroupKey(group.key)}
                        className={`border-2 px-2.5 py-1 text-xs font-bold transition ${
                          active
                            ? 'border-[#2c201b] bg-[#506047] text-white'
                            : 'border-[#6d4432]/60 bg-[#fff1d6] text-stone-800 hover:bg-amber-100'
                        }`}
                      >
                        {group.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibleCatalog.length === 0 ? (
                <p className="mt-3 text-sm text-stone-600">No routes in this category yet. Switch tabs above to browse other routes.</p>
              ) : (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleCatalog.map((route) => {
                    const isSelected = selectedIds.includes(route.id);
                    const disabled = !isSelected && selectedIds.length >= 3;
                    return (
                      <button
                        key={route.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleRoute(route.id)}
                        className={`flex items-start justify-between gap-2.5 border-2 p-3 text-left transition ${
                          isSelected
                            ? 'border-[#2c201b] bg-[#dceee2] shadow-[3px_3px_0_#506047]'
                            : 'border-[#6d4432]/50 bg-[#fff1d6]/80 hover:border-[#2c201b] hover:bg-[#fff1d6]'
                        } disabled:cursor-not-allowed disabled:opacity-45`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                            {route.routeType.replaceAll('_', ' ')} · {route.location || 'International'}
                          </p>
                          <p className="mt-0.5 text-sm font-bold leading-snug text-stone-950">{route.title}</p>
                          <span className={`mt-1.5 inline-block border px-1.5 py-0.5 text-[10px] font-bold ${fundingBadgeClass(route.fundingType)}`}>
                            {route.fundingType.replaceAll('_', ' ')}
                          </span>
                        </div>
                        <span
                          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center border-2 ${
                            isSelected ? 'border-[#2c201b] bg-[#506047] text-white' : 'border-[#6d4432] bg-white text-stone-700'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected ? <Check size={14} /> : <Plus size={14} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* STEP 2: True Side-by-Side Comparison Matrix */}
            <section className="gf-pixel-panel bg-[#fff1d6] p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-stone-950">
                  <Scale size={20} className="text-[#506047]" /> 2. Side-by-side comparison
                </h2>
                {fullScholarshipTitles.length > 0 && (
                  <p className="border border-emerald-700/60 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                    Full scholarship option{fullScholarshipTitles.length > 1 ? 's' : ''}: {fullScholarshipTitles.length} of {selectedRoutes.length} selected
                  </p>
                )}
              </div>

              {selectedRoutes.length === 0 ? (
                <div className="mt-4 border-2 border-dashed border-[#6d4432]/50 bg-[#fff8ea] p-8 text-center text-sm text-stone-700">
                  Click any 2 or 3 routes in Step 1 above to compare them side by side here.
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-[#2c201b] bg-[#fff8ea]">
                        <th className="w-40 p-3 align-top text-xs font-bold uppercase tracking-wider text-stone-600">
                          Comparison criteria
                        </th>
                        {selectedRoutes.map((route) => (
                          <th key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                  {route.routeType.replaceAll('_', ' ')}
                                </p>
                                <p className="mt-0.5 text-base font-bold leading-snug text-stone-950">{route.title}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeRoute(route.id)}
                                aria-label={`Remove ${route.title} from comparison`}
                                className="border border-[#6d4432] bg-[#fff1d6] p-1 text-stone-700 hover:bg-rose-50 hover:text-rose-800"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-dashed divide-[#6d4432]/35 bg-[#fff8ea]/80">
                      {/* Funding */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-stone-700">Funding</th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                            <span className={`inline-block border px-2 py-0.5 text-xs font-bold ${fundingBadgeClass(route.fundingType)}`}>
                              {route.fundingType.replaceAll('_', ' ')}
                            </span>
                          </td>
                        ))}
                      </tr>

                      {/* Location & Deadline */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-stone-700">Location & deadline</th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top text-xs text-stone-800">
                            <p className="font-bold text-stone-950">{route.location || 'See official source'}</p>
                            <p className="mt-0.5 text-stone-600">Deadline: {formatDeadline(route.deadline)}</p>
                          </td>
                        ))}
                      </tr>

                      {/* Eligibility Check */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-stone-700">Your status</th>
                        {selectedRoutes.map((route) => {
                          const state = route.eligibility?.state;
                          const cls = state === 'ELIGIBLE'
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                            : state === 'NEEDS_CONFIRMATION'
                              ? 'border-amber-700 bg-amber-50 text-amber-950'
                              : 'border-rose-700 bg-rose-50 text-rose-900';
                          return (
                            <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                              <span className={`inline-block border px-2 py-0.5 text-xs font-bold ${cls}`}>
                                {state?.replaceAll('_', ' ') || 'CONFIRM'}
                              </span>
                            </td>
                          );
                        })}
                      </tr>

                      {/* Stated Entry Expectations */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-stone-700">Entry expectations</th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                            <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-stone-800">
                              {(route.entryExpectations ?? []).map((item) => <li key={item}>{item}</li>)}
                            </ul>
                          </td>
                        ))}
                      </tr>

                      {/* Evidence Already Held */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-emerald-900">
                          <span className="inline-flex items-center gap-1"><CheckCircle2 size={13} /> Already held</span>
                        </th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                            {route.academicEvidenceHeld?.length ? (
                              <ul className="space-y-1.5 text-xs text-stone-800">
                                {route.academicEvidenceHeld.map((ev) => (
                                  <li key={ev.competencyKey}>
                                    <span className="font-bold">{ev.competencyKey.replaceAll('_', ' ')}: </span>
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
                              <p className="text-xs text-stone-500">No mapped competencies recorded yet.</p>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* Remaining Preparation */}
                      <tr>
                        <th className="p-3 align-top text-xs font-bold uppercase tracking-wider text-amber-900">
                          <span className="inline-flex items-center gap-1"><AlertTriangle size={13} /> To prepare</span>
                        </th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-top">
                            {route.remainingPreparation?.length ? (
                              <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-stone-800">
                                {route.remainingPreparation.map((item) => <li key={item}>{item}</li>)}
                              </ul>
                            ) : (
                              <p className="text-xs font-semibold text-emerald-900">Mapped preparation items are documented.</p>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* Official Source */}
                      <tr className="bg-[#fff1d6]/70">
                        <th className="p-3 align-middle text-xs font-bold uppercase tracking-wider text-stone-700">Official link</th>
                        {selectedRoutes.map((route) => (
                          <td key={route.id} className="border-l-2 border-[#6d4432]/30 p-3 align-middle">
                            <a
                              href={route.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#d85f31] px-3 py-1.5 text-xs font-bold text-[#fff1d6] shadow-[2px_2px_0_#6d4432] hover:bg-[#c9532b]"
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
            </section>
          </>
        )}
      </div>
    </section>
  );
}
