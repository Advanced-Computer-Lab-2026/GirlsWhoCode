import { useEffect, useMemo, useState } from 'react';
import { Award, Bookmark, BriefcaseBusiness, ChevronLeft, ChevronRight, Coffee, Compass, ExternalLink, LoaderCircle, PackageOpen, Plus, ShieldCheck, Sparkles, ThermometerSun, X } from 'lucide-react';
import api from '../lib/api.js';
import { useAuth } from '../context/useAuth.js';
import { useLocation, useNavigate } from 'react-router-dom';
import FutureHotChocolateOnboarding from '../features/guc-futures/FutureHotChocolateOnboarding.jsx';
import { FutureRecipeCard } from '../features/guc-futures/FutureRecipeCard.jsx';
import opportunityChalkboard from '../assets/guc-futures/opportunity-chalkboard.png';
import baristaPrepCounter from '../assets/guc-futures/barista-prep-counter.png';
import serviceTicket from '../assets/guc-futures/service-ticket.png';
import pathwayCounter from '../assets/guc-futures/pathway-counter.png';
import pantryShelfPixel from '../assets/guc-futures/pantry-shelf-pixel.png';
import cafeStorefront from '../assets/guc-futures/cafe-storefront.png';
import cafeMenuInterior from '../assets/guc-futures/cafe-menu-interior.png';

function freshnessFor(opportunity) {
  const reviewDate = opportunity.applicationDeadline || opportunity.expiresAt;
  if (!reviewDate) return { label: 'Freshness unlisted', className: 'bg-stone-100 text-stone-700' };
  const days = Math.ceil((new Date(reviewDate).getTime() - Date.now()) / 86400000);
  if (days <= 7) return { label: 'Deadline soon', className: 'bg-amber-50 text-amber-900' };
  return { label: 'Fresh listing', className: 'bg-emerald-50 text-emerald-800' };
}

