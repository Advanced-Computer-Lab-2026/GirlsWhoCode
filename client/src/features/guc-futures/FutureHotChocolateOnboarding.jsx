import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Coffee } from 'lucide-react';
import emptyMug from '../../assets/guc-futures/empty-mug.png';
import warmingPot from '../../assets/guc-futures/warming-pot.png';
import milkPour1 from '../../assets/guc-futures/milk-pour-1.png';
import milkPour2 from '../../assets/guc-futures/milk-pour-2.png';
import milkPour3 from '../../assets/guc-futures/milk-pour-3.png';
import cocoaOpen from '../../assets/guc-futures/cocoa-open.png';
import FutureMugForm from './FutureMugForm.jsx';

import { GfCheckbox } from './GfCheckbox.jsx';

const stages = [
  { id: 'empty', label: 'Empty mug', title: 'Start with a direction.', description: 'Set a few preferences so your workspace begins with you.' },
  { id: 'milk', label: 'Pour the milk', title: 'Add what you already bring.', description: 'Record a project, certificate, or experience you are proud of.' },
  { id: 'heat', label: 'Warm the milk', title: 'See your academic work become evidence.', description: 'We connect your completed courses and processed schedule to skills.' },
  { id: 'cocoa', label: 'Stir in cocoa', title: 'Choose a direction to explore.', description: 'Save a GUC-curated pathway or opportunity that feels interesting.' },
  { id: 'marshmallows', label: 'Add marshmallows', title: 'Your future mug is ready to grow.', description: 'Keep adding evidence, opportunities, and preparation milestones over time.' },
];

function JourneyObjectCard({ stage, celebrating, milkProgress }) {
  if (stage.id === 'milk') {
    const milkStates = [emptyMug, milkPour1, milkPour2, milkPour3];
    return <article data-stage="milk" className={`guc-futures-object mx-auto flex min-h-[25rem] w-full max-w-2xl items-center justify-center ${celebrating ? 'is-celebrating' : ''}`}><div className="guc-futures-milk-sequence relative h-[25rem] w-full max-w-xl">{milkStates.map((source, index) => <img key={source} src={source} alt="" className={`guc-futures-milk-illustration absolute inset-0 h-full w-full object-contain drop-shadow-2xl ${index === milkProgress ? 'is-active' : ''}`} />)}</div></article>;
  }
  if (stage.id === 'heat') return <article data-stage="heat" className={`guc-futures-object mx-auto flex min-h-[25rem] w-full max-w-2xl items-center justify-center ${celebrating ? 'is-celebrating' : ''}`}><img src={warmingPot} alt="" className="guc-futures-floating-object w-full max-w-lg object-contain drop-shadow-2xl" /></article>;
  if (stage.id === 'cocoa') return <article data-stage="cocoa" className={`guc-futures-object mx-auto flex min-h-[25rem] w-full max-w-2xl items-center justify-center ${celebrating ? 'is-celebrating' : ''}`}><img src={cocoaOpen} alt="" className="guc-futures-floating-object guc-futures-cocoa-illustration w-full max-w-md object-contain drop-shadow-2xl" /></article>;
  return <article data-stage={stage.id} className={`guc-futures-object mx-auto flex min-h-[25rem] w-full max-w-2xl items-center justify-center ${celebrating ? 'is-celebrating' : ''}`}><img src={emptyMug} alt="" className="guc-futures-floating-object w-full max-w-lg object-contain drop-shadow-2xl" /></article>;
}

