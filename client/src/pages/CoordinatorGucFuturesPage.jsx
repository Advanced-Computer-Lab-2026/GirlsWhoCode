import { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, Link2, LoaderCircle, Sparkles } from 'lucide-react';
import api from '../lib/api.js';

export default function CoordinatorGucFuturesPage() {
  const [data, setData] = useState({ courses: [], mappings: [] });
  const [courseId, setCourseId] = useState('');
  const [competencyKey, setCompetencyKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = (await api.get('/guc-futures/coordinator/course-mappings')).data?.data ?? { courses: [], mappings: [] };
      setData(result); setCourseId((current) => current || result.courses[0]?.id || '');
    } catch { setError('Course-to-competency mappings could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    try { await api.post('/guc-futures/coordinator/course-mappings', { courseId, competencyKey }); setCompetencyKey(''); await load(); }
    catch (requestError) { setError(requestError.response?.data?.error?.message ?? 'The mapping could not be saved.'); }
    finally { setSaving(false); }
  }
  return <main data-guc-futures-pixel className="mx-auto max-w-5xl space-y-6 pb-10">
    <header className="gf-pixel-panel px-6 py-8"><p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Coordinator portal · ingredient map</p><h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">Map academic ingredients to futures</h1><p className="mt-3 max-w-3xl text-stone-600">Connect faculty courses to the competencies students see in GUC Futures. This adds guidance only—it never changes the catalogue, prerequisites, official eligibility, or a student schedule.</p></header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-bold text-stone-900"><Link2 size={21} className="text-teal-700" /> Connect a course ingredient</h2><form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[1.5fr_1fr_auto]"><label className="text-sm font-semibold text-stone-800">Course source<select required value={courseId} onChange={(event) => setCourseId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">{data.courses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} — {course.name}</option>)}</select></label><label className="text-sm font-semibold text-stone-800">Competency outcome<input required value={competencyKey} onChange={(event) => setCompetencyKey(event.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal" placeholder="e.g. DATA_ANALYSIS" /></label><button disabled={saving || !courseId} className="self-end rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving ? <LoaderCircle className="animate-spin" size={16} /> : 'Save mapping'}</button></form></section>
    <section><h2 className="flex items-center gap-2 text-xl font-bold text-stone-900"><BookOpenCheck size={21} className="text-teal-700" /> Active mappings</h2>{loading ? <div className="mt-4 h-28 animate-pulse rounded-2xl border border-stone-200 bg-white" /> : data.mappings.length === 0 ? <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-8 text-sm text-stone-600">No course-to-competency mappings exist yet.</div> : <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"><table className="w-full text-left text-sm"><thead className="bg-stone-100 text-xs uppercase tracking-wider text-stone-600"><tr><th className="px-5 py-3">Course</th><th className="px-5 py-3">Competency</th></tr></thead><tbody>{data.mappings.map((map) => <tr key={map.id} className="border-t border-stone-100"><td className="px-5 py-3 font-semibold text-stone-900">{map.course.courseCode} <span className="font-normal text-stone-600">— {map.course.name}</span></td><td className="px-5 py-3 font-mono text-teal-800">{map.competencyKey}</td></tr>)}</tbody></table></div>}</section>
  </main>;
}
