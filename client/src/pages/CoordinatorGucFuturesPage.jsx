import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, BookOpenCheck, Compass, Link2, LoaderCircle, Sparkles, Trash2 } from 'lucide-react';
import api from '../lib/api.js';

const MILESTONE_TYPES = [
  ['BACHELOR_PROJECT', 'Assigned Bachelor Project'],
  ['ACCEPTED_GRADUATION_PLAN', 'Accepted Graduation Plan'],
  ['EXIT_EXAM_APPROVED', 'Approved Exit Exam'],
  ['SEMESTER_STANDING', 'Good Academic Standing'],
];

export default function CoordinatorGucFuturesPage() {
  const [data, setData] = useState({ courses: [], competencies: [], mappings: [], milestoneMappings: [] });
  const [electiveContext, setElectiveContext] = useState({ students: [], pathways: [], upcomingTerms: [] });
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [courseId, setCourseId] = useState('');
  const [competencyKey, setCompetencyKey] = useState('');
  const [milestoneForm, setMilestoneForm] = useState({ milestoneType: 'BACHELOR_PROJECT', label: 'Assigned Bachelor Project', faculty: 'ALL', competencyKey: '' });
  const [guidanceQuery, setGuidanceQuery] = useState({ studentId: '', pathwayId: '', termId: '' });
  const [guidanceResult, setGuidanceResult] = useState(null);
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const applyCoordinatorResponses = useCallback(([mappingsRes, contextRes]) => {
    const result = mappingsRes.data?.data ?? { courses: [], competencies: [], mappings: [], milestoneMappings: [] };
    const ctx = contextRes.data?.data ?? { students: [], pathways: [], upcomingTerms: [] };
    setData(result);
    setElectiveContext(ctx);
    setCourseId((current) => current || result.courses[0]?.id || '');
    setCompetencyKey((current) => current || result.competencies[0]?.key || '');
    setMilestoneForm((current) => ({ ...current, competencyKey: current.competencyKey || result.competencies[0]?.key || '' }));
    setGuidanceQuery((current) => ({
      studentId: current.studentId || ctx.students[0]?.id || '',
      pathwayId: current.pathwayId || ctx.pathways[0]?.id || '',
      termId: current.termId || ctx.upcomingTerms[0]?.id || '',
    }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applyCoordinatorResponses(await Promise.all([
        api.get('/guc-futures/coordinator/course-mappings'),
        api.get('/guc-futures/coordinator/elective-guidance-context'),
      ]));
    } catch {
      setError('Coordinator GUC Futures workspace could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [applyCoordinatorResponses]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/guc-futures/coordinator/course-mappings'),
      api.get('/guc-futures/coordinator/elective-guidance-context'),
    ])
      .then((responses) => { if (mounted) applyCoordinatorResponses(responses); })
      .catch(() => { if (mounted) setError('Coordinator GUC Futures workspace could not be loaded.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [applyCoordinatorResponses]);

  const faculties = useMemo(() => {
    const set = new Set();
    for (const course of data.courses) {
      for (const faculty of course.faculties ?? []) set.add(faculty);
    }
    return ['ALL', ...[...set].sort()];
  }, [data.courses]);

  const visibleCourses = useMemo(() => {
    if (facultyFilter === 'ALL') return data.courses;
    return data.courses.filter((course) => (course.faculties ?? []).includes(facultyFilter));
  }, [data.courses, facultyFilter]);

  async function submitCourseMapping(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/guc-futures/coordinator/course-mappings', { courseId, competencyKey });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The course mapping could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function retireCourseMapping(mappingId) {
    setError('');
    try {
      await api.patch(`/guc-futures/coordinator/course-mappings/${mappingId}/retire`, {});
      await load();
    } catch {
      setError('The course mapping could not be retired.');
    }
  }

  async function submitMilestoneMapping(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/guc-futures/coordinator/milestone-mappings', milestoneForm);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The academic milestone mapping could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function retireMilestoneMapping(mappingId) {
    setError('');
    try {
      await api.patch(`/guc-futures/coordinator/milestone-mappings/${mappingId}/retire`, {});
      await load();
    } catch {
      setError('The milestone mapping could not be retired.');
    }
  }

  async function inspectElectiveRelevance(event) {
    event.preventDefault();
    if (!guidanceQuery.studentId || !guidanceQuery.pathwayId || !guidanceQuery.termId) return;
    setGuidanceLoading(true);
    setError('');
    try {
      const response = await api.get('/guc-futures/coordinator/course-relevance', { params: guidanceQuery });
      setGuidanceResult(response.data?.data ?? null);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Eligible elective relevance could not be loaded.');
    } finally {
      setGuidanceLoading(false);
    }
  }

  return (
    <main data-guc-futures-pixel className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="gf-pixel-panel bg-[#fff1d6] px-6 py-8">
        <p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Coordinator portal · academic map & elective guidance</p>
        <h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">Map courses & milestones to futures</h1>
        <p className="mt-3 max-w-3xl text-stone-700">Connect faculty-relevant catalogue courses and approved academic milestones to GUC Futures competencies, and review how an advising student’s eligible elective options relate to a pathway. This adds metadata and read-only guidance only—it never alters catalogue, prerequisite, or official course-eligibility rules.</p>
      </header>

      {error && <p role="alert" className="border-2 border-rose-700 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <p className="gf-pixel-label text-xs font-bold text-[#506047]">1 · Map catalogue courses</p>
        <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><Link2 size={21} className="text-teal-700" /> Connect a faculty-relevant course and competency</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono font-bold uppercase text-stone-600">Faculty filter:</span>
          {faculties.map((fac) => (
            <button
              key={fac}
              type="button"
              onClick={() => {
                setFacultyFilter(fac);
                const nextList = fac === 'ALL' ? data.courses : data.courses.filter((c) => (c.faculties ?? []).includes(fac));
                if (nextList[0]) setCourseId(nextList[0].id);
              }}
              className={`border px-2.5 py-1 font-bold ${facultyFilter === fac ? 'border-[#2c201b] bg-[#506047] text-white' : 'border-[#6d4432] bg-white text-stone-800'}`}
            >
              {fac}
            </button>
          ))}
        </div>
        <form onSubmit={submitCourseMapping} className="mt-4 grid gap-3 sm:grid-cols-[1.5fr_1fr_auto]">
          <label className="text-sm font-semibold text-stone-800">Course
            <select required value={courseId} onChange={(event) => setCourseId(event.target.value)} className="mt-1.5 w-full px-3 py-2 font-normal">
              {visibleCourses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} — {course.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-stone-800">Controlled competency
            {data.competencies.length ? (
              <select required value={competencyKey} onChange={(event) => setCompetencyKey(event.target.value)} className="mt-1.5 w-full px-3 py-2 font-normal">
                {data.competencies.map((comp) => <option key={comp.key} value={comp.key}>{comp.key} — {comp.label}</option>)}
              </select>
            ) : (
              <input required value={competencyKey} onChange={(event) => setCompetencyKey(event.target.value)} className="mt-1.5 w-full px-3 py-2 font-normal" placeholder="e.g. DATA_ANALYSIS" />
            )}
          </label>
          <button disabled={saving || !courseId} className="self-end border-2 border-[#2c201b] bg-[#506047] px-4 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432] disabled:opacity-60">
            {saving ? <LoaderCircle className="animate-spin" size={16} /> : 'Save mapping'}
          </button>
        </form>
      </section>

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <p className="gf-pixel-label text-xs font-bold text-[#506047]">2 · Map approved academic milestones</p>
        <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><Award size={21} className="text-amber-700" /> Connect academic milestones to competencies</h2>
        <form onSubmit={submitMilestoneMapping} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-800">Approved milestone
            <select
              value={milestoneForm.milestoneType}
              onChange={(event) => {
                const match = MILESTONE_TYPES.find(([code]) => code === event.target.value);
                setMilestoneForm((current) => ({ ...current, milestoneType: event.target.value, label: match?.[1] ?? current.label }));
              }}
              className="mt-1.5 w-full px-3 py-2 font-normal"
            >
              {MILESTONE_TYPES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-stone-800">Milestone display label<input required value={milestoneForm.label} onChange={(event) => setMilestoneForm((current) => ({ ...current, label: event.target.value }))} className="mt-1.5 w-full px-3 py-2 font-normal" /></label>
          <label className="text-sm font-semibold text-stone-800">Faculty scope<input required value={milestoneForm.faculty} onChange={(event) => setMilestoneForm((current) => ({ ...current, faculty: event.target.value }))} className="mt-1.5 w-full px-3 py-2 font-normal" placeholder="ALL or e.g. MET" /></label>
          <label className="text-sm font-semibold text-stone-800">Controlled competency
            {data.competencies.length ? (
              <select required value={milestoneForm.competencyKey} onChange={(event) => setMilestoneForm((current) => ({ ...current, competencyKey: event.target.value }))} className="mt-1.5 w-full px-3 py-2 font-normal">
                {data.competencies.map((comp) => <option key={comp.key} value={comp.key}>{comp.key} — {comp.label}</option>)}
              </select>
            ) : (
              <input required value={milestoneForm.competencyKey} onChange={(event) => setMilestoneForm((current) => ({ ...current, competencyKey: event.target.value }))} className="mt-1.5 w-full px-3 py-2 font-normal" />
            )}
          </label>
          <div className="sm:col-span-2"><button disabled={saving} className="border-2 border-[#2c201b] bg-[#506047] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432]">Save milestone mapping</button></div>
        </form>
        {data.milestoneMappings?.length > 0 && (
          <div className="mt-4 overflow-hidden border-2 border-[#2c201b] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#ead2aa] text-xs uppercase tracking-wider text-[#5b3829]"><tr><th className="px-4 py-2.5">Milestone</th><th className="px-4 py-2.5">Faculty</th><th className="px-4 py-2.5">Competency</th><th className="px-4 py-2.5 text-right">Action</th></tr></thead>
              <tbody>
                {data.milestoneMappings.map((map) => (
                  <tr key={map.id} className="border-t border-stone-200">
                    <td className="px-4 py-2.5 font-semibold text-stone-900">{map.label}</td>
                    <td className="px-4 py-2.5 text-stone-700">{map.faculty}</td>
                    <td className="px-4 py-2.5 font-mono text-teal-800">{map.competencyKey}</td>
                    <td className="px-4 py-2.5 text-right"><button type="button" onClick={() => retireMilestoneMapping(map.id)} className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 hover:underline"><Trash2 size={12} /> Retire</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <p className="gf-pixel-label text-xs font-bold text-[#506047]">3 · Advising student eligible elective relevance</p>
        <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><Compass size={21} className="text-indigo-800" /> Inspect eligible elective options for a pathway</h2>
        <p className="mt-1 text-sm text-stone-600">Reuses the existing official eligible-course calculation for the chosen term. Pathway relevance never determines eligibility or adds courses to a schedule.</p>
        <form onSubmit={inspectElectiveRelevance} className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold text-stone-800">Advising student
            <select value={guidanceQuery.studentId} onChange={(e) => { setGuidanceQuery((c) => ({ ...c, studentId: e.target.value })); setGuidanceResult(null); }} className="mt-1.5 w-full px-3 py-2 font-normal">
              <option value="">Select student</option>
              {electiveContext.students.map((s) => <option key={s.id} value={s.id}>{s.studentNumber} — {s.studentName} ({s.major})</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-stone-800">GUC Futures pathway
            <select value={guidanceQuery.pathwayId} onChange={(e) => { setGuidanceQuery((c) => ({ ...c, pathwayId: e.target.value })); setGuidanceResult(null); }} className="mt-1.5 w-full px-3 py-2 font-normal">
              <option value="">Select pathway</option>
              {electiveContext.pathways.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-stone-800">Academic term
            <select value={guidanceQuery.termId} onChange={(e) => { setGuidanceQuery((c) => ({ ...c, termId: e.target.value })); setGuidanceResult(null); }} className="mt-1.5 w-full px-3 py-2 font-normal">
              <option value="">Select term</option>
              {electiveContext.upcomingTerms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <div className="sm:col-span-3">
            <button disabled={guidanceLoading || !guidanceQuery.studentId || !guidanceQuery.pathwayId || !guidanceQuery.termId} className="border-2 border-[#2c201b] bg-[#506047] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432] disabled:opacity-60">
              {guidanceLoading ? 'Checking eligible electives…' : 'Show relevant eligible electives'}
            </button>
          </div>
        </form>
        {guidanceResult && (
          <div className="mt-4 border-2 border-[#6d4432] bg-[#fff1d6] p-4 text-sm">
            <p className="text-xs font-semibold text-stone-700">{guidanceResult.note}</p>
            {guidanceResult.courses.length ? (
              <ul className="mt-3 space-y-1.5">
                {guidanceResult.courses.map((course) => (
                  <li key={course.courseOfferingId} className="border-b border-dashed border-[#6d4432]/30 pb-1.5">
                    <span className="font-bold text-stone-950">{course.courseCode}</span> — {course.name}{' '}
                    <span className="font-mono text-xs text-[#506047]">({course.relevantCompetencyKeys.join(', ')})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-stone-700">No currently eligible elective for this term is mapped to the selected pathway’s competencies.</p>
            )}
          </div>
        )}
      </section>

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <p className="gf-pixel-label text-xs font-bold text-[#506047]">4 · Review active course mappings</p>
        <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><BookOpenCheck size={21} className="text-teal-700" /> Active course-to-competency map</h2>
        {loading ? (
          <div className="mt-4 h-28 animate-pulse border-2 border-[#2c201b] bg-white" />
        ) : data.mappings.length === 0 ? (
          <div className="mt-4 border-2 border-dashed border-[#6d4432] bg-white px-5 py-8 text-sm text-stone-600">No course-to-competency mappings exist yet.</div>
        ) : (
          <div className="mt-4 overflow-hidden border-2 border-[#2c201b] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#ead2aa] text-xs uppercase tracking-wider text-[#5b3829]"><tr><th className="px-5 py-3">Course</th><th className="px-5 py-3">Competency</th><th className="px-5 py-3 text-right">Action</th></tr></thead>
              <tbody>
                {data.mappings.map((map) => (
                  <tr key={map.id} className="border-t border-stone-200">
                    <td className="px-5 py-3 font-semibold text-stone-900">{map.course.courseCode} <span className="font-normal text-stone-600">— {map.course.name}</span></td>
                    <td className="px-5 py-3 font-mono text-teal-800">{map.competencyKey}</td>
                    <td className="px-5 py-3 text-right"><button type="button" onClick={() => retireCourseMapping(map.id)} className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 hover:underline"><Trash2 size={12} /> Retire</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