function PreparationTicket({ pathways, savedPathwayIds, academicEvidence, onClose }) {
  const saved = pathways.filter((pathway) => savedPathwayIds.has(pathway.id));
  const stageStatus = (coveredCount, total, threshold) => total > 0 && coveredCount >= threshold;
  return <div role="dialog" aria-modal="true" aria-label="Preparation ticket" className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4" onClick={onClose}>
    <section className="relative max-h-[90vh] w-full max-w-4xl overflow-auto border-[3px] border-[#2c201b] bg-[repeating-linear-gradient(180deg,#fff1d6_0px,#fff1d6_34px,#e7cfa0_35px,#fff1d6_37px)] shadow-[8px_8px_0_#6d4432]" onClick={(event) => event.stopPropagation()}>
      <div className="relative z-10 min-h-[390px] px-[11%] pb-[8%] pt-[10%]"><button type="button" onClick={onClose} className="absolute right-[8%] top-[7%] border-2 border-[#2c201b] bg-[#fff1d6] px-2 py-1 font-mono text-xs font-bold">TUCK AWAY ×</button><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Order in progress</p><h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><Coffee size={20} className="text-amber-700" /> Your preparation ticket</h2><p className="mt-1 text-sm text-stone-700">A private guide based on saved directions and evidence mapped to your record. It never changes your schedule or graduation plan.</p>{saved.length === 0 ? <p className="mt-4 text-sm text-stone-600">Save one or more directions to see the next preparation ingredients.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-2">{saved.map((pathway) => { const covered = pathway.competencyKeys.filter((key) => academicEvidence.some((item) => item.competencyKey === key)); const remaining = pathway.competencyKeys.filter((key) => !covered.includes(key)); const total = pathway.competencyKeys.length; const stages = [{ label: 'Foundation', ready: stageStatus(covered.length, total, 1) }, { label: 'Experience-ready', ready: stageStatus(covered.length, total, Math.max(1, Math.ceil(total / 2))) }, { label: 'Postgraduate-ready', ready: stageStatus(covered.length, total, total) }]; return <article key={pathway.id} className="border-t-2 border-dashed border-amber-800/30 pt-3"><h3 className="font-bold text-stone-900">{pathway.title}</h3><p className="mt-1 text-sm leading-5 text-stone-700">{covered.length === total ? 'Ready to serve: mapped foundations are present.' : `Preparation: ${covered.length}/${total} ingredients in place.`}</p><div className="mt-2 flex flex-wrap gap-1.5">{stages.map((stage) => <span key={stage.label} className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${stage.ready ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-amber-800/30 bg-white/50 text-stone-600'}`}>{stage.ready ? '✓ ' : '○ '}{stage.label}</span>)}</div>{remaining.length > 0 && <p className="mt-1 text-xs text-stone-600">Next: {remaining.slice(0, 2).join(' · ')}</p>}<p className="mt-1 text-[11px] text-stone-500">Planning milestones only — not a course assignment or official schedule.</p></article>; })}</div>}</div>
    </section>
  </div>;
}

const pathwayGuides = {
  'AI & Data Career': {
    focus: 'This direction is for students who enjoy using data, code, and analytical thinking to answer real questions and build intelligent systems. It is broader than one job title: it can lead toward analytics, data engineering, machine learning, business intelligence, and AI-focused postgraduate study.',
    possibilities: ['Data analyst or business-intelligence analyst', 'Data engineer or analytics engineer', 'Machine-learning or AI engineer', 'Research assistant or postgraduate AI/data route'],
    build: ['Strengthen programming, mathematics, statistics, and data-analysis foundations.', 'Create a small portfolio: dashboards, data stories, prediction models, or data-cleaning projects.', 'Look for GUC-approved internships, research exposure, competitions, and relevant electives.'],
  },
};

const readableKey = (key) => key.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

function PathwayDetail({ pathway, evidenceKeys, saved, saving, isAdvising, shared, onSave, onShare, onClose }) {
  const matched = pathway.competencyKeys.filter((key) => evidenceKeys.has(key));
  const guide = pathwayGuides[pathway.title];
  return <div role="dialog" aria-modal="true" aria-label={`${pathway.title} pathway details`} className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/55 p-4" onClick={onClose}>
    <article className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] border-[3px] border-[#2c201b] bg-[#fff8ea] p-6 shadow-[8px_8px_0_#6d4432] sm:p-8" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-4"><div><p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Your future direction</p><h2 className="mt-2 text-2xl font-bold text-stone-950">{pathway.title}</h2></div><button type="button" onClick={onClose} className="rounded-full border-2 border-[#2c201b] px-3 py-1 font-mono text-xs font-bold text-[#2c201b]">× Close</button></div>
      <p className="mt-5 leading-7 text-stone-700">{guide?.focus ?? pathway.summary}</p>
      <section className="mt-6"><h3 className="font-bold text-stone-900">Skills to stir in</h3><div className="mt-2 flex flex-wrap gap-2">{pathway.competencyKeys.map((key) => <span key={key} className={`rounded-full px-3 py-1 text-xs font-bold ${evidenceKeys.has(key) ? 'bg-emerald-100 text-emerald-900' : 'border border-dashed border-amber-400 bg-white text-stone-700'}`}>{readableKey(key)}{evidenceKeys.has(key) ? ' · mapped' : ''}</span>)}</div><p className="mt-2 text-sm text-stone-600">{matched.length}/{pathway.competencyKeys.length} currently supported by your record.</p></section>
      {(guide?.possibilities?.length || pathway.futureRoutes?.length) && <section className="mt-5"><h3 className="font-bold text-stone-900">Possible directions</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">{(guide?.possibilities ?? pathway.futureRoutes).map((item) => <li key={item}>{item}</li>)}</ul></section>}
      {(guide?.build?.length || pathway.suggestedExperiences?.length) && <section className="mt-5"><h3 className="font-bold text-stone-900">How to build toward it</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">{(guide?.build ?? pathway.suggestedExperiences).map((item) => <li key={item}>{item}</li>)}</ul></section>}
      {pathway.futureRoutes?.length > 0 && <section className="mt-5"><h3 className="font-bold text-stone-900">Where this can lead</h3><div className="mt-2 flex flex-wrap gap-2">{pathway.futureRoutes.map((route) => <span key={route} className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">{route}</span>)}</div></section>}
      <div className="mt-7 flex flex-wrap items-center gap-3"><button type="button" onClick={onSave} disabled={saving} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-60 ${saved ? 'border border-emerald-700 bg-emerald-50 text-emerald-900' : 'bg-stone-900 text-white'}`}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved to my futures' : 'Save this pathway'}</button>{saved && isAdvising && <button type="button" onClick={onShare} className="text-sm font-bold text-amber-900 hover:underline">{shared ? 'Keep private from advisor' : 'Share with advisor'}</button>}</div>
    </article>
  </div>;
}

function PathwayCarousel({ pathways, loading, evidenceKeys, savedPathwayIds, savingId, isAdvising, sharedPathwayIds, onSave, onShare, onBack }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [slideDirection, setSlideDirection] = useState('next');
  const perPage = 3;
  const pageCount = Math.max(1, Math.ceil(pathways.length / perPage));
  const visible = pathways.slice(page * perPage, page * perPage + perPage);
  const changePage = (direction) => { setSlideDirection(direction > 0 ? 'next' : 'previous'); setPage((current) => (current + direction + pageCount) % pageCount); };
  return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden bg-transparent px-5 py-5 sm:px-8 sm:py-7"><style>{`@keyframes gf-pathway-slide-next { from { opacity:0; transform:translateX(72px); } to { opacity:1; transform:translateX(0); } } @keyframes gf-pathway-slide-previous { from { opacity:0; transform:translateX(-72px); } to { opacity:1; transform:translateX(0); } } .gf-pathway-slide-next { animation:gf-pathway-slide-next .45s cubic-bezier(.22,1,.36,1) both; } .gf-pathway-slide-previous { animation:gf-pathway-slide-previous .45s cubic-bezier(.22,1,.36,1) both; } @media (prefers-reduced-motion: reduce) { .gf-pathway-slide-next,.gf-pathway-slide-previous { animation:none; } }`}</style>
    <div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col"><button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button><header className="relative mt-3 min-h-[180px] w-full overflow-hidden rounded-[1.6rem] border-[3px] border-[#5b3829] bg-[#fff1cf] shadow-[0_6px_0_rgba(83,48,27,0.35)]"><div aria-hidden="true" className="absolute inset-x-7 top-3 border-t-2 border-dashed border-amber-800/45" /><div aria-hidden="true" className="absolute inset-x-7 bottom-3 border-t-2 border-dashed border-amber-800/45" /><div className="relative z-10 flex min-h-[180px] flex-col items-center justify-center px-[13%] py-9 text-center"><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Choose a future direction</p><h1 id="guc-futures-pathways" className="mt-2 text-3xl font-bold text-stone-950 sm:text-4xl">Pathways to explore</h1><p className="mt-3 max-w-5xl text-sm leading-6 text-stone-800 sm:text-base">A pathway is a broad direction—career, research, postgraduate study, international exposure, or entrepreneurship. Open a mug to see the skills, experiences, and real GUC routes that can help you move toward it.</p></div></header>
      {loading ? <div className="mx-auto mt-8 grid w-full max-w-6xl flex-1 grid-cols-1 gap-5 md:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="min-h-[440px] animate-pulse rounded-[3rem] bg-amber-100/75" />)}</div> : pathways.length === 0 ? <div className="m-auto max-w-lg rounded-2xl border border-dashed border-stone-300 bg-white/80 p-8 text-center text-stone-600">GUC is preparing the pathway menu.</div> : <><div className="relative mx-auto w-full flex-1 py-3"><img aria-hidden="true" src={pathwayCounter} alt="" className="pointer-events-none absolute inset-x-[14%] bottom-[1%] h-[18%] w-[72%] object-fill drop-shadow-xl" /><div className="relative z-10 grid h-full w-full items-end gap-3 md:grid-cols-[auto_1fr_auto]"><button type="button" aria-label="Previous pathways" onClick={() => changePage(-1)} disabled={pageCount === 1} className="hidden justify-self-center rounded-full border-2 border-amber-800 bg-[#fff8ea]/95 p-3 text-amber-950 disabled:opacity-30 md:block"><ChevronLeft /></button><div key={`${page}-${slideDirection}`} className={`grid min-h-0 grid-cols-1 items-end justify-items-center gap-3 pb-[1%] sm:grid-cols-2 xl:grid-cols-3 ${slideDirection === 'next' ? 'gf-pathway-slide-next' : 'gf-pathway-slide-previous'}`}>{visible.map((pathway) => <FutureRecipeCard key={pathway.id} pathway={pathway} evidenceKeys={evidenceKeys} saved={savedPathwayIds.has(pathway.id)} saving={savingId === pathway.id} isAdvising={isAdvising} shared={sharedPathwayIds.has(pathway.id)} onSave={() => onSave(pathway.id)} onShare={() => onShare(pathway.id)} onOpen={() => setSelected(pathway)} large />)}</div><button type="button" aria-label="Next pathways" onClick={() => changePage(1)} disabled={pageCount === 1} className="hidden justify-self-center rounded-full border-2 border-amber-800 bg-[#fff8ea]/95 p-3 text-amber-950 disabled:opacity-30 md:block"><ChevronRight /></button></div></div>{pageCount > 1 && <div className="flex justify-center gap-2 pb-1">{Array.from({ length: pageCount }, (_, index) => <button key={index} type="button" aria-label={`Show pathway group ${index + 1}`} onClick={() => { setSlideDirection(index > page ? 'next' : 'previous'); setPage(index); }} className={`h-2.5 rounded-full transition-all ${page === index ? 'w-8 bg-amber-700' : 'w-2.5 bg-amber-200'}`} />)}</div>}</>}
      {selected && <PathwayDetail pathway={selected} evidenceKeys={evidenceKeys} saved={savedPathwayIds.has(selected.id)} saving={savingId === selected.id} isAdvising={isAdvising} shared={sharedPathwayIds.has(selected.id)} onSave={() => onSave(selected.id)} onShare={() => onShare(selected.id)} onClose={() => setSelected(null)} />}
    </div>
  </section>;
}

function OpportunityDetail({ opportunity, trackingId, onTrack, onClose }) {
  const needsConfirmation = opportunity.eligibility?.state === 'NEEDS_CONFIRMATION';
  const eligible = opportunity.eligibility?.state === 'ELIGIBLE';
  const status = eligible ? 'You appear eligible' : needsConfirmation ? 'Information to confirm' : 'Eligibility check';
  return <div role="dialog" aria-modal="true" aria-label={`${opportunity.title} details`} className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/65 p-4" onClick={onClose}>
    <article className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border-[3px] border-[#2c201b] bg-[#fff1d6] p-6 shadow-[8px_8px_0_#6d4432] sm:p-8" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-4"><div><p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-amber-800">GUC-verified opportunity</p><h2 className="mt-2 text-2xl font-bold text-stone-950">{opportunity.title}</h2></div><button type="button" onClick={onClose} className="border-2 border-[#2c201b] bg-[#fff8ea] px-3 py-1 font-mono text-xs font-bold text-[#2c201b]">TUCK AWAY ×</button></div>
      <p className="mt-5 leading-7 text-stone-700">{opportunity.summary}</p>
      <section className="mt-4 border-l-4 border-emerald-700 bg-emerald-50/75 p-4"><h3 className="font-bold text-emerald-950">Why this was matched</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-emerald-900">{(opportunity.matchingReasons ?? []).map((reason) => <li key={reason}>{reason}</li>)}</ul></section>
      <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="border-2 border-dashed border-[#b47a3d] bg-[#fff8ea] p-3"><p className="font-mono text-[0.7rem] font-bold uppercase tracking-wider text-amber-800">Location</p><p className="mt-1 text-sm font-semibold text-stone-900">{[opportunity.city, opportunity.country].filter(Boolean).join(', ') || 'See official source'}</p></div><div className="border-2 border-dashed border-[#b47a3d] bg-[#fff8ea] p-3"><p className="font-mono text-[0.7rem] font-bold uppercase tracking-wider text-amber-800">Deadline</p><p className="mt-1 text-sm font-semibold text-stone-900">{opportunity.applicationDeadline ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(opportunity.applicationDeadline)) : 'Check the official source'}</p></div></div>
      <section className="mt-5 border-l-4 border-amber-700 bg-[#fff8ea] p-4"><h3 className="font-bold text-stone-900">{status}</h3><p className="mt-1 text-sm leading-6 text-stone-700">{opportunity.eligibility?.reasons?.[0] || (needsConfirmation ? 'The listing does not contain enough official information to decide this automatically. Confirm the requirements in the official source before applying.' : 'This is guidance only; the official source makes the final eligibility decision.')}</p>{needsConfirmation && <p className="mt-2 text-xs font-semibold text-amber-950">“Needs confirmation” never means rejected—it means we do not have enough verified information in your record or in the listing.</p>}</section>
      <div className="mt-6 flex flex-wrap items-center gap-3"><a className="inline-flex items-center gap-2 border-2 border-[#2c201b] bg-[#d85f31] px-4 py-2.5 text-sm font-bold text-[#fff1d6] shadow-[3px_3px_0_#6d4432] hover:translate-y-0.5 hover:shadow-none" href={opportunity.sourceUrl} target="_blank" rel="noreferrer">Open official source <ExternalLink size={16} /></a><label className="text-sm font-bold text-stone-800">My progress<select value={opportunity.trackingStatus ?? ''} onChange={(event) => onTrack(opportunity, event.target.value || 'INTERESTED')} className="ml-2 border-2 border-[#2c201b] bg-[#fff8ea] px-2 py-1 font-normal" disabled={trackingId === opportunity.id}><option value="">Not tracking</option>{['INTERESTED','PREPARING','APPLIED_EXTERNALLY','INTERVIEWING','OFFERED','DECLINED','CLOSED'].map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label></div>
    </article>
  </div>;
}

function OpportunitiesCarousel({ opportunities, loading, trackingId, onTrack, onBack }) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const perPage = 3;
  const pageCount = Math.max(1, Math.ceil(opportunities.length / perPage));
  const visible = opportunities.slice(page * perPage, page * perPage + perPage);
  const move = (direction) => setPage((current) => (current + direction + pageCount) % pageCount);
return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7"><div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col"><button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button><header className="mt-3 text-center"><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Matched and verified by GUC</p><h1 id="guc-futures-opportunities" className="mt-2 text-3xl font-bold text-stone-950 sm:text-4xl">Opportunities on the board</h1><p className="mx-auto mt-3 max-w-3xl text-sm leading-6 text-stone-700">This board hides listings that conflict with your recorded semester, major, GPA, or student type. Open a listing to see why it was matched and whether any skill or language detail still needs confirmation.</p></header>{loading ? <div className="m-auto h-80 w-full max-w-5xl animate-pulse bg-emerald-950/75" /> : opportunities.length === 0 ? <div className="relative m-auto min-h-[360px] w-full max-w-6xl overflow-hidden"><img aria-hidden="true" src={opportunityChalkboard} alt="" className="absolute inset-0 h-full w-full object-fill" /><div className="relative z-10 flex min-h-[360px] flex-col items-center justify-center px-[16%] text-center text-amber-50"><p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-amber-200">Today’s specials</p><h2 className="mt-3 font-serif text-2xl font-bold">No current matches are brewing</h2><p className="mt-3 max-w-md text-sm leading-6">There are no currently published opportunities that match the academic information in your record. Add private evidence or revisit after your record is updated.</p></div></div> : <div className="relative mx-auto mt-5 flex w-full max-w-7xl flex-1 items-center"><img aria-hidden="true" src={opportunityChalkboard} alt="" className="absolute inset-0 h-full w-full object-fill" /><button type="button" aria-label="Previous opportunities" onClick={() => move(-1)} disabled={pageCount === 1} className="relative z-20 ml-3 hidden border-2 border-[#f7dfb3] bg-[#2c201b] p-3 text-[#fff1d6] disabled:opacity-30 md:block"><ChevronLeft /></button><div className="relative z-10 grid w-full grid-cols-1 gap-4 px-[13%] py-[13%] md:grid-cols-3">{visible.map((opportunity) => { const needsConfirmation = opportunity.eligibility?.state === 'NEEDS_CONFIRMATION'; return <button type="button" key={opportunity.id} onClick={() => setSelected(opportunity)} className="min-h-[215px] border-2 border-[#f7dfb3] bg-[#fff1d6] p-4 text-left shadow-[4px_4px_0_#2c201b] transition hover:-translate-y-1 hover:bg-[#fff8ea]"><p className="font-mono text-[0.68rem] font-bold uppercase tracking-wider text-amber-800">{opportunity.type.replaceAll('_', ' ')}</p><h2 className="mt-3 text-lg font-bold leading-6 text-stone-950">{opportunity.title}</h2><p className="mt-3 text-sm text-stone-600">{opportunity.matchingReasons?.[0] ?? 'Matched to your recorded profile.'}</p><span className={`mt-5 inline-flex border px-2 py-1 text-xs font-bold ${needsConfirmation ? 'border-amber-700 bg-amber-50 text-amber-950' : 'border-emerald-700 bg-emerald-50 text-emerald-900'}`}>{needsConfirmation ? 'One detail to confirm' : 'View match'}</span></button>; })}</div><button type="button" aria-label="Next opportunities" onClick={() => move(1)} disabled={pageCount === 1} className="relative z-20 mr-3 hidden border-2 border-[#f7dfb3] bg-[#2c201b] p-3 text-[#fff1d6] disabled:opacity-30 md:block"><ChevronRight /></button></div>}{pageCount > 1 && <div className="mt-3 flex justify-center gap-2">{Array.from({ length: pageCount }, (_, index) => <button key={index} type="button" onClick={() => setPage(index)} aria-label={`Show opportunity group ${index + 1}`} className={`h-2.5 transition-all ${page === index ? 'w-8 bg-amber-700' : 'w-2.5 bg-amber-200'}`} />)}</div>}{selected && <OpportunityDetail opportunity={selected} trackingId={trackingId} onTrack={onTrack} onClose={() => setSelected(null)} />}</div></section>;
}

function EvidenceShelf({ evidence, loading, onOpenForm, onRetire, onBack, busy, showForm, form, setForm, onSubmit, onCloseForm }) {
  return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7"><div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col"><button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button><header className="mt-3 flex flex-wrap items-end justify-between gap-4"><div><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Private by default</p><h1 className="mt-2 text-3xl font-bold text-stone-950 sm:text-4xl">Your pantry shelf</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-stone-700">Keep projects, certificates, and experience that help tell your story. These are self-reported and never change your academic record.</p></div><button type="button" onClick={onOpenForm} className="border-2 border-[#2c201b] bg-[#506047] px-4 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432]">+ Add evidence</button></header><div className="relative mt-5 flex-1 overflow-hidden border-[3px] border-[#2c201b] bg-[#f8f2e6] shadow-[6px_6px_0_#6d4432]"><img aria-hidden="true" src={pantryShelfPixel} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill" /><div className="relative z-10 grid min-h-[calc(100vh-20rem)] content-center gap-5 px-[11%] py-[7%] md:grid-cols-2">{loading ? <div className="col-span-full h-40 animate-pulse bg-white/70" /> : evidence.length === 0 ? <div className="col-span-full mx-auto max-w-lg border-2 border-dashed border-[#6d4432] bg-[#fff1d6]/95 p-6 text-center text-stone-700">Your shelf is ready for its first item. Add a project, certification, or experience whenever you want.</div> : evidence.map((item) => <article key={item.id} className="border-2 border-[#6d4432] bg-[#fff8ea]/95 p-4 shadow-[3px_3px_0_#2c201b]"><p className="font-mono text-[0.68rem] font-bold uppercase tracking-wider text-[#506047]">{item.type.replaceAll('_', ' ')} · self-reported</p><h2 className="mt-2 text-lg font-bold text-stone-950">{item.title}</h2>{item.completedOn && <p className="mt-1 text-sm text-stone-600">Added {new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(item.completedOn))}</p>}<button type="button" disabled={busy} onClick={() => onRetire(item.id)} className="mt-4 border-b-2 border-[#6d4432] font-mono text-xs font-bold text-[#5b3829]">REMOVE FROM SHELF</button></article>)}</div></div></div>{showForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2c201b]/60 p-4"><form onSubmit={onSubmit} className="gf-pixel-panel w-full max-w-xl bg-[#fff1d6] p-5"><div className="flex justify-between gap-3"><div><p className="gf-pixel-label text-xs font-bold text-[#506047]">New shelf item</p><h2 className="mt-1 text-xl font-bold text-stone-900">Add private evidence</h2></div><button type="button" onClick={onCloseForm} className="font-mono text-sm font-bold">×</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Type<select value={form.type} onChange={(e) => setForm((current) => ({ ...current, type: e.target.value }))} className="mt-1 w-full px-3 py-2"><option value="PROJECT">Project</option><option value="CERTIFICATION">Certification</option><option value="EXTERNAL_EXPERIENCE">External experience</option></select></label><label className="text-sm font-semibold">Title<input required value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label><label className="text-sm font-semibold">Completion date<input type="date" value={form.completedOn} onChange={(e) => setForm((current) => ({ ...current, completedOn: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label><label className="text-sm font-semibold">Source link<input type="url" value={form.sourceUrl} onChange={(e) => setForm((current) => ({ ...current, sourceUrl: e.target.value }))} className="mt-1 w-full px-3 py-2" /></label><label className="text-sm font-semibold sm:col-span-2">Related competencies<input value={form.competencyKeys} onChange={(e) => setForm((current) => ({ ...current, competencyKeys: e.target.value }))} className="mt-1 w-full px-3 py-2" placeholder="Comma-separated, optional" /></label></div><button disabled={busy} className="mt-5 border-2 border-[#2c201b] bg-[#506047] px-4 py-2 text-sm font-bold text-white">Save to shelf</button></form></div>}</section>;
}

function PrepCounter({ loading, academicEvidence, onBack, onOpenTicket }) {
  return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7"><div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col"><button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button><header className="mt-3 flex flex-wrap items-end justify-between gap-4"><div><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Skills & preparation</p><h1 className="mt-2 text-3xl font-bold text-stone-950 sm:text-4xl">Barista prep counter</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-stone-700">See the courses and evidence that support each competency. Open your prep note for the next steps in the pathways you saved.</p></div><button type="button" onClick={onOpenTicket} className="border-2 border-[#2c201b] bg-[#fff1d6] px-4 py-2.5 font-mono text-xs font-bold text-[#5b3829] shadow-[3px_3px_0_#6d4432] transition hover:-translate-y-0.5">OPEN MY PREP NOTE ↗</button></header><div className="relative mt-5 flex min-h-[calc(100vh-19rem)] flex-1 items-center overflow-hidden border-[3px] border-[#2c201b] bg-[#f8f2e6] shadow-[6px_6px_0_#6d4432]"><img aria-hidden="true" src={baristaPrepCounter} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" /><div className="relative z-10 mx-auto grid w-[62%] gap-3 py-[13%] md:grid-cols-2 lg:grid-cols-3">{loading ? <div className="col-span-full h-40 animate-pulse bg-white/70" /> : academicEvidence.length === 0 ? <div className="col-span-full border-2 border-dashed border-[#6d4432] bg-[#fff1d6]/95 p-6 text-center text-sm text-stone-700">No mapped academic evidence yet. A coordinator can connect relevant courses to GUC Futures competencies.</div> : academicEvidence.map((item) => <article key={item.competencyKey} className="border-2 border-[#6d4432] bg-[#fff8ea]/95 p-3 shadow-[3px_3px_0_#2c201b]"><h2 className="font-mono text-xs font-bold text-[#506047]">{readableKey(item.competencyKey)}</h2><ul className="mt-2 space-y-1.5 text-xs text-stone-700">{item.sources.slice(0, 3).map((source, index) => <li key={`${source.kind}-${index}`}><span className="mr-1.5 border border-amber-700/35 bg-amber-50 px-1.5 py-0.5 text-[0.62rem] font-bold text-amber-900">{source.kind === 'COMPLETED_COURSE' ? 'Completed' : source.kind === 'CURRENT_COURSE' ? 'Current' : 'Self-reported'}</span>{source.label}</li>)}</ul></article>)}</div></div></div></section>;
}

function UsualOrder({ preferences, setPreferences, onSave, onBack }) {
  return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] overflow-hidden px-5 py-5 sm:px-8 sm:py-7"><div className="mx-auto flex min-h-[calc(100vh-8.5rem)] w-full flex-col"><button type="button" onClick={onBack} className="self-start font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button><form id="guc-futures-preferences" onSubmit={onSave} className="relative mt-4 flex min-h-[calc(100vh-13rem)] flex-1 items-center justify-center overflow-hidden border-[3px] border-[#2c201b] shadow-[6px_6px_0_#6d4432]"><img aria-hidden="true" src={serviceTicket} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" /><div className="relative z-10 w-[62%] text-stone-900"><p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Private preferences</p><h1 className="mt-2 flex items-center gap-2 text-3xl font-bold"><Coffee size={25} className="text-amber-700" /> Your usual order</h1><p className="mt-2 text-sm leading-6 text-stone-700">Private choices that make pathway and opportunity guidance more relevant. They never affect official eligibility.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Favourite fields <span className="font-normal text-stone-500">(comma-separated)</span><input value={preferences.industries} onChange={(event) => setPreferences((current) => ({ ...current, industries: event.target.value }))} className="mt-1.5 w-full border-2 border-[#5b3829] bg-[#fffaf2]/95 px-3 py-2 font-normal" placeholder="e.g. FinTech, AI" /></label><label className="text-sm font-semibold">Places to explore <span className="font-normal text-stone-500">(comma-separated)</span><input value={preferences.locations} onChange={(event) => setPreferences((current) => ({ ...current, locations: event.target.value }))} className="mt-1.5 w-full border-2 border-[#5b3829] bg-[#fffaf2]/95 px-3 py-2 font-normal" placeholder="e.g. Egypt, Germany" /></label><label className="text-sm font-semibold">Preferred work mode<select value={preferences.workMode} onChange={(event) => setPreferences((current) => ({ ...current, workMode: event.target.value }))} className="mt-1.5 w-full border-2 border-[#5b3829] bg-[#fffaf2]/95 px-3 py-2 font-normal"><option value="">No preference</option><option value="ON_SITE">On site</option><option value="HYBRID">Hybrid</option><option value="REMOTE">Remote</option><option value="FLEXIBLE">Flexible</option></select></label><label className="text-sm font-semibold">Comfortable hours/week<input type="number" min="0" max="80" value={preferences.sustainableWeeklyHours} onChange={(event) => setPreferences((current) => ({ ...current, sustainableWeeklyHours: event.target.value }))} className="mt-1.5 w-full border-2 border-[#5b3829] bg-[#fffaf2]/95 px-3 py-2 font-normal" /></label><label className="flex items-end gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={preferences.postgraduateInterest} onChange={(event) => setPreferences((current) => ({ ...current, postgraduateInterest: event.target.checked }))} /> I am considering postgraduate study</label></div><button className="mt-5 border-2 border-[#2c201b] bg-[#506047] px-4 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432]">Save my order</button></div></form></div></section>;
}

export default function GucFuturesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [pathways, setPathways] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [academicEvidence, setAcademicEvidence] = useState([]);
  const [preferences, setPreferences] = useState({ industries: '', locations: '', workMode: '', postgraduateInterest: false, sustainableWeeklyHours: '' });
  const [savedPathwayIds, setSavedPathwayIds] = useState(new Set());
  const [sharedPathwayIds, setSharedPathwayIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [trackingId, setTrackingId] = useState(null);
  const [showEvidenceForm, setShowEvidenceForm] = useState(false);
  const [evidenceSubmitting, setEvidenceSubmitting] = useState(false);
  const [evidenceForm, setEvidenceForm] = useState({ type: 'PROJECT', title: '', completedOn: '', sourceUrl: '', competencyKeys: '' });
  const [error, setError] = useState('');
  const [onboardingReady, setOnboardingReady] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showPreparationTicket, setShowPreparationTicket] = useState(false);
  const onboardingKey = `guc-futures-hot-chocolate-v1:${user?.id ?? user?._id ?? user?.gucEmail ?? user?.email ?? 'student'}`;

  useEffect(() => {
    setShowOnboarding(window.localStorage.getItem(onboardingKey) !== 'complete');
    setOnboardingReady(true);
  }, [onboardingKey]);

  useEffect(() => {
    let mounted = true;
    Promise.all([api.get('/guc-futures/pathways'), api.get('/guc-futures/me'), api.get('/guc-futures/opportunities'), api.get('/guc-futures/me/evidence'), api.get('/guc-futures/me/evidence-map')])
      .then(([pathwaysResponse, profileResponse, opportunitiesResponse, evidenceResponse, evidenceMapResponse]) => {
        if (!mounted) return;
        setPathways(pathwaysResponse.data?.data ?? []);
        setSavedPathwayIds(new Set(profileResponse.data?.data?.savedPathwayIds ?? []));
        setSharedPathwayIds(new Set((profileResponse.data?.data?.pathwaySharing ?? []).filter((item) => item.sharedWithAdvisor).map((item) => item.pathwayId)));
        const storedPreferences = profileResponse.data?.data?.preferences ?? {};
        setPreferences({ industries: (storedPreferences.industries ?? []).join(', '), locations: (storedPreferences.locations ?? []).join(', '), workMode: storedPreferences.workMode ?? '', postgraduateInterest: Boolean(storedPreferences.postgraduateInterest), sustainableWeeklyHours: storedPreferences.sustainableWeeklyHours ?? '' });
        setOpportunities(opportunitiesResponse.data?.data ?? []);
        setEvidence(evidenceResponse.data?.data ?? []);
        setAcademicEvidence(evidenceMapResponse.data?.data ?? []);
      })
      .catch(() => mounted && setError('GUC Futures is unavailable right now. Please try again.'))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  const savedCount = savedPathwayIds.size;
  const caféView = location.pathname.split('/').filter(Boolean).at(-1);
  const destination = ['pathways', 'opportunities', 'shelf', 'counter', 'order'].includes(caféView) ? caféView : null;
  const show = (name) => !destination || destination === name;
  useEffect(() => { const anchors = { pathways: 'guc-futures-pathways', opportunities: 'guc-futures-opportunities', counter: 'guc-futures-academic-evidence', shelf: 'guc-futures-evidence', order: 'guc-futures-preferences' }; const target = anchors[caféView]; if (target && !loading) window.requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }, [caféView, loading]);
  const evidenceShelves = useMemo(() => evidence.reduce((shelves, item, index) => { const shelfIndex = Math.floor(index / 2); (shelves[shelfIndex] ??= []).push(item); return shelves; }, []), [evidence]);
  const emptyMessage = useMemo(() => savedCount
    ? `${savedCount} pathway${savedCount === 1 ? '' : 's'} saved privately to your profile.`
    : 'Save a pathway to compare it later. Your exploration is private by default.', [savedCount]);

  async function toggleSaved(pathwayId) {
    const wasSaved = savedPathwayIds.has(pathwayId);
    setSavingId(pathwayId);
    setError('');
    try {
      const response = await api.put('/guc-futures/me/pathways', { pathwayId, saved: !wasSaved });
      setSavedPathwayIds(new Set(response.data?.data?.savedPathwayIds ?? []));
      return true;
    } catch {
      setError('Your saved pathways could not be updated. Please try again.');
      return false;
    } finally {
      setSavingId(null);
    }
  }

  async function toggleAdvisorSharing(pathwayId) {
    const nextShared = !sharedPathwayIds.has(pathwayId);
    const response = await api.patch(`/guc-futures/me/pathways/${pathwayId}/sharing`, { sharedWithAdvisor: nextShared });
    setSharedPathwayIds(new Set((response.data?.data?.pathwaySharing ?? []).filter((item) => item.sharedWithAdvisor).map((item) => item.pathwayId)));
  }

  async function trackOpportunity(opportunity, selectedStatus) {
    setTrackingId(opportunity.id); setError('');
    try {
      const nextStatus = selectedStatus ?? (opportunity.trackingStatus ? 'PREPARING' : 'INTERESTED');
      await api.put('/guc-futures/me/opportunity-tracking', { opportunityId: opportunity.id, status: nextStatus });
      setOpportunities((items) => items.map((item) => item.id === opportunity.id ? { ...item, trackingStatus: nextStatus } : item));
    } catch { setError('This opportunity could not be saved to your tracker.'); }
    finally { setTrackingId(null); }
  }

  async function addEvidence(payload) {
    setEvidenceSubmitting(true);
    setError('');
    try {
      const response = await api.post('/guc-futures/me/evidence', {
        type: payload.type,
        title: payload.title,
        completedOn: payload.completedOn || null,
        sourceUrl: payload.sourceUrl || null,
        competencyKeys: (payload.competencyKeys ?? '').split(',').map((key) => key.trim()).filter(Boolean),
      });
      setEvidence((items) => [response.data.data, ...items]);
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
    const saved = await addEvidence(evidenceForm);
    if (saved) {
      setEvidenceForm({ type: 'PROJECT', title: '', completedOn: '', sourceUrl: '', competencyKeys: '' });
      setShowEvidenceForm(false);
    }
  }

  async function retireEvidence(evidenceId) {
    setEvidenceSubmitting(true); setError('');
    try {
      await api.patch(`/guc-futures/me/evidence/${evidenceId}`, { retired: true });
      setEvidence((items) => items.filter((item) => item.id !== evidenceId));
    } catch { setError('This evidence could not be removed from your shelf.'); }
    finally { setEvidenceSubmitting(false); }
  }

  async function savePreferences(event) {
    event.preventDefault(); setError('');
    try {
      await api.put('/guc-futures/me/preferences', { industries: preferences.industries.split(',').map((item) => item.trim()).filter(Boolean), locations: preferences.locations.split(',').map((item) => item.trim()).filter(Boolean), workMode: preferences.workMode || null, postgraduateInterest: preferences.postgraduateInterest, sustainableWeeklyHours: preferences.sustainableWeeklyHours === '' ? null : Number(preferences.sustainableWeeklyHours) });
      return true;
    } catch { setError('Your GUC Futures preferences could not be saved.'); return false; }
  }

  function finishOnboarding() {
    window.localStorage.setItem(onboardingKey, 'complete');
    setShowOnboarding(false);
    window.requestAnimationFrame(() => document.getElementById('guc-futures-preferences')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  if (!onboardingReady) return null;
  if (showOnboarding) return <FutureHotChocolateOnboarding onComplete={finishOnboarding} preferences={preferences} setPreferences={setPreferences} onSavePreferences={savePreferences} onAddEvidence={addEvidence} evidenceSubmitting={evidenceSubmitting} academicEvidence={academicEvidence} pathways={pathways} savedPathwayIds={savedPathwayIds} savingPathwayId={savingId} onTogglePathway={toggleSaved} />;
  const hub = location.pathname === '/student/guc-futures';
  if (caféView === 'menu') return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] w-full"><div className="relative isolate min-h-[560px] overflow-hidden border-y-[3px] border-[#2c201b] shadow-[0_7px_0_#6d4432]"><img src={cafeMenuInterior} alt="Inside GUC Futures Café" className="gf-pixel-art absolute inset-0 h-full w-full object-cover" /><div className="absolute inset-x-[24%] top-[20%] bottom-[21%] flex flex-col items-center justify-center text-center text-amber-50"><p className="gf-pixel-label text-xs text-[#d5d28f]">GUC FUTURES CAFÉ</p><h1 className="mt-2 font-mono text-2xl font-bold sm:text-4xl">TODAY’S MENU</h1><div className="mt-5 flex flex-col gap-2 sm:gap-3"><button onClick={() => navigate('/student/guc-futures/pathways')} className="font-mono text-lg font-bold text-[#fff0c5] transition hover:translate-x-1 hover:text-[#e7bc6b] sm:text-2xl">› PATHWAYS</button><button onClick={() => navigate('/student/guc-futures/opportunities')} className="font-mono text-lg font-bold text-[#fff0c5] transition hover:translate-x-1 hover:text-[#e7bc6b] sm:text-2xl">› OPPORTUNITIES</button><button onClick={() => navigate('/student/guc-futures/counter')} className="font-mono text-lg font-bold text-[#fff0c5] transition hover:translate-x-1 hover:text-[#e7bc6b] sm:text-2xl">› SKILLS & PREP</button><button onClick={() => navigate('/student/guc-futures/shelf')} className="font-mono text-lg font-bold text-[#fff0c5] transition hover:translate-x-1 hover:text-[#e7bc6b] sm:text-2xl">› EVIDENCE SHELF</button><button onClick={() => navigate('/student/guc-futures/order')} className="font-mono text-lg font-bold text-[#fff0c5] transition hover:translate-x-1 hover:text-[#e7bc6b] sm:text-2xl">› YOUR USUAL ORDER</button></div><button onClick={() => navigate('/student/guc-futures')} className="mt-5 font-mono text-xs font-semibold text-[#d5d28f] underline underline-offset-4">← BACK TO STREET</button></div></div></section>;
  if (hub) return <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] w-full"><div className="relative isolate min-h-[560px] overflow-hidden border-y-[3px] border-[#2c201b] shadow-[0_7px_0_#6d4432]"><img src={cafeStorefront} alt="GUC Futures Café storefront" className="gf-pixel-art absolute inset-0 h-full w-full object-cover" /><div className="absolute left-[24%] right-[24%] top-[7%] text-center"><p className="font-mono text-[0.7rem] font-bold uppercase tracking-wide text-[#fce0aa] [text-shadow:1px_1px_0_#3a251d] sm:text-2xl sm:[text-shadow:2px_2px_0_#3a251d]">GUC Futures Café</p><p className="mt-0.5 text-[0.4rem] font-bold uppercase leading-tight tracking-[0.05em] text-[#f8dfb5] [text-shadow:1px_1px_0_#3a251d] sm:mt-1 sm:text-xs">Explore what your learning can lead to</p></div><button type="button" onClick={() => navigate('/student/guc-futures/menu')} aria-label="Open GUC Futures Café" className="absolute left-[40%] top-[45%] border-2 border-[#2c201b] bg-[#d85f31] px-3 py-2 font-mono text-sm font-bold uppercase tracking-[0.14em] text-[#fff1d6] shadow-[3px_3px_0_#3a251d] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_#3a251d] sm:left-[43%] sm:top-[46%] sm:px-5 sm:py-3 sm:text-xl"><span className="block text-[0.55rem] tracking-[0.24em] text-[#ffe39c] sm:text-xs">WELCOME</span>OPEN</button></div></section>;
  if (caféView === 'pathways') return <PathwayCarousel pathways={pathways} loading={loading} evidenceKeys={new Set(academicEvidence.map((item) => item.competencyKey))} savedPathwayIds={savedPathwayIds} savingId={savingId} isAdvising={user?.role === 'ADVISING_STUDENT'} sharedPathwayIds={sharedPathwayIds} onSave={toggleSaved} onShare={toggleAdvisorSharing} onBack={() => navigate('/student/guc-futures/menu')} />;
  if (caféView === 'opportunities') return <OpportunitiesCarousel opportunities={opportunities} loading={loading} trackingId={trackingId} onTrack={trackOpportunity} onBack={() => navigate('/student/guc-futures/menu')} />;
  if (caféView === 'shelf') return <EvidenceShelf evidence={evidence} loading={loading} onOpenForm={() => setShowEvidenceForm(true)} onRetire={retireEvidence} onBack={() => navigate('/student/guc-futures/menu')} busy={evidenceSubmitting} showForm={showEvidenceForm} form={evidenceForm} setForm={setEvidenceForm} onSubmit={submitEvidence} onCloseForm={() => setShowEvidenceForm(false)} />;
  if (caféView === 'counter') return <><PrepCounter loading={loading} academicEvidence={academicEvidence} onBack={() => navigate('/student/guc-futures/menu')} onOpenTicket={() => setShowPreparationTicket(true)} />{showPreparationTicket && <PreparationTicket pathways={pathways} savedPathwayIds={savedPathwayIds} academicEvidence={academicEvidence} onClose={() => setShowPreparationTicket(false)} />}</>;
  if (caféView === 'order') return <UsualOrder preferences={preferences} setPreferences={setPreferences} onSave={savePreferences} onBack={() => navigate('/student/guc-futures/menu')} />;

  return (
    <section data-guc-futures-pixel className={`${destination ? 'min-h-[calc(100vh-5rem)] w-full max-w-none px-5 sm:px-8' : 'mx-auto max-w-6xl'} space-y-6 pb-10`}>
      {destination && <button type="button" onClick={() => navigate('/student/guc-futures/menu')} className="font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">← Café menu</button>}
      <header className={`${destination ? 'hidden ' : ''}overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-6 py-6 shadow-sm sm:px-8`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-emerald-800"><Sparkles size={16} /> GUC Futures</p>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900">Explore what your learning can lead to.</h1>
            <p className="mt-2 text-base leading-7 text-stone-600">Connect your academic progress with GUC-curated career, research, postgraduate, and exploration pathways—without changing your schedule or study plan.</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-white/85 px-4 py-3 text-sm text-stone-700 shadow-sm"><span className="font-semibold text-emerald-800">Private by default · </span>{emptyMessage}<button type="button" onClick={() => setShowOnboarding(true)} className="mt-1 block text-xs font-bold text-emerald-800 hover:underline">Replay the journey</button></div>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}

      {show('order') && <form id="guc-futures-preferences" onSubmit={savePreferences} className="relative isolate min-h-[420px] overflow-hidden px-[9%] pb-[9%] pt-[12%] sm:px-[13%] sm:pt-[10%]"><img aria-hidden="true" src={serviceTicket} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-lg" /><div className="relative z-10 grid gap-3 sm:grid-cols-2"><div className="sm:col-span-2"><h2 className="flex items-center gap-2 text-xl font-bold text-stone-900"><Coffee size={20} className="text-amber-700" /> Your usual order</h2><p className="mt-1 text-sm text-stone-600">Private choices that make your pathway and opportunity guidance more relevant. They do not affect official eligibility.</p></div><label className="text-sm font-semibold text-stone-800">Favourite fields <span className="font-normal text-stone-500">(comma-separated)</span><input value={preferences.industries} onChange={(event) => setPreferences((current) => ({ ...current, industries: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white/90 px-3 py-2 font-normal" placeholder="e.g. FinTech, AI" /></label><label className="text-sm font-semibold text-stone-800">Places to explore <span className="font-normal text-stone-500">(comma-separated)</span><input value={preferences.locations} onChange={(event) => setPreferences((current) => ({ ...current, locations: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white/90 px-3 py-2 font-normal" placeholder="e.g. Egypt, Germany" /></label><label className="text-sm font-semibold text-stone-800">Preferred work mode<select value={preferences.workMode} onChange={(event) => setPreferences((current) => ({ ...current, workMode: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white/90 px-3 py-2 font-normal"><option value="">No preference</option><option value="ON_SITE">On site</option><option value="HYBRID">Hybrid</option><option value="REMOTE">Remote</option><option value="FLEXIBLE">Flexible</option></select></label><label className="text-sm font-semibold text-stone-800">Comfortable hours/week<input type="number" min="0" max="80" value={preferences.sustainableWeeklyHours} onChange={(event) => setPreferences((current) => ({ ...current, sustainableWeeklyHours: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white/90 px-3 py-2 font-normal" /></label><label className="flex items-end gap-2 pb-2 text-sm font-semibold text-stone-800"><input type="checkbox" checked={preferences.postgraduateInterest} onChange={(event) => setPreferences((current) => ({ ...current, postgraduateInterest: event.target.checked }))} /> I am considering postgraduate study</label><div className="sm:col-span-2"><button className="rounded-xl border border-amber-700 bg-white/70 px-4 py-2.5 text-sm font-bold text-amber-900">Save my order</button></div></div></form>}

      {show('pathways') && <><div id="guc-futures-pathways" className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Pathways to explore</h2>
          <p className="mt-1 text-sm text-stone-600">These directions are curated by GUC. They are guidance, not an admission or employment guarantee.</p>
        </div>
        <span className="hidden items-center gap-2 rounded-full bg-stone-100 px-3 py-1.5 text-sm font-semibold text-stone-700 sm:flex"><Bookmark size={15} /> {savedCount} saved</span>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading GUC Futures pathways">
          {[1, 2, 3].map((item) => <div key={item} className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />)}
        </div>
      ) : pathways.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center shadow-sm">
          <Compass className="mx-auto text-emerald-700" size={32} />
          <h2 className="mt-4 text-lg font-bold text-stone-900">Pathways are being curated</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">The university has not published any GUC Futures pathways yet. Please check back soon.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {pathways.map((pathway) => <FutureRecipeCard key={pathway.id} pathway={pathway} evidenceKeys={new Set(academicEvidence.map((item) => item.competencyKey))} saved={savedPathwayIds.has(pathway.id)} saving={savingId === pathway.id} isAdvising={user?.role === 'ADVISING_STUDENT'} shared={sharedPathwayIds.has(pathway.id)} onSave={() => toggleSaved(pathway.id)} onShare={() => toggleAdvisorSharing(pathway.id)} />)}
        </div>
      )}</>}

      {show('opportunities') && <section className="space-y-4 pt-2" aria-labelledby="guc-futures-opportunities">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="guc-futures-opportunities" className="text-xl font-bold text-stone-900">Verified opportunities</h2>
            <p className="mt-1 text-sm text-stone-600">Only published, unexpired GUC-owned, faculty-sponsored, partner, or officially verified opportunities appear here.</p>
          </div>
          <ShieldCheck className="hidden shrink-0 text-emerald-700 sm:block" size={25} aria-hidden="true" />
        </div>
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2"><div className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white" /><div className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white" /></div>
        ) : opportunities.length === 0 ? (
          <div className="relative isolate min-h-[265px] overflow-hidden px-[11%] py-[6%] text-center sm:min-h-[330px] sm:px-[17%] sm:py-[7%]"><img aria-hidden="true" src={opportunityChalkboard} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-lg" /><div className="relative z-10 flex h-full flex-col items-center justify-center"><p className="font-serif text-xs font-bold uppercase tracking-[0.22em] text-amber-200">Today’s specials</p><BriefcaseBusiness className="mt-3 text-amber-100" size={26} /><h3 className="mt-3 font-serif text-lg font-bold text-amber-50">Fresh opportunities are brewing</h3><p className="mt-1 max-w-md text-sm leading-6 text-stone-100">There are no verified opportunities today. When GUC publishes one, it will appear here with its official source and eligibility check.</p></div></div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {opportunities.map((opportunity) => {
              const needsConfirmation = opportunity.eligibility?.state === 'NEEDS_CONFIRMATION';
              const eligible = opportunity.eligibility?.state === 'ELIGIBLE';
              const stateLabel = eligible ? 'Eligible' : needsConfirmation ? 'Needs confirmation' : 'Not eligible';
              const stateClass = eligible ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : needsConfirmation ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-rose-50 text-rose-800 ring-rose-200';
              const freshness = freshnessFor(opportunity);
              return <article key={opportunity.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500"><BriefcaseBusiness size={14} /> {opportunity.type.replaceAll('_', ' ')}</p>
                    <h3 className="mt-2 text-lg font-bold text-stone-900">{opportunity.title}</h3>
                  </div>
                  <div className="flex flex-col items-end gap-2"><span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-1 ${stateClass}`}>{stateLabel}</span><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${freshness.className}`}><ThermometerSun size={13} /> {freshness.label}</span></div>
                </div>
                <p className="mt-3 text-sm leading-6 text-stone-600">{opportunity.summary}</p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-stone-600">
                  <span>{opportunity.city ? `${opportunity.city}, ` : ''}{opportunity.country}</span>
                  {opportunity.applicationDeadline && <span>Deadline: {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(opportunity.applicationDeadline))}</span>}
                  {opportunity.estimatedWeeklyHours !== null && <span>About {opportunity.estimatedWeeklyHours} hrs/week</span>}
                </div>
                <p className="mt-3 text-sm text-stone-700">{opportunity.eligibility?.reasons?.[0]}</p>
                <div className="mt-4 flex flex-wrap items-center gap-4"><a className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:text-emerald-950" href={opportunity.sourceUrl} target="_blank" rel="noreferrer">Open official source <ExternalLink size={15} /></a><label className="text-sm font-bold text-stone-800">{trackingId === opportunity.id ? 'Saving…' : 'My progress'}<select value={opportunity.trackingStatus ?? ''} onChange={(event) => trackOpportunity(opportunity, event.target.value || 'INTERESTED')} className="ml-2 rounded-lg border border-stone-300 bg-white px-2 py-1 font-normal" disabled={trackingId === opportunity.id}><option value="">Not tracking</option>{['INTERESTED','PREPARING','APPLIED_EXTERNALLY','INTERVIEWING','OFFERED','DECLINED','CLOSED'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></label></div>
              </article>;
            })}
          </div>
        )}
      </section>}

      {show('shelf') && <section className="space-y-4 pt-2" aria-labelledby="guc-futures-evidence">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="guc-futures-evidence" className="flex items-center gap-2 text-xl font-bold text-stone-900"><PackageOpen size={21} className="text-amber-700" /> Your pantry shelf</h2>
            <p className="mt-1 text-sm text-stone-600">Your projects, certifications, and experience are private ingredients in your story. They are self-reported, not GUC-verified.</p>
          </div>
          <button type="button" onClick={() => setShowEvidenceForm((open) => !open)} className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50"><Plus size={16} /> Add evidence</button>
        </div>
        {showEvidenceForm && <form onSubmit={submitEvidence} className="relative z-10 grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-800">Type<select value={evidenceForm.type} onChange={(event) => setEvidenceForm((form) => ({ ...form, type: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal"><option value="PROJECT">Project</option><option value="CERTIFICATION">Certification</option><option value="EXTERNAL_EXPERIENCE">External experience</option></select></label>
          <label className="text-sm font-semibold text-stone-800">Title<input required value={evidenceForm.title} onChange={(event) => setEvidenceForm((form) => ({ ...form, title: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal" placeholder="e.g. Google UX Design Certificate" /></label>
          <label className="text-sm font-semibold text-stone-800">Completion date <span className="font-normal text-stone-500">(optional)</span><input type="date" value={evidenceForm.completedOn} onChange={(event) => setEvidenceForm((form) => ({ ...form, completedOn: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal" /></label>
          <label className="text-sm font-semibold text-stone-800">Source link <span className="font-normal text-stone-500">(optional)</span><input type="url" value={evidenceForm.sourceUrl} onChange={(event) => setEvidenceForm((form) => ({ ...form, sourceUrl: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal" placeholder="https://" /></label>
          <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Related competencies <span className="font-normal text-stone-500">(optional, comma-separated)</span><input value={evidenceForm.competencyKeys} onChange={(event) => setEvidenceForm((form) => ({ ...form, competencyKeys: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal" placeholder="e.g. UX_RESEARCH, PROTOTYPING" /></label>
          <div className="flex gap-3 sm:col-span-2"><button disabled={evidenceSubmitting} className="rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{evidenceSubmitting ? 'Saving…' : 'Save private evidence'}</button><button type="button" onClick={() => setShowEvidenceForm(false)} className="inline-flex items-center gap-1 px-3 text-sm font-semibold text-stone-700"><X size={16} /> Cancel</button></div>
        </form>}
        <div className="relative overflow-hidden rounded-[1.75rem] border border-amber-100 bg-[#f8f2e6] p-5 shadow-inner sm:p-8"><div aria-hidden="true" className="absolute inset-y-6 left-3 w-6 rounded-sm border-x border-amber-950/30 bg-[repeating-linear-gradient(90deg,#74401f_0px,#9f5d2d_6px,#7d4722_12px)] shadow-[3px_0_5px_rgba(64,34,17,0.3)]" /><div aria-hidden="true" className="absolute inset-y-6 right-3 w-6 rounded-sm border-x border-amber-950/30 bg-[repeating-linear-gradient(90deg,#74401f_0px,#9f5d2d_6px,#7d4722_12px)] shadow-[-3px_0_5px_rgba(64,34,17,0.3)]" />{loading ? <div className="relative z-10 h-24 animate-pulse rounded-2xl border border-stone-200 bg-white" /> : evidence.length === 0 ? <div className="relative z-10 rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-7 text-sm text-stone-600">No personal evidence has been added.</div> : <div className="relative z-10 space-y-7 px-5 sm:px-8">{evidenceShelves.map((shelf) => <div key={shelf[0].id} className="relative grid gap-4 pb-7 md:grid-cols-2"><div aria-hidden="true" className="absolute bottom-0 left-0 right-0 h-6 rounded-sm border border-amber-950/35 bg-[repeating-linear-gradient(90deg,#7a4320_0px,#a96431_9px,#8d4e25_18px),linear-gradient(180deg,#d08b44_0%,#9a5429_45%,#6e391d_100%)] shadow-[0_6px_0_rgba(93,50,25,0.38)]" /><div aria-hidden="true" className="absolute -bottom-3 left-5 h-3 w-8 rounded-b border-x border-b border-amber-950/40 bg-[#6e391d]" /><div aria-hidden="true" className="absolute -bottom-3 right-5 h-3 w-8 rounded-b border-x border-b border-amber-950/40 bg-[#6e391d]" />{shelf.map((item) => <article key={item.id} className="relative z-10 rounded-[1.25rem] border border-amber-200 bg-[#fffaf2] p-4 shadow-[0_7px_0_rgba(117,68,34,0.22)]"><div className="flex items-start gap-3"><span className="rounded-xl bg-amber-50 p-2 text-amber-700 shadow-sm"><Award size={19} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-stone-500">{item.type.replaceAll('_', ' ')} · Self-reported</p><h3 className="mt-1 font-bold text-stone-900">{item.title}</h3>{item.completedOn && <p className="mt-1 text-sm text-stone-600">Added to your shelf · {new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(item.completedOn))}</p>}</div></div></article>)}</div>)}</div>}</div>
      </section>}

      {show('shelf') && evidence.length > 0 && <section className="gf-pixel-panel bg-[#fff8ea] p-4"><p className="gf-pixel-label text-xs font-bold text-[#506047]">Shelf management</p><p className="mt-1 text-sm text-stone-600">Remove an item if it no longer belongs in your personal evidence record. This does not affect courses, schedules, or GUC-verified records.</p><div className="mt-3 flex flex-wrap gap-2">{evidence.map((item) => <button key={`retire-${item.id}`} type="button" disabled={evidenceSubmitting} onClick={() => retireEvidence(item.id)} className="border-2 border-[#6d4432] bg-[#fff1d6] px-3 py-1.5 text-xs font-bold text-[#5b3829] disabled:opacity-60">Remove “{item.title}”</button>)}</div></section>}

      {show('counter') && <section className="relative space-y-4 pt-2" aria-labelledby="guc-futures-academic-evidence">
        <button type="button" onClick={() => setShowPreparationTicket(true)} className="absolute right-3 top-14 z-20 rotate-2 border-2 border-[#2c201b] bg-[#fff1d6] px-3 py-2 font-mono text-xs font-bold text-[#5b3829] shadow-[3px_3px_0_#6d4432] transition hover:-translate-y-0.5">OPEN MY PREP NOTE ↗</button>
        <div><h2 id="guc-futures-academic-evidence" className="flex items-center gap-2 text-xl font-bold text-stone-900"><Coffee size={20} className="text-amber-700" /> Barista prep counter</h2><p className="mt-1 text-sm text-stone-600">See exactly which completed courses, current processed schedules, and self-reported evidence support every competency.</p></div>
        {loading ? <div className="h-28 animate-pulse rounded-2xl border border-stone-200 bg-white" /> : academicEvidence.length === 0 ? <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-8 text-sm text-stone-600">No mapped academic evidence yet. A coordinator can connect relevant courses to GUC Futures competencies.</div> : <div className="relative isolate min-h-[430px] overflow-hidden rounded-[2rem] px-[9%] py-[16%] sm:min-h-[510px] sm:px-[14%] sm:py-[15%]"><img aria-hidden="true" src={baristaPrepCounter} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-fill" /><div className="relative z-10 grid gap-3 md:grid-cols-2 lg:grid-cols-3">{academicEvidence.map((item) => <article key={item.competencyKey} className="rounded-xl border border-amber-900/20 bg-[#fffaf2]/95 p-3 shadow-[0_5px_10px_rgba(54,30,14,0.22)]"><h3 className="font-mono text-xs font-bold text-emerald-800">{item.competencyKey}</h3><ul className="mt-2 space-y-1.5 text-xs text-stone-700">{item.sources.map((source, index) => <li key={`${source.kind}-${index}`}><span className={`mr-1.5 rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${source.kind === 'COMPLETED_COURSE' ? 'bg-emerald-50 text-emerald-800' : source.kind === 'CURRENT_COURSE' ? 'bg-sky-50 text-sky-800' : 'bg-amber-50 text-amber-900'}`}>{source.kind === 'COMPLETED_COURSE' ? 'Completed' : source.kind === 'CURRENT_COURSE' ? 'Current' : 'Self-reported'}</span>{source.label}</li>)}</ul></article>)}</div></div>}
      </section>}

      {show('counter') && showPreparationTicket && <PreparationTicket pathways={pathways} savedPathwayIds={savedPathwayIds} academicEvidence={academicEvidence} onClose={() => setShowPreparationTicket(false)} />}
    </section>
  );
}
