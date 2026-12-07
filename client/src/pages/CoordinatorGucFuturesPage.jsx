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
    try { const result = (await api.get('/guc-futures/coordinator/course-mappings')).data?.data ?? { courses: [], mappings: [] }; setData(result); setCourseId((current) => current || result.courses[0]?.id || ''); }
    catch { setError('Course-to-competency mappings could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function submit(event) { event.preventDefault(); setSaving(true); setError(''); try { await api.post('/guc-futures/coordinator/course-mappings', { courseId, competencyKey }); setCompetencyKey(''); await load(); } catch (requestError) { setError(requestError.response?.data?.error?.message ?? 'The mapping could not be saved.'); } finally { setSaving(false); } }
  return <main data-guc-futures-pixel className="mx-auto max-w-5xl space-y-6 pb-10">
    <header className="gf-pixel-panel bg-[#fff1d6] px-6 py-8"><p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Coordinator portal · academic map</p><h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">Map course outcomes to futures</h1><p className="mt-3 max-w-3xl text-stone-700">Connect approved courses to the competency terms students see in GUC Futures. This gives guidance only—it never changes a prerequisite, eligibility decision, or study schedule.</p></header>
    {error && <p role="alert" className="border-2 border-rose-700 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>}
    <section className="gf-pixel-panel bg-[#fff8ea] p-5"><p className="gf-pixel-label text-xs font-bold text-[#506047]">1 · Create a mapping</p><h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><Link2 size={21} className="text-teal-700" /> Connect a course and competency</h2><p className="mt-1 text-sm text-stone-600">Use a controlled competency key. Students see the resulting evidence, not this coordinator-only configuration.</p><form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[1.5fr_1fr_auto]"><label className="text-sm font-semibold text-stone-800">Course<select required value={courseId} onChange={(event) => setCourseId(event.target.value)} className="mt-1.5 w-full px-3 py-2 font-normal">{data.courses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} — {course.name}</option>)}</select></label><label className="text-sm font-semibold text-stone-800">Competency key<input required value={competencyKey} onChange={(event) => setCompetencyKey(event.target.value)} className="mt-1.5 w-full px-3 py-2 font-normal" placeholder="e.g. DATA_ANALYSIS" /></label><button disabled={saving || !courseId} className="self-end border-2 border-[#2c201b] bg-[#506047] px-4 py-2.5 text-sm font-bold text-white shadow-[3px_3px_0_#6d4432] disabled:opacity-60">{saving ? <LoaderCircle className="animate-spin" size={16} /> : 'Save mapping'}</button></form></section>
    <section className="gf-pixel-panel bg-[#fff8ea] p-5"><p className="gf-pixel-label text-xs font-bold text-[#506047]">2 · Review current map</p><h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-900"><BookOpenCheck size={21} className="text-teal-700" /> Active mappings</h2>{loading ? <div className="mt-4 h-28 animate-pulse border-2 border-[#2c201b] bg-white" /> : data.mappings.length === 0 ? <div className="mt-4 border-2 border-dashed border-[#6d4432] bg-white px-5 py-8 text-sm text-stone-600">No course-to-competency mappings exist yet.</div> : <div className="mt-4 overflow-hidden border-2 border-[#2c201b] bg-white"><table className="w-full text-left text-sm"><thead className="bg-[#ead2aa] text-xs uppercase tracking-wider text-[#5b3829]"><tr><th className="px-5 py-3">Course</th><th className="px-5 py-3">Competency</th></tr></thead><tbody>{data.mappings.map((map) => <tr key={map.id} className="border-t border-stone-200"><td className="px-5 py-3 font-semibold text-stone-900">{map.course.courseCode} <span className="font-normal text-stone-600">— {map.course.name}</span></td><td className="px-5 py-3 font-mono text-teal-800">{map.competencyKey}</td></tr>)}</tbody></table></div>}</section>
  </main>;
}
