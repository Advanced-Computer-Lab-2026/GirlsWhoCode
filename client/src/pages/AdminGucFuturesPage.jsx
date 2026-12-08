import { useCallback, useEffect, useState } from 'react';
import { Archive, BriefcaseBusiness, Compass, LoaderCircle, Pencil, RefreshCw, Send, Sparkles, Trash2 } from 'lucide-react';
import api from '../lib/api.js';
import { AdminScadBookletImporter } from '../features/guc-futures/AdminScadBookletImporter.jsx';

const pathwayInitial = { title: '', summary: '', category: 'CAREER', competencyKeys: '', suggestedExperiences: '', futureRoutes: '', status: 'PUBLISHED' };
const opportunityInitial = {
  title: '', summary: '', type: 'INTERNSHIP', sourceUrl: '', country: 'Egypt', city: '',
  workMode: '', stage: 'ANY', fundingType: 'UNSPECIFIED', entryExpectations: '', industries: '',
  applicationDeadline: '', expiresAt: '', estimatedWeeklyHours: '', gucRelationship: 'GUC_PARTNER',
  minimumSemester: '', maximumSemester: '', minimumGpa: '', studentTypes: ['NORMAL', 'ADVISING'],
  eligibleMajors: '', requiredCompetencyKeys: '', languageRequirement: '', pathwayIds: [], status: 'PUBLISHED',
};
const statuses = { pathway: ['DRAFT', 'PUBLISHED', 'RETIRED'], opportunity: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] };
const optionalNumber = (value) => (value === '' || value == null ? null : Number(value));
const commaSeparated = (value) => String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
const toDateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

