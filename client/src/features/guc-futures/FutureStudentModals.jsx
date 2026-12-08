import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Compass, ExternalLink, GraduationCap, LoaderCircle, Scale } from 'lucide-react';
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

export function PostgraduateRoutesView({ data, loading, onBack }) {
  const [filterType, setFilterType] = useState('ALL');
  const routes = data?.routes ?? [];
  const filtered = filterType === 'ALL' ? routes : routes.filter((route) => route.routeType === filterType);
  const routeTypes = ['ALL', 'MASTERS', 'PHD', 'SCHOLARSHIP', 'EXCHANGE', 'RESEARCH'];

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-5 py-5 sm:px-8 sm:py-7">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button>
        <header className="gf-pixel-panel bg-[#fff1d6] p-6">
          <p className="gf-pixel-label flex items-center gap-2 text-xs font-bold text-[#506047]"><GraduationCap size={16} /> Postgraduate, research & exchange comparison</p>
          <h1 className="mt-2 text-3xl font-bold text-stone-950">Postgraduate route comparison</h1>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-stone-700">
            Compare stated entry expectations, funding types, locations, deadlines, academic evidence you already hold, and remaining preparation across Master’s, PhD, scholarship, exchange, and research directions.
          </p>
          <p className="mt-2 border-l-4 border-amber-700 bg-[#fff8ea] px-3 py-2 text-xs font-semibold text-amber-950">
            {data?.disclaimer || 'Comparison of stated expectations and recorded preparation only. GUC Futures never predicts or guarantees admission.'}
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {routeTypes.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={`border-2 px-3 py-1.5 font-mono text-xs font-bold ${filterType === type ? 'border-[#2c201b] bg-[#506047] text-white shadow-[2px_2px_0_#6d4432]' : 'border-[#6d4432] bg-[#fff8ea] text-[#2c201b]'}`}
            >
              {type === 'ALL' ? `All routes (${routes.length})` : type.replaceAll('_', ' ')}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2"><div className="h-56 animate-pulse border-2 border-[#6d4432] bg-[#fff8ea]" /><div className="h-56 animate-pulse border-2 border-[#6d4432] bg-[#fff8ea]" /></div>
        ) : filtered.length === 0 ? (
          <div className="gf-pixel-panel bg-[#fff8ea] p-8 text-center text-sm text-stone-700">
            <Compass className="mx-auto mb-2 text-[#506047]" size={28} />
            No published postgraduate, scholarship, exchange, or research routes match this filter right now.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((route) => (
              <article key={route.id} className="gf-pixel-panel flex flex-col justify-between bg-[#fff8ea] p-5">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800">{route.routeType.replaceAll('_', ' ')} · {route.gucRelationship.replaceAll('_', ' ')}</p>
                      <h2 className="mt-1 text-xl font-bold text-stone-950">{route.title}</h2>
                    </div>
                    <span className="border border-[#6d4432] bg-[#fff1d6] px-2.5 py-1 font-mono text-[0.68rem] font-bold text-stone-900">
                      {route.fundingType.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="border border-dashed border-[#b47a3d] bg-[#fff1d6] p-2.5">
                      <span className="font-mono font-bold uppercase text-amber-900">Location: </span>
                      <span className="text-stone-900">{route.location || 'See official source'}</span>
                    </div>
                    <div className="border border-dashed border-[#b47a3d] bg-[#fff1d6] p-2.5">
                      <span className="font-mono font-bold uppercase text-amber-900">Deadline: </span>
                      <span className="text-stone-900">{route.deadline ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(route.deadline)) : 'See official source'}</span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-mono text-xs font-bold uppercase text-stone-700">Stated entry expectations</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-stone-800">
                      {route.entryExpectations.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>

                  <div className="mt-4">
                    <h3 className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-emerald-900"><CheckCircle2 size={14} /> Academic evidence already held</h3>
                    {route.academicEvidenceHeld.length ? (
                      <ul className="mt-1.5 space-y-1.5 text-xs text-stone-800">
                        {route.academicEvidenceHeld.map((ev) => (
                          <li key={ev.competencyKey}>
                            <span className="font-bold">{ev.competencyKey.replaceAll('_', ' ')}: </span>
                            {ev.sources.map((src, idx) => {
                              const badge = evidenceSourceBadge(src.kind);
                              return <span key={idx} className={`mr-1 inline-block border px-1.5 py-0.5 text-[0.65rem] font-bold ${badge.className}`}>{badge.label} · {src.label}</span>;
                            })}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-stone-600">No mapped competency evidence recorded yet for this route.</p>
                    )}
                  </div>

                  <div className="mt-4">
                    <h3 className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-amber-900"><AlertTriangle size={14} /> Remaining preparation</h3>
                    {route.remainingPreparation.length ? (
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-stone-800">
                        {route.remainingPreparation.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-emerald-900">Mapped preparation items are currently documented. Confirm official provider details before applying.</p>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#6d4432]/40 pt-3">
                  <span className="text-xs font-semibold text-stone-700">
                    Eligibility check: <strong>{route.eligibility?.state?.replaceAll('_', ' ')}</strong>
                  </span>
                  <a href={route.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#d85f31] px-3 py-1.5 text-xs font-bold text-[#fff1d6] shadow-[2px_2px_0_#6d4432]">
                    Official source <ExternalLink size={14} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
