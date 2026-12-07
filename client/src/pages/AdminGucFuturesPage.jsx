import { useCallback, useEffect, useState } from 'react';
import { Archive, BriefcaseBusiness, Compass, LoaderCircle, RefreshCw, Send, Sparkles } from 'lucide-react';
import api from '../lib/api.js';

const pathwayInitial = { title: '', summary: '', category: 'CAREER', competencyKeys: '', futureRoutes: '' };
const opportunityInitial = { title: '', summary: '', type: 'INTERNSHIP', sourceUrl: '', country: 'Egypt', applicationDeadline: '', expiresAt: '' };
const statuses = { pathway: ['DRAFT', 'PUBLISHED', 'RETIRED'], opportunity: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] };

export default function AdminGucFuturesPage() {
  const [catalog, setCatalog] = useState({ pathways: [], opportunities: [] });
  const [insights, setInsights] = useState([]);
  const [kind, setKind] = useState('pathway');
  const [pathway, setPathway] = useState(pathwayInitial);
  const [opportunity, setOpportunity] = useState(opportunityInitial);
  const [competency, setCompetency] = useState({ key: '', label: '', description: '', category: 'Technical' });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const form = kind === 'pathway' ? pathway : opportunity;
  const setForm = kind === 'pathway' ? setPathway : setOpportunity;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [catalogResponse, insightsResponse] = await Promise.all([api.get('/guc-futures/admin/catalog'), api.get('/guc-futures/admin/insights')]);
      setCatalog(catalogResponse.data?.data ?? { pathways: [], opportunities: [] });
      setInsights(insightsResponse.data?.data ?? []);
    }
    catch { setError('The GUC Futures catalogue could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  async function publish(event) {
    event.preventDefault(); setSubmitting(true); setError('');
    try {
      if (kind === 'pathway') {
        await api.post('/guc-futures/pathways', { ...pathway, competencyKeys: pathway.competencyKeys.split(',').map((v) => v.trim()).filter(Boolean), suggestedExperiences: [], futureRoutes: pathway.futureRoutes.split(',').map((v) => v.trim()).filter(Boolean), status: 'PUBLISHED' });
        setPathway(pathwayInitial);
      } else {
        await api.post('/guc-futures/opportunities', { ...opportunity, applicationDeadline: opportunity.applicationDeadline || null, expiresAt: opportunity.expiresAt || null, city: null, estimatedWeeklyHours: null, pathwayIds: [], eligibilityRules: {}, gucRelationship: 'GUC_PARTNER', status: 'PUBLISHED' });
        setOpportunity(opportunityInitial);
      }
      await load();
    } catch (requestError) { setError(requestError.response?.data?.error?.message ?? 'This item could not be published.'); }
    finally { setSubmitting(false); }
  }
  async function changeStatus(item, resourceKind, status) {
    setError('');
    try { await api.patch(`/guc-futures/admin/${resourceKind === 'pathway' ? 'pathways' : 'opportunities'}/${item.id}/status`, { status }); await load(); }
    catch { setError('The catalogue status could not be updated.'); }
  }
  async function reverify(item) {
    setError('');
    try { await api.patch(`/guc-futures/admin/opportunities/${item.id}/reverify`, {}); await load(); }
    catch { setError('The opportunity could not be re-verified.'); }
  }
  async function addCompetency(event) {
    event.preventDefault(); setSubmitting(true); setError('');
    try { await api.post('/guc-futures/admin/competencies', competency); setCompetency({ key: '', label: '', description: '', category: 'Technical' }); await load(); }
    catch (requestError) { setError(requestError.response?.data?.error?.message ?? 'The competency could not be saved.'); }
    finally { setSubmitting(false); }
  }
  const resources = [
    ...catalog.pathways.map((item) => ({ ...item, resourceKind: 'pathway' })),
    ...catalog.opportunities.map((item) => ({ ...item, resourceKind: 'opportunity' })),
  ];

  return <main data-guc-futures-pixel className="mx-auto max-w-6xl space-y-6 pb-10">
    <header className="gf-pixel-panel px-6 py-8 sm:px-9"><p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Administrator portal · curator counter</p><h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">GUC Futures Studio</h1><p className="mt-3 max-w-3xl text-stone-600">Curate trusted pathways and freshness-check opportunities. Students only see published, unexpired opportunities.</p></header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-stone-900">Curate an item</h2><p className="mt-1 text-sm text-stone-600">Use official GUC or partner-source information only.</p></div><div className="flex rounded-xl bg-stone-100 p-1"><button type="button" onClick={() => setKind('pathway')} className={`rounded-lg px-3 py-2 text-sm font-bold ${kind === 'pathway' ? 'bg-white text-indigo-900 shadow' : 'text-stone-600'}`}>Pathway recipe</button><button type="button" onClick={() => setKind('opportunity')} className={`rounded-lg px-3 py-2 text-sm font-bold ${kind === 'opportunity' ? 'bg-white text-indigo-900 shadow' : 'text-stone-600'}`}>Verified opportunity</button></div></div>
      <form onSubmit={publish} className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-stone-800">Title<input required value={form.title} onChange={(event) => setField('title', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>{kind === 'pathway' ? <label className="text-sm font-semibold text-stone-800">Category<select value={pathway.category} onChange={(event) => setField('category', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">{['CAREER','POSTGRADUATE','RESEARCH','ENTREPRENEURSHIP','EXPLORATION'].map((value) => <option key={value}>{value}</option>)}</select></label> : <label className="text-sm font-semibold text-stone-800">Type<select value={opportunity.type} onChange={(event) => setField('type', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">{['INTERNSHIP','PART_TIME_JOB','RESEARCH','EXCHANGE','SCHOLARSHIP','MASTERS','PHD','COMPETITION'].map((value) => <option key={value}>{value.replaceAll('_', ' ')}</option>)}</select></label>}<label className="text-sm font-semibold text-stone-800 sm:col-span-2">Summary<textarea required value={form.summary} onChange={(event) => setField('summary', event.target.value)} className="mt-1.5 min-h-24 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>{kind === 'pathway' ? <><label className="text-sm font-semibold text-stone-800">Competencies <span className="font-normal text-stone-500">(comma-separated)</span><input value={pathway.competencyKeys} onChange={(event) => setField('competencyKeys', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold text-stone-800">Future routes <span className="font-normal text-stone-500">(comma-separated)</span><input value={pathway.futureRoutes} onChange={(event) => setField('futureRoutes', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label></> : <><label className="text-sm font-semibold text-stone-800">Official source URL<input required type="url" value={opportunity.sourceUrl} onChange={(event) => setField('sourceUrl', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="https://" /></label><label className="text-sm font-semibold text-stone-800">Country<input required value={opportunity.country} onChange={(event) => setField('country', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold text-stone-800">Deadline <span className="font-normal text-stone-500">(optional)</span><input type="date" value={opportunity.applicationDeadline} onChange={(event) => setField('applicationDeadline', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold text-stone-800">Expires on <span className="font-normal text-stone-500">(optional)</span><input type="date" value={opportunity.expiresAt} onChange={(event) => setField('expiresAt', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label></>}<div className="sm:col-span-2"><button disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-indigo-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{submitting ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />} Publish {kind}</button></div></form>
    </section>
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="text-xl font-bold text-stone-900">Controlled competency catalogue</h2><p className="mt-1 text-sm text-stone-600">Create the shared terms that pathways and coordinators can use.</p><form onSubmit={addCompetency} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-stone-800">Key<input required value={competency.key} onChange={(event) => setCompetency((current) => ({ ...current, key: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="DATA_ANALYSIS" /></label><label className="text-sm font-semibold text-stone-800">Label<input required value={competency.label} onChange={(event) => setCompetency((current) => ({ ...current, label: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="Data analysis" /></label><label className="text-sm font-semibold text-stone-800">Category<input required value={competency.category} onChange={(event) => setCompetency((current) => ({ ...current, category: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold text-stone-800">Description<input required value={competency.description} onChange={(event) => setCompetency((current) => ({ ...current, description: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label><div className="sm:col-span-2"><button disabled={submitting} className="rounded-xl border border-indigo-700 px-4 py-2.5 text-sm font-bold text-indigo-900 disabled:opacity-60">Add competency</button></div></form>{catalog.competencies?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{catalog.competencies.filter((item) => !item.retiredAt).map((item) => <span key={item.key} className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800">{item.key}</span>)}</div>}</section>
    <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5"><h2 className="text-xl font-bold text-stone-900">Privacy-safe demand insights</h2><p className="mt-1 text-sm text-stone-700">Only pathway groups with at least five distinct students appear. No names, grades, or private preferences are exposed.</p>{insights.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{insights.map((item) => <div key={item.pathway} className="rounded-xl bg-white px-4 py-3"><p className="font-bold text-stone-900">{item.pathway}</p><p className="mt-1 text-sm text-indigo-800">{item.studentCount} students exploring</p></div>)}</div> : <p className="mt-4 text-sm text-stone-600">No aggregate group currently meets the five-student privacy threshold.</p>}</section>
    <section><div className="mb-4 flex items-center justify-between"><div><h2 className="text-xl font-bold text-stone-900">Catalogue status</h2><p className="mt-1 text-sm text-stone-600">Retire pathways and archive opportunities when they are no longer current.</p></div><button type="button" onClick={load} className="inline-flex items-center gap-2 text-sm font-bold text-indigo-800"><RefreshCw size={16} /> Refresh</button></div>{loading ? <div className="h-36 animate-pulse rounded-2xl border border-stone-200 bg-white" /> : resources.length === 0 ? <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-9 text-center text-sm text-stone-600">No GUC Futures items exist yet.</div> : <div className="grid gap-4 md:grid-cols-2">{resources.map((item) => <article key={`${item.resourceKind}-${item.id}`} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><span className="mt-0.5 text-indigo-700">{item.resourceKind === 'pathway' ? <Compass size={20} /> : <BriefcaseBusiness size={20} />}</span><div><p className="text-xs font-bold uppercase tracking-wider text-stone-500">{item.resourceKind}</p><h3 className="font-bold text-stone-900">{item.title}</h3>{item.country && <p className="mt-1 text-sm text-stone-600">{item.country}</p>}</div></div><span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-700">{item.status}</span></div><div className="mt-4 flex gap-3">{statuses[item.resourceKind].filter((status) => status !== item.status).map((status) => <button key={status} type="button" onClick={() => changeStatus(item, item.resourceKind, status)} className="inline-flex items-center gap-1 text-sm font-bold text-indigo-800"><Archive size={15} /> {status[0] + status.slice(1).toLowerCase()}</button>)}</div></article>)}</div>}</section>
    <section className="gf-pixel-panel bg-[#fff8ea] p-5"><p className="gf-pixel-label text-xs font-bold text-[#506047]">Freshness desk</p><h2 className="mt-1 text-xl font-bold text-stone-900">Re-verify published opportunities</h2><p className="mt-1 text-sm text-stone-600">Use this after checking the official source. It refreshes the recorded verification date without changing visibility or student tracking.</p>{resources.filter((item) => item.resourceKind === 'opportunity' && item.status === 'PUBLISHED').length === 0 ? <p className="mt-4 text-sm text-stone-600">There are no published opportunities to re-verify.</p> : <div className="mt-4 grid gap-3 md:grid-cols-2">{resources.filter((item) => item.resourceKind === 'opportunity' && item.status === 'PUBLISHED').map((item) => <article key={`verify-${item.id}`} className="border-2 border-[#6d4432] bg-[#fff1d6] p-3"><h3 className="font-semibold text-stone-900">{item.title}</h3><p className="mt-1 text-xs text-stone-600">Last verified: {item.lastVerifiedAt ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(item.lastVerifiedAt)) : 'Not recorded'}</p><button type="button" onClick={() => reverify(item)} className="mt-3 border-2 border-[#2c201b] bg-[#506047] px-3 py-1.5 text-xs font-bold text-white shadow-[2px_2px_0_#6d4432]">Mark re-verified today</button></article>)}</div>}</section>
  </main>;
}
