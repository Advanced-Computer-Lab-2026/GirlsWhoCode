import { useEffect, useState } from 'react';
import { Eye, LockKeyhole, Sparkles } from 'lucide-react';
import api from '../lib/api.js';

function ElectiveRelevance({ studentId, pathway, terms = [] }) {
  const [termId, setTermId] = useState(() => terms[0]?.id ?? '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    const activeTermId = termId || terms[0]?.id;
    if (!activeTermId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/guc-futures/advisor/course-relevance', {
        params: { studentId, pathwayId: pathway.id, termId: activeTermId },
      });
      setResult(response.data?.data ?? null);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Eligible elective relevance could not be loaded right now.');
    } finally {
      setLoading(false);
    }
  }

  if (!terms.length) return <p className="mt-2 text-xs text-stone-500">No upcoming term is available for elective guidance.</p>;

  return (
    <div className="mt-3 border-t border-[#6d4432]/30 pt-3">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label={`Term for ${pathway.title}`}
          value={termId}
          onChange={(event) => { setTermId(event.target.value); setResult(null); setError(''); }}
          className="border border-[#6d4432] bg-white px-2 py-1 text-xs"
        >
          <option value="">Choose a term</option>
          {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
        </select>
        <button
          type="button"
          disabled={!termId || loading}
          onClick={load}
          className="border border-[#506047] px-2 py-1 text-xs font-bold text-[#506047] disabled:opacity-60"
        >
          {loading ? 'Checking…' : 'Show relevant electives'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs font-medium text-rose-800">{error}</p>}
      {result && (
        <div className="mt-2 text-xs text-stone-700">
          <p>{result.note}</p>
          {result.courses.length ? (
            <ul className="mt-2 space-y-1">
              {result.courses.map((course) => (
                <li key={course.courseOfferingId}>
                  <span className="font-bold">{course.courseCode}</span> — {course.name}{' '}
                  <span className="text-[#506047]">({course.relevantCompetencyKeys.join(', ')})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">No currently eligible elective is mapped to this pathway yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdvisorGucFuturesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/guc-futures/advisor/shared-futures')
      .then((response) => setItems(response.data?.data ?? []))
      .catch(() => setError('Shared GUC Futures insights could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main data-guc-futures-pixel className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="gf-pixel-panel bg-[#fff1d6] px-6 py-8">
        <p className="gf-pixel-label flex items-center gap-2 text-sm font-semibold text-[#506047]"><Sparkles size={16} /> Advisor portal · shared directions</p>
        <h1 className="mt-2 font-mono text-3xl font-bold tracking-tight text-stone-900">Student-shared pathway notes</h1>
        <p className="mt-3 max-w-3xl text-stone-700">This is a read-only view of pathways and preparation goals students explicitly shared. Advisors cannot message, create tasks, edit preferences, or alter schedules, graduation plans, or applications through GUC Futures.</p>
      </header>

      {error && <p role="alert" className="border-2 border-rose-700 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <section className="gf-pixel-panel bg-[#fff8ea] p-5">
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-0.5 text-[#506047]" size={20} />
          <div>
            <p className="gf-pixel-label text-xs font-bold text-[#506047]">Privacy boundary</p>
            <p className="mt-1 text-sm text-stone-700">Use this read-only view only to support an advising conversation. The student controls sharing and can revoke access at any time.</p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="gf-pixel-panel h-36 animate-pulse bg-[#fff8ea]" />
      ) : items.length === 0 ? (
        <div className="gf-pixel-panel bg-[#fff8ea] px-6 py-12 text-center text-sm text-stone-600">No advising student has shared a GUC Futures pathway with you yet.</div>
      ) : (
        <section className="space-y-4">
          {items.map((item) => (
            <article key={item.studentId} className="gf-pixel-panel bg-[#fff8ea] p-5">
              <p className="gf-pixel-label flex items-center gap-2 text-xs font-bold text-[#506047]"><Eye size={14} /> Read only · shared by student</p>
              <h2 className="mt-2 font-mono text-lg font-bold text-stone-900">{item.studentName}</h2>
              <p className="text-sm text-stone-600">{item.studentNumber}</p>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {item.pathways.map((pathway) => (
                  <li key={pathway.id} className="border-2 border-[#6d4432] bg-[#fff1d6] px-4 py-3 shadow-[3px_3px_0_#b68b61]">
                    <p className="font-semibold text-[#2c201b]">{pathway.title}</p>
                    <p className="mt-1 font-mono text-xs uppercase tracking-wide text-[#506047]">{pathway.category}</p>
                    {pathway.preparationGoal && (
                      <p className="mt-2 border-l-2 border-[#506047] bg-[#fff8ea] px-2.5 py-1.5 text-xs text-stone-800">
                        <span className="font-bold">Shared preparation goal:</span> {pathway.preparationGoal}
                      </p>
                    )}
                    <ElectiveRelevance studentId={item.studentId} pathway={pathway} terms={item.upcomingTerms} />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