export default function AdminGucFuturesPage() {
  const [catalog, setCatalog] = useState({ pathways: [], opportunities: [], competencies: [] });
  const [insights, setInsights] = useState({ pathways: [], opportunities: [] });
  const [kind, setKind] = useState('pathway');
  const [editingId, setEditingId] = useState(null);
  const [pathway, setPathway] = useState(pathwayInitial);
  const [opportunity, setOpportunity] = useState(opportunityInitial);
  const [competency, setCompetency] = useState({ key: '', label: '', description: '', category: 'Technical' });
  const [deskFilter, setDeskFilter] = useState('AWAITING');
  const [extendDates, setExtendDates] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const form = kind === 'pathway' ? pathway : opportunity;
  const setForm = kind === 'pathway' ? setPathway : setOpportunity;

  const applyCatalogResponses = useCallback(([catalogResponse, insightsResponse]) => {
    setCatalog(catalogResponse.data?.data ?? { pathways: [], opportunities: [], competencies: [] });
    const rawInsights = insightsResponse.data?.data;
    setInsights(Array.isArray(rawInsights) ? { pathways: rawInsights, opportunities: [] } : (rawInsights ?? { pathways: [], opportunities: [] }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applyCatalogResponses(await Promise.all([
        api.get('/guc-futures/admin/catalog'),
        api.get('/guc-futures/admin/insights'),
      ]));
    } catch {
      setError('The GUC Futures catalogue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [applyCatalogResponses]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/guc-futures/admin/catalog'),
      api.get('/guc-futures/admin/insights'),
    ])
      .then((responses) => { if (mounted) applyCatalogResponses(responses); })
      .catch(() => { if (mounted) setError('The GUC Futures catalogue could not be loaded.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [applyCatalogResponses]);

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  function resetCurator() {
    setEditingId(null);
    setPathway(pathwayInitial);
    setOpportunity(opportunityInitial);
  }

  function startEditPathway(item) {
    setKind('pathway');
    setEditingId(item.id);
    setPathway({
      title: item.title ?? '',
      summary: item.summary ?? '',
      category: item.category ?? 'CAREER',
      competencyKeys: (item.competencyKeys ?? []).join(', '),
      suggestedExperiences: (item.suggestedExperiences ?? []).join(', '),
      futureRoutes: (item.futureRoutes ?? []).join(', '),
      status: item.status ?? 'PUBLISHED',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startEditOpportunity(item) {
    setKind('opportunity');
    setEditingId(item.id);
    const rules = item.eligibilityRules ?? {};
    setOpportunity({
      title: item.title ?? '',
      summary: item.summary ?? '',
      type: item.type ?? 'INTERNSHIP',
      sourceUrl: item.sourceUrl ?? '',
      country: item.country ?? 'Egypt',
      city: item.city ?? '',
      workMode: item.workMode ?? '',
      stage: item.stage ?? 'ANY',
      fundingType: item.fundingType ?? 'UNSPECIFIED',
      entryExpectations: item.entryExpectations ?? '',
      industries: (item.industries ?? []).join(', '),
      applicationDeadline: toDateInput(item.applicationDeadline),
      expiresAt: toDateInput(item.expiresAt),
      estimatedWeeklyHours: item.estimatedWeeklyHours ?? '',
      gucRelationship: item.gucRelationship ?? 'GUC_PARTNER',
      minimumSemester: rules.minimumSemester ?? '',
      maximumSemester: rules.maximumSemester ?? '',
      minimumGpa: rules.minimumGpa ?? '',
      studentTypes: rules.studentTypes?.length ? rules.studentTypes : ['NORMAL', 'ADVISING'],
      eligibleMajors: (rules.eligibleMajors ?? []).join(', '),
      requiredCompetencyKeys: (rules.requiredCompetencyKeys ?? []).join(', '),
      languageRequirement: rules.languageRequirement ?? '',
      pathwayIds: item.pathwayIds ?? [],
      status: item.status ?? 'PUBLISHED',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveResource(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (kind === 'pathway') {
        const body = {
          title: pathway.title,
          summary: pathway.summary,
          category: pathway.category,
          competencyKeys: commaSeparated(pathway.competencyKeys),
          suggestedExperiences: commaSeparated(pathway.suggestedExperiences),
          futureRoutes: commaSeparated(pathway.futureRoutes),
          status: pathway.status,
        };
        if (editingId) await api.patch(`/guc-futures/admin/pathways/${editingId}`, body);
        else await api.post('/guc-futures/pathways', body);
      } else {
        const body = {
          title: opportunity.title,
          summary: opportunity.summary,
          type: opportunity.type,
          gucRelationship: opportunity.gucRelationship,
          sourceUrl: opportunity.sourceUrl,
          country: opportunity.country,
          city: opportunity.city || null,
          workMode: opportunity.workMode || null,
          stage: opportunity.stage || 'ANY',
          fundingType: opportunity.fundingType || 'UNSPECIFIED',
          entryExpectations: opportunity.entryExpectations || null,
          industries: commaSeparated(opportunity.industries),
          applicationDeadline: opportunity.applicationDeadline || null,
          expiresAt: opportunity.expiresAt || null,
          estimatedWeeklyHours: optionalNumber(opportunity.estimatedWeeklyHours),
          pathwayIds: opportunity.pathwayIds ?? [],
          eligibilityRules: {
            minimumSemester: optionalNumber(opportunity.minimumSemester),
            maximumSemester: optionalNumber(opportunity.maximumSemester),
            minimumGpa: optionalNumber(opportunity.minimumGpa),
            studentTypes: opportunity.studentTypes ?? [],
            eligibleMajors: commaSeparated(opportunity.eligibleMajors),
            requiredCompetencyKeys: commaSeparated(opportunity.requiredCompetencyKeys),
            languageRequirement: opportunity.languageRequirement || null,
          },
          status: opportunity.status,
        };
        if (editingId) await api.patch(`/guc-futures/admin/opportunities/${editingId}`, body);
        else await api.post('/guc-futures/opportunities', body);
      }
      resetCurator();
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'This item could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(item, resourceKind, status) {
    setError('');
    try {
      await api.patch(`/guc-futures/admin/${resourceKind === 'pathway' ? 'pathways' : 'opportunities'}/${item.id}/status`, { status });
      await load();
    } catch {
      setError('The catalogue status could not be updated.');
    }
  }

  async function reverify(item, extendedExpiry = undefined) {
    setError('');
    try {
      const payload = extendedExpiry ? { expiresAt: extendedExpiry } : {};
      await api.patch(`/guc-futures/admin/opportunities/${item.id}/reverify`, payload);
      setExtendDates((current) => ({ ...current, [item.id]: '' }));
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The opportunity could not be re-verified.');
    }
  }

  async function removeOpportunity(item) {
    setError('');
    try {
      await api.delete(`/guc-futures/admin/opportunities/${item.id}`);
      if (editingId === item.id) resetCurator();
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The opportunity could not be removed.');
    }
  }

  async function addCompetency(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/guc-futures/admin/competencies', competency);
      setCompetency({ key: '', label: '', description: '', category: 'Technical' });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The competency could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  async function retireCompetency(item) {
    setError('');
    try {
      await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(item.key)}`, {
        label: item.label,
        description: item.description,
        category: item.category,
        retired: true,
      });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The competency could not be retired.');
    }
  }

  function toggleListValue(field, value) {
    setOpportunity((current) => {
      const list = current[field] ?? [];
      return { ...current, [field]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
    });
  }

  const resources = [
    ...catalog.pathways.map((item) => ({ ...item, resourceKind: 'pathway' })),
    ...catalog.opportunities.map((item) => ({ ...item, resourceKind: 'opportunity' })),
  ];
  const deskOpportunities = deskFilter === 'AWAITING'
    ? catalog.opportunities.filter((item) => item.awaitingVerification)
    : catalog.opportunities;

  return (
    <main data-guc-futures-pixel className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="gf-pixel-panel px-6 py-8 sm:px-9">
        <p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Administrator portal · curator counter</p>
        <h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">GUC Futures Studio</h1>
        <p className="mt-3 max-w-3xl text-stone-600">Create, edit, verify, extend, archive, or remove GUC Futures pathways, opportunities, and controlled competencies. Expired opportunities automatically stop appearing in student matching.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-stone-900">{editingId ? `Edit ${kind}` : 'Curate an item'}</h2>
            <p className="mt-1 text-sm text-stone-600">Use official GUC, faculty-sponsored, partner, or officially verified information only.</p>
          </div>
          <div className="flex items-center gap-2">
            {editingId && <button type="button" onClick={resetCurator} className="border-2 border-[#6d4432] bg-[#fff1d6] px-3 py-1.5 text-xs font-bold text-stone-900">Cancel edit</button>}
            <div className="flex rounded-xl bg-stone-100 p-1">
              <button type="button" onClick={() => { setKind('pathway'); setEditingId(null); }} className={`rounded-lg px-3 py-2 text-sm font-bold ${kind === 'pathway' ? 'bg-white text-indigo-900 shadow' : 'text-stone-600'}`}>Pathway recipe</button>
              <button type="button" onClick={() => { setKind('opportunity'); setEditingId(null); }} className={`rounded-lg px-3 py-2 text-sm font-bold ${kind === 'opportunity' ? 'bg-white text-indigo-900 shadow' : 'text-stone-600'}`}>Verified opportunity</button>
            </div>
          </div>
        </div>

        <form onSubmit={saveResource} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-800">Title<input required value={form.title} onChange={(event) => setField('title', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
          {kind === 'pathway' ? (
            <label className="text-sm font-semibold text-stone-800">Category
              <select value={pathway.category} onChange={(event) => setField('category', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                {['CAREER', 'POSTGRADUATE', 'RESEARCH', 'ENTREPRENEURSHIP', 'EXPLORATION'].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          ) : (
            <label className="text-sm font-semibold text-stone-800">Type
              <select value={opportunity.type} onChange={(event) => setField('type', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                {['INTERNSHIP', 'PART_TIME_JOB', 'WORKSHOP', 'RESEARCH', 'EXCHANGE', 'SCHOLARSHIP', 'MASTERS', 'PHD', 'COMPETITION'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
              </select>
            </label>
          )}
          <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Summary<textarea required value={form.summary} onChange={(event) => setField('summary', event.target.value)} className="mt-1.5 min-h-24 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>

          {kind === 'pathway' ? (
            <>
              <label className="text-sm font-semibold text-stone-800">Competencies <span className="font-normal text-stone-500">(comma-separated keys)</span><input value={pathway.competencyKeys} onChange={(event) => setField('competencyKeys', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Future routes <span className="font-normal text-stone-500">(comma-separated)</span><input value={pathway.futureRoutes} onChange={(event) => setField('futureRoutes', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Suggested experiences <span className="font-normal text-stone-500">(comma-separated)</span><input value={pathway.suggestedExperiences} onChange={(event) => setField('suggestedExperiences', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. Attend SCAD workshop, Build portfolio project" /></label>
              <label className="text-sm font-semibold text-stone-800">Status
                <select value={pathway.status} onChange={(event) => setField('status', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  {editingId && <option value="RETIRED">RETIRED</option>}
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="text-sm font-semibold text-stone-800">Official source URL<input required type="url" value={opportunity.sourceUrl} onChange={(event) => setField('sourceUrl', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="https://" /></label>
              <label className="text-sm font-semibold text-stone-800">Country<input required value={opportunity.country} onChange={(event) => setField('country', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">City <span className="font-normal text-stone-500">(optional)</span><input value={opportunity.city} onChange={(event) => setField('city', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Verified relationship
                <select value={opportunity.gucRelationship} onChange={(event) => setField('gucRelationship', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  {['GUC_OWNED', 'FACULTY_SPONSORED', 'GUC_PARTNER', 'OFFICIALLY_VERIFIED'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-stone-800">Academic stage suitability
                <select value={opportunity.stage} onChange={(event) => setField('stage', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  <option value="ANY">Any stage</option>
                  <option value="DURING_STUDY">During undergraduate study</option>
                  <option value="FINAL_YEAR">Final year</option>
                  <option value="AFTER_GRADUATION">After graduation</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-stone-800">Work mode
                <select value={opportunity.workMode} onChange={(event) => setField('workMode', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  <option value="">Unspecified</option>
                  <option value="ON_SITE">On site</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="REMOTE">Remote</option>
                  <option value="FLEXIBLE">Flexible</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-stone-800">Funding / compensation
                <select value={opportunity.fundingType} onChange={(event) => setField('fundingType', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  {['UNSPECIFIED', 'PAID', 'UNPAID', 'STIPEND', 'FULL_SCHOLARSHIP', 'PARTIAL_SCHOLARSHIP', 'SELF_FUNDED'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-stone-800">Estimated hours/week <span className="font-normal text-stone-500">(optional)</span><input type="number" min="0" max="80" value={opportunity.estimatedWeeklyHours} onChange={(event) => setField('estimatedWeeklyHours', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Deadline <span className="font-normal text-stone-500">(optional)</span><input type="date" value={opportunity.applicationDeadline} onChange={(event) => setField('applicationDeadline', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Expires on <span className="font-normal text-stone-500">(optional)</span><input type="date" value={opportunity.expiresAt} onChange={(event) => setField('expiresAt', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Minimum semester<input type="number" min="1" value={opportunity.minimumSemester} onChange={(event) => setField('minimumSemester', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Maximum semester<input type="number" min="1" value={opportunity.maximumSemester} onChange={(event) => setField('maximumSemester', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Minimum GPA<input type="number" min="0" max="4" step="0.1" value={opportunity.minimumGpa} onChange={(event) => setField('minimumGpa', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
              <label className="text-sm font-semibold text-stone-800">Status
                <select value={opportunity.status} onChange={(event) => setField('status', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
                  <option value="DRAFT">DRAFT (awaiting verification)</option>
                  <option value="PUBLISHED">PUBLISHED (verified)</option>
                  {editingId && <option value="ARCHIVED">ARCHIVED</option>}
                </select>
              </label>
              <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Eligible majors <span className="font-normal text-stone-500">(comma-separated)</span><input value={opportunity.eligibleMajors} onChange={(event) => setField('eligibleMajors', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. CS, MET, BI" /></label>
              <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Required competencies <span className="font-normal text-stone-500">(comma-separated keys)</span><input value={opportunity.requiredCompetencyKeys} onChange={(event) => setField('requiredCompetencyKeys', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. RESEARCH_EXPERIENCE, CAREER_READINESS" /></label>
              <label className="text-sm font-semibold text-stone-800">Language expectation<input value={opportunity.languageRequirement} onChange={(event) => setField('languageRequirement', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. English B2 / German A2" /></label>
              <label className="text-sm font-semibold text-stone-800">Industries <span className="font-normal text-stone-500">(comma-separated)</span><input value={opportunity.industries} onChange={(event) => setField('industries', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. AI, FinTech" /></label>
              <label className="text-sm font-semibold text-stone-800 sm:col-span-2">Entry expectations <span className="font-normal text-stone-500">(especially for Master’s, PhD, Scholarship, Research)</span><input value={opportunity.entryExpectations} onChange={(event) => setField('entryExpectations', event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. Strong research proposal and academic transcript" /></label>
              <div className="sm:col-span-2">
                <p className="text-sm font-semibold text-stone-800">Eligible student types</p>
                <div className="mt-1.5 flex flex-wrap gap-4 text-sm">
                  {['NORMAL', 'ADVISING'].map((st) => (
                    <label key={st} className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={(opportunity.studentTypes ?? []).includes(st)} onChange={() => toggleListValue('studentTypes', st)} /> {st}
                    </label>
                  ))}
                </div>
              </div>
              {catalog.pathways.length > 0 && (
                <div className="sm:col-span-2">
                  <p className="text-sm font-semibold text-stone-800">Linked GUC Futures pathways</p>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                    {catalog.pathways.filter((p) => p.status !== 'RETIRED').map((p) => (
                      <label key={p.id} className="inline-flex items-center gap-1.5 border border-[#6d4432] bg-[#fff8ea] px-2.5 py-1">
                        <input type="checkbox" checked={(opportunity.pathwayIds ?? []).includes(p.id)} onChange={() => toggleListValue('pathwayIds', p.id)} /> {p.title}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="sm:col-span-2">
            <button disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-indigo-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {submitting ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}
              {editingId ? `Save ${kind} changes` : `Save ${kind}`}
            </button>
          </div>
        </form>
      </section>

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="gf-pixel-label text-xs font-bold text-[#506047]">Verification & expiry desk</p>
            <h2 className="mt-1 text-xl font-bold text-stone-900">Opportunities awaiting verification, extension, or removal</h2>
            <p className="mt-1 text-sm text-stone-600">Review draft, stale, or expiring listings. Shows last verification date and responsible Administrator.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setDeskFilter('AWAITING')} className={`border-2 px-3 py-1.5 text-xs font-bold ${deskFilter === 'AWAITING' ? 'border-[#2c201b] bg-[#506047] text-white' : 'border-[#6d4432] bg-[#fff1d6] text-stone-900'}`}>
              Awaiting verification ({catalog.opportunities.filter((o) => o.awaitingVerification).length})
            </button>
            <button type="button" onClick={() => setDeskFilter('ALL')} className={`border-2 px-3 py-1.5 text-xs font-bold ${deskFilter === 'ALL' ? 'border-[#2c201b] bg-[#506047] text-white' : 'border-[#6d4432] bg-[#fff1d6] text-stone-900'}`}>
              All opportunities ({catalog.opportunities.length})
            </button>
          </div>
        </div>

        {deskOpportunities.length === 0 ? (
          <p className="mt-4 text-sm text-stone-600">No opportunities match this verification view.</p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {deskOpportunities.map((item) => (
              <article key={`verify-${item.id}`} className="border-2 border-[#6d4432] bg-[#fff1d6] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-stone-900">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-stone-600">{item.status}{item.isExpired ? ' · EXPIRED (hidden from students)' : ''}</p>
                  </div>
                  <button type="button" onClick={() => startEditOpportunity(item)} className="inline-flex items-center gap-1 border border-[#6d4432] bg-white px-2 py-1 text-xs font-bold text-stone-800"><Pencil size={12} /> Edit</button>
                </div>
                <p className="mt-2 text-xs text-stone-700">
                  Last verified: <strong>{item.lastVerifiedAt ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(item.lastVerifiedAt)) : 'Not yet verified'}</strong>
                  {item.lastVerifiedByName ? ` by ${item.lastVerifiedByName}` : ''}
                </p>
                {item.expiresAt && (
                  <p className="mt-0.5 text-xs text-stone-700">Expires: {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(item.expiresAt))}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label={`Extend expiry for ${item.title}`}
                    value={extendDates[item.id] ?? ''}
                    onChange={(event) => setExtendDates((current) => ({ ...current, [item.id]: event.target.value }))}
                    className="px-2 py-1 text-xs"
                  />
                  <button type="button" onClick={() => reverify(item, extendDates[item.id] || undefined)} className="border-2 border-[#2c201b] bg-[#506047] px-2.5 py-1 text-xs font-bold text-white">
                    {extendDates[item.id] ? 'Extend & verify' : 'Re-verify today'}
                  </button>
                  {item.status !== 'ARCHIVED' && (
                    <button type="button" onClick={() => changeStatus(item, 'opportunity', 'ARCHIVED')} className="border-2 border-[#6d4432] bg-white px-2.5 py-1 text-xs font-bold text-stone-800">Archive</button>
                  )}
                  <button type="button" onClick={() => removeOpportunity(item)} className="inline-flex items-center gap-1 border-2 border-rose-700 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800"><Trash2 size={12} /> Remove</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-stone-900">Controlled competency catalogue</h2>
        <p className="mt-1 text-sm text-stone-600">Create or update a shared term with the same key. Retiring a term preserves its historical mappings and student evidence.</p>
        <form onSubmit={addCompetency} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-800">Key<input required value={competency.key} onChange={(event) => setCompetency((current) => ({ ...current, key: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="DATA_ANALYSIS" /></label>
          <label className="text-sm font-semibold text-stone-800">Label<input required value={competency.label} onChange={(event) => setCompetency((current) => ({ ...current, label: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="Data analysis" /></label>
          <label className="text-sm font-semibold text-stone-800">Category<input required value={competency.category} onChange={(event) => setCompetency((current) => ({ ...current, category: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
          <label className="text-sm font-semibold text-stone-800">Description<input required value={competency.description} onChange={(event) => setCompetency((current) => ({ ...current, description: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" /></label>
          <div className="sm:col-span-2"><button disabled={submitting} className="rounded-xl border border-indigo-700 px-4 py-2.5 text-sm font-bold text-indigo-900 disabled:opacity-60">Save competency</button></div>
        </form>
        {catalog.competencies?.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {catalog.competencies.map((item) => (
              <div key={item.key} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${item.retiredAt ? 'bg-stone-100 text-stone-500' : 'bg-indigo-50 text-indigo-900'}`}>
                <div><p className="font-bold">{item.key} · {item.label}</p><p>{item.category}{item.retiredAt ? ' · retired' : ''}</p></div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setCompetency({ key: item.key, label: item.label, description: item.description, category: item.category })} className="font-bold text-indigo-800 hover:underline">Edit</button>
                  {!item.retiredAt && <button type="button" onClick={() => retireCompetency(item)} className="font-bold text-rose-700 hover:underline">Retire</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AdminScadBookletImporter pathways={catalog.pathways} onImported={load} />

      <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
        <h2 className="text-xl font-bold text-stone-900">Privacy-safe anonymized demand insights</h2>
        <p className="mt-1 text-sm text-stone-700">Aggregates appear only when at least 5 distinct students contribute. No student drill-down, names, grades, or private preferences are revealed.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="font-mono text-xs font-bold uppercase text-indigo-900">Pathway demand (≥ 5 students)</h3>
            {insights.pathways?.length ? (
              <div className="mt-2 space-y-2">
                {insights.pathways.map((item) => (
                  <div key={item.pathway} className="rounded-xl bg-white px-4 py-3"><p className="font-bold text-stone-900">{item.pathway}</p><p className="mt-0.5 text-sm text-indigo-800">{item.studentCount} distinct students</p></div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-600">No pathway currently meets the five-student privacy threshold.</p>
            )}
          </div>
          <div>
            <h3 className="font-mono text-xs font-bold uppercase text-indigo-900">Opportunity demand (≥ 5 students)</h3>
            {insights.opportunities?.length ? (
              <div className="mt-2 space-y-2">
                {insights.opportunities.map((item) => (
                  <div key={item.opportunity} className="rounded-xl bg-white px-4 py-3"><p className="font-bold text-stone-900">{item.opportunity}</p><p className="mt-0.5 text-sm text-indigo-800">{item.studentCount} distinct students</p></div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-600">No opportunity currently meets the five-student privacy threshold.</p>
            )}
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Catalogue status</h2>
            <p className="mt-1 text-sm text-stone-600">Edit, publish, retire pathways, or archive opportunities.</p>
          </div>
          <button type="button" onClick={load} className="inline-flex items-center gap-2 text-sm font-bold text-indigo-800"><RefreshCw size={16} /> Refresh</button>
        </div>
        {loading ? (
          <div className="h-36 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : resources.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-9 text-center text-sm text-stone-600">No GUC Futures items exist yet.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((item) => (
              <article key={`${item.resourceKind}-${item.id}`} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className="mt-0.5 text-indigo-700">{item.resourceKind === 'pathway' ? <Compass size={20} /> : <BriefcaseBusiness size={20} />}</span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{item.resourceKind}</p>
                      <h3 className="font-bold text-stone-900">{item.title}</h3>
                      {item.country && <p className="mt-1 text-sm text-stone-600">{item.country}</p>}
                    </div>
                  </div>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-700">{item.status}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="button" onClick={() => (item.resourceKind === 'pathway' ? startEditPathway(item) : startEditOpportunity(item))} className="inline-flex items-center gap-1 text-sm font-bold text-[#506047]"><Pencil size={14} /> Edit</button>
                  {statuses[item.resourceKind].filter((status) => status !== item.status).map((status) => (
                    <button key={status} type="button" onClick={() => changeStatus(item, item.resourceKind, status)} className="inline-flex items-center gap-1 text-sm font-bold text-indigo-800"><Archive size={15} /> {status[0] + status.slice(1).toLowerCase()}</button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