function PreferencesActivity({ preferences, setPreferences, onSave, onAdvance }) {
  async function submit(event) { if (await onSave(event)) onAdvance(); }
  return (
    <form onSubmit={submit} className="mt-6 grid gap-3 text-left sm:grid-cols-2">
      <label className="text-sm font-semibold text-[#322118]">
        Industries
        <input value={preferences.industries} onChange={(event) => setPreferences((current) => ({ ...current, industries: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" placeholder="AI, FinTech…" />
      </label>
      <label className="text-sm font-semibold text-[#322118]">
        Preferred locations
        <input value={preferences.locations} onChange={(event) => setPreferences((current) => ({ ...current, locations: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" placeholder="Egypt, Germany…" />
      </label>
      <label className="text-sm font-semibold text-[#322118]">
        Sustainable hours/week
        <input type="number" min="0" max="80" value={preferences.sustainableWeeklyHours} onChange={(event) => setPreferences((current) => ({ ...current, sustainableWeeklyHours: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" />
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-[#322118]">
        <GfCheckbox checked={preferences.postgraduateInterest} onChange={(event) => setPreferences((current) => ({ ...current, postgraduateInterest: event.target.checked }))} />
        Considering postgraduate study
      </label>
      <div className="sm:col-span-2">
        <button className="inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#654431] px-5 py-2.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#3a1d12] transition hover:bg-[#7a5240] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
          Save direction <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}

function EvidenceActivity({ onAddEvidence, busy, onAdvance, onProgress }) {
  const [form, setForm] = useState({ type: '', title: '', completedOn: '', sourceUrl: '', competencyKeys: '' });
  useEffect(() => { onProgress(Number(Boolean(form.type)) + Number(Boolean(form.title.trim())) + Number(Boolean(form.completedOn))); }, [form.type, form.title, form.completedOn, onProgress]);
  async function submit(event) { event.preventDefault(); if (await onAddEvidence(form)) onAdvance(); }
  return (
    <form onSubmit={submit} className="mt-6 grid gap-3 text-left sm:grid-cols-2">
      <label className="text-sm font-semibold text-[#322118]">
        What are you adding?
        <select required value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]">
          <option value="" disabled>Choose one</option>
          <option value="PROJECT">Project</option>
          <option value="CERTIFICATION">Certification</option>
          <option value="EXTERNAL_EXPERIENCE">External experience</option>
        </select>
      </label>
      <label className="text-sm font-semibold text-[#322118]">
        Title
        <input required value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" placeholder="e.g. Portfolio website" />
      </label>
      <label className="text-sm font-semibold text-[#322118]">
        Finished on <span className="font-normal text-[#7c513b]">(optional)</span>
        <input type="date" value={form.completedOn} onChange={(event) => setForm((current) => ({ ...current, completedOn: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" />
      </label>
      <label className="text-sm font-semibold text-[#322118]">
        Link <span className="font-normal text-[#7c513b]">(optional)</span>
        <input type="url" value={form.sourceUrl} onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" placeholder="https://" />
      </label>
      <label className="text-sm font-semibold text-[#322118] sm:col-span-2">
        Related skills <span className="font-normal text-[#7c513b]">(optional, comma-separated)</span>
        <input value={form.competencyKeys} onChange={(event) => setForm((current) => ({ ...current, competencyKeys: event.target.value }))} className="mt-1.5 w-full border-2 border-[#c9a57a] bg-white/90 px-3 py-2 font-normal text-[#322118]" placeholder="e.g. DATA_ANALYSIS, TEAMWORK" />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={busy} className="inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#654431] px-5 py-2.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#3a1d12] transition hover:bg-[#7a5240] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60">
          {busy ? 'Saving…' : 'Add to my milk'} <ArrowRight size={16} />
        </button>
        <button type="button" onClick={onAdvance} className="border-2 border-[#8b5e43] bg-[#fffaf0] px-4 py-2.5 text-sm font-bold text-[#5b3d2e] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]">
          I'll add this later
        </button>
      </div>
    </form>
  );
}

function JourneyActivity({ stage, onAdvance, onCelebrate, preferences, setPreferences, onSavePreferences, onAddEvidence, evidenceSubmitting, academicEvidence, pathways, savedPathwayIds, savingPathwayId, onTogglePathway, onMilkProgress }) {
  if (stage.id === 'empty') return <PreferencesActivity preferences={preferences} setPreferences={setPreferences} onSave={onSavePreferences} onAdvance={onAdvance} />;
  if (stage.id === 'milk') return <EvidenceActivity onAddEvidence={onAddEvidence} busy={evidenceSubmitting} onAdvance={onAdvance} onProgress={onMilkProgress} />;
  if (stage.id === 'heat') return (
    <div className="mt-6 text-left">
      <p className="text-sm font-semibold text-[#322118]">What GUC Futures found in your academic record</p>
      {academicEvidence.length ? (
        <ul className="mt-3 space-y-2 text-sm text-[#3d281e]">
          {academicEvidence.slice(0, 3).map((item) => (
            <li key={item.competencyKey} className="flex items-center justify-between gap-3 border-b border-[#d6b98c] pb-2">
              <span className="font-mono font-bold text-[#654431]">{item.competencyKey}</span>
              <span>{item.sources.length} source{item.sources.length === 1 ? '' : 's'}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm leading-6 text-[#5a4336]">No mapped course evidence yet. That is okay—this section grows as coordinators map courses and your academic record develops.</p>
      )}
      <button type="button" onClick={onAdvance} className="mt-6 inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#654431] px-5 py-2.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#3a1d12] transition hover:bg-[#7a5240] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
        Continue <ArrowRight size={16} />
      </button>
    </div>
  );
  if (stage.id === 'cocoa') return (
    <div className="mt-6 text-left">
      <p className="text-sm font-semibold text-[#322118]">Choose a pathway to keep in your future mug</p>
      {pathways.length ? (
        <div className="mt-3 space-y-2">
          {pathways.slice(0, 2).map((pathway) => {
            const saved = savedPathwayIds.has(pathway.id);
            async function toggle() { if (await onTogglePathway(pathway.id)) onCelebrate(); }
            return (
              <div key={pathway.id} className="flex items-center justify-between gap-3 border-b border-[#d6b98c] pb-2">
                <span className="text-sm font-bold text-[#322118]">{pathway.title}</span>
                <button type="button" onClick={toggle} disabled={savingPathwayId === pathway.id} className="shrink-0 border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-sm font-bold text-[#5b3d2e] shadow-[2px_2px_0_#5b3d2e] transition hover:bg-[#f2ca7e] disabled:opacity-60">
                  {saved ? '✓ Saved' : 'Save'}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-[#5a4336]">GUC is still curating pathways. You can continue now and explore them when they are published.</p>
      )}
      <button type="button" onClick={onAdvance} className="mt-6 inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#654431] px-5 py-2.5 text-sm font-bold text-[#fffaf0] shadow-[3px_3px_0_#3a1d12] transition hover:bg-[#7a5240] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
        Continue <ArrowRight size={16} />
      </button>
    </div>
  );
  return null;
}

export default function FutureHotChocolateOnboarding({ onComplete, mug, savingMug, preferences, setPreferences, onSavePreferences, onAddEvidence, evidenceSubmitting, academicEvidence, pathways, savedPathwayIds, savingPathwayId, onTogglePathway }) {
  const [step, setStep] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const [milkProgress, setMilkProgress] = useState(0);
  const celebrationTimer = useRef(null);
  const stage = stages[step];
  const isLast = step === stages.length - 1;
  useEffect(() => () => window.clearTimeout(celebrationTimer.current), []);
  function celebrate(callback = () => {}) {
    if (celebrating) return;
    setCelebrating(true);
    celebrationTimer.current = window.setTimeout(() => {
      setCelebrating(false);
      callback();
    }, 700);
  }
  function next() {
    celebrate(() => {
      setStep((current) => Math.min(current + 1, stages.length - 1));
      setMilkProgress(0);
    });
  }

  return (
    <main data-guc-futures-pixel className="mx-auto max-w-4xl pb-10 pt-3" aria-labelledby="guc-futures-onboarding-title">
      <style>{`@keyframes guc-futures-stage-enter { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } } @keyframes guc-futures-mug-slide { from { opacity: 0; transform: translateX(-84px) scale(.94); } to { opacity: 1; transform: translateX(0) scale(1); } } @keyframes guc-futures-vapor { 50% { transform: translateY(-13px) translateX(5px) scaleX(1.25); opacity: .25; } } @keyframes guc-futures-fire { 50% { transform: scaleY(1.35) translateY(-5px); filter: brightness(1.2); } } @keyframes guc-futures-cocoa-action { 50% { transform: translate(-56px, -68px) rotate(-35deg); } } @keyframes guc-futures-milk-shake { 20%, 60% { transform:rotate(-7deg) translateX(-7px); } 40%, 80% { transform:rotate(5deg) translateX(7px); } } .guc-futures-stage-enter { animation: guc-futures-stage-enter .35s ease-out both; } .guc-futures-milk-mug { animation:guc-futures-mug-slide .6s cubic-bezier(.16,1,.3,1) both; } .guc-futures-milk-bottle { position:absolute; right:2%; top:0; width:42%; max-height:20rem; object-fit:contain; filter:drop-shadow(0 18px 18px rgba(68,64,60,.25)); transform-origin:20% 85%; transition:transform .45s ease; } .guc-futures-milk-bottle.level-1 { transform:translate(-8px,8px) rotate(-8deg); } .guc-futures-milk-bottle.level-2 { transform:translate(-18px,17px) rotate(-18deg); } .guc-futures-milk-bottle.level-3 { transform:translate(-28px,21px) rotate(-28deg); } .guc-futures-milk-stream { position:absolute; right:31%; top:32%; width:8px; border-radius:999px; background:linear-gradient(#fffdf5,#f6dfb3); opacity:0; transform-origin:top; transition:height .45s ease, opacity .25s ease; } .guc-futures-milk-stream.level-1 { height:48px; opacity:.78; } .guc-futures-milk-stream.level-2 { height:83px; opacity:.88; } .guc-futures-milk-stream.level-3 { height:118px; opacity:1; } .guc-futures-milk-fill { position:absolute; left:21%; bottom:16%; width:39%; border-radius:50%; background:linear-gradient(#fffdf7,#f5dfbd); opacity:0; transition:height .45s ease, opacity .25s ease; } .guc-futures-milk-fill.level-1 { height:9px; opacity:.75; } .guc-futures-milk-fill.level-2 { height:16px; opacity:.86; } .guc-futures-milk-fill.level-3 { height:24px; opacity:1; } .guc-futures-object.is-celebrating[data-stage="milk"] .guc-futures-milk-bottle { animation:guc-futures-milk-shake .55s ease-in-out both; } .guc-futures-pot-steam, .guc-futures-finish-steam { position:absolute; left:50%; top:1%; z-index:2; display:flex; gap:18px; transform:translateX(-50%); } .guc-futures-pot-steam span, .guc-futures-finish-steam span { width:8px; height:58px; border-radius:50%; background:linear-gradient(transparent,rgba(255,255,255,.85)); animation:guc-futures-vapor 2.1s ease-in-out infinite; } .guc-futures-pot-steam span:nth-child(2), .guc-futures-finish-steam span:nth-child(2) { animation-delay:.5s; height:76px; } .guc-futures-pot-steam span:nth-child(3), .guc-futures-finish-steam span:nth-child(3) { animation-delay:1s; } .guc-futures-pot-fire { position:absolute; bottom:0; left:50%; z-index:2; display:flex; align-items:flex-end; gap:8px; transform:translateX(-50%); } .guc-futures-pot-fire span { width:22px; height:40px; border-radius:60% 40% 60% 40%; background:linear-gradient(#fff3a2,#f97316 55%,#dc2626); transform:rotate(45deg); animation:guc-futures-fire 1s ease-in-out infinite; } .guc-futures-pot-fire span:nth-child(2) { height:56px; animation-delay:.25s; } .guc-futures-pot-fire span:nth-child(3) { height:34px; animation-delay:.5s; } .guc-futures-cocoa-lid { position:absolute; top:9%; left:24%; width:52%; height:11%; border:4px solid #b45309; border-radius:50%; background:linear-gradient(#fbbf24,#b45309); transform-origin:left bottom; transition:transform .6s ease; } .guc-futures-cocoa-spoon { position:absolute; right:5%; bottom:12%; width:18px; height:118px; border-radius:999px; background:linear-gradient(90deg,#d6a45b,#f6d38a,#b77928); transform:rotate(35deg); transform-origin:bottom; transition:transform .7s ease; } .guc-futures-cocoa-spoon::before { content:''; position:absolute; top:-19px; left:-7px; width:32px; height:38px; border-radius:50%; background:#713f12; } .guc-futures-object.is-celebrating[data-stage="cocoa"] .guc-futures-cocoa-lid { transform:translate(-24px,-42px) rotate(-18deg); } .guc-futures-object.is-celebrating[data-stage="cocoa"] .guc-futures-cocoa-spoon { animation:guc-futures-cocoa-action .7s ease-in-out both; } .guc-futures-finish-steam { top:3%; } .guc-futures-floating-marshmallows { position:absolute; top:30%; left:50%; z-index:3; display:flex; gap:12px; transform:translateX(-50%); } .guc-futures-floating-marshmallows i { width:28px; height:28px; border:2px solid #e8c78a; border-radius:8px; background:#fffaf0; box-shadow:0 6px 10px rgba(120,72,20,.18); animation:guc-futures-vapor 2.7s ease-in-out infinite; } .guc-futures-floating-marshmallows i:nth-child(2) { animation-delay:.55s; transform:translateY(-10px) rotate(12deg); } .guc-futures-floating-marshmallows i:nth-child(3) { animation-delay:1.1s; transform:rotate(-10deg); } @media (prefers-reduced-motion: reduce) { .guc-futures-stage-enter, .guc-futures-milk-mug, .guc-futures-pot-steam span, .guc-futures-finish-steam span, .guc-futures-pot-fire span, .guc-futures-floating-marshmallows i, .guc-futures-object.is-celebrating img { animation:none !important; } }`}</style>
      <style>{`@keyframes guc-futures-float { 50% { transform:translateY(-7px); } } @keyframes guc-futures-pour { 40% { transform:translateY(-7px) rotate(-1deg) scale(1.01); } } @keyframes guc-futures-stir { 45% { transform:translateY(-12px) rotate(-2deg); } 80% { transform:translateY(0) rotate(1deg); } } .guc-futures-floating-object { animation:guc-futures-float 3.1s ease-in-out infinite; } .guc-futures-milk-illustration { opacity:0; transform:translateY(7px) scale(.985); transition:opacity .68s cubic-bezier(.22,1,.36,1), transform .68s cubic-bezier(.22,1,.36,1); } .guc-futures-milk-illustration.is-active { opacity:1; transform:translateY(0) scale(1); } .guc-futures-object.is-celebrating[data-stage="milk"] .guc-futures-milk-illustration.is-active { animation:guc-futures-pour .7s ease-in-out; } .guc-futures-object.is-celebrating[data-stage="cocoa"] .guc-futures-cocoa-illustration { animation:guc-futures-stir .7s ease-in-out both; } @media (prefers-reduced-motion: reduce) { .guc-futures-floating-object, .guc-futures-milk-illustration, .guc-futures-cocoa-illustration { animation:none !important; transition:none !important; } }`}</style>

      <header className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => { setStep((current) => Math.max(0, current - 1)); setMilkProgress(0); }}
            disabled={step === 0 || celebrating || savingMug}
            className="inline-flex items-center gap-1.5 border-2 border-[#8b5e43] bg-[#fffaf0] px-3 py-1.5 text-sm font-bold text-[#5b3d2e] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf] disabled:opacity-40 disabled:shadow-none"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.16em] text-[#7c4a1e]">
            <Coffee size={16} aria-hidden="true" /> GUC Futures
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-bold text-[#5a4336]">{step + 1} of {stages.length}</p>
          <button
            type="button"
            onClick={() => onComplete()}
            disabled={savingMug}
            className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3.5 py-1.5 text-sm font-bold text-[#5b3d2e] shadow-[2px_2px_0_#5b3d2e] transition hover:bg-[#f4e6cf] disabled:opacity-60"
          >
            Go to Café Menu
          </button>
        </div>
      </header>

      <div className="mt-5 flex gap-2" aria-label={`Stage ${step + 1} of ${stages.length}`}>
        {stages.map((item, index) => (
          <span key={item.id} className={`h-2 flex-1 ${index <= step ? 'bg-[#8b5e43]' : 'bg-[#e8d5bc]'}`} />
        ))}
      </div>

      <div key={stage.id} className="guc-futures-stage-enter mt-8 flex flex-col items-center text-center">
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#7c4a1e]">Step {step + 1} · {stage.label}</p>
        <h1 id="guc-futures-onboarding-title" className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-[#1c1109] sm:text-4xl">{stage.title}</h1>
        {!isLast && <JourneyObjectCard stage={stage} celebrating={celebrating} milkProgress={milkProgress} />}
        <p className="mt-2 max-w-xl text-base leading-7 text-[#5a4336]">{stage.description}</p>
        {isLast ? (
          <FutureMugForm mug={mug} busy={savingMug} onSave={onComplete} saveLabel="Save mug and open café" />
        ) : (
          <JourneyActivity stage={stage} onAdvance={next} onCelebrate={() => celebrate()} preferences={preferences} setPreferences={setPreferences} onSavePreferences={onSavePreferences} onAddEvidence={onAddEvidence} evidenceSubmitting={evidenceSubmitting} academicEvidence={academicEvidence} pathways={pathways} savedPathwayIds={savedPathwayIds} savingPathwayId={savingPathwayId} onTogglePathway={onTogglePathway} onMilkProgress={setMilkProgress} />
        )}
        <div className="mt-6" />
      </div>
    </main>
  );
}
