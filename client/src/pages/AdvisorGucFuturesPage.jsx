import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Compass,
  Eye,
  GraduationCap,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import api from '../lib/api.js';

const PATHWAY_CATEGORY_META = {
  CAREER: { label: 'Careers', topBorder: 'border-t-[#5d7357]', badge: 'bg-[#5d7357] text-[#fffaf0]' },
  ENTREPRENEURSHIP: { label: 'Startup & Entrepreneurship', topBorder: 'border-t-[#c96436]', badge: 'bg-[#c96436] text-[#fffaf0]' },
  EXPLORATION: { label: 'Germany & Exchange', topBorder: 'border-t-[#4e7a74]', badge: 'bg-[#4e7a74] text-[#fffaf0]' },
  RESEARCH: { label: 'Research & Thesis', topBorder: 'border-t-[#7c513b]', badge: 'bg-[#7c513b] text-[#fffaf0]' },
  POSTGRADUATE: { label: 'Postgraduate & Scholarships', topBorder: 'border-t-[#c48d32]', badge: 'bg-[#dfa644] text-[#2c1c10]' },
};

const readableKey = (key) => String(key ?? '').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

function ElectiveRelevancePanel({ studentId, pathway, terms = [], onAccessRevoked }) {
  const [selectedTermId, setSelectedTermId] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Keep effective termId synced if terms list refreshes
  const activeTermId = useMemo(() => {
    if (selectedTermId && terms.some((t) => t.id === selectedTermId)) return selectedTermId;
    return terms[0]?.id ?? '';
  }, [selectedTermId, terms]);

  const labelByKey = useMemo(() => {
    const map = new Map();
    for (const comp of pathway.competencies ?? []) map.set(comp.key, comp.label);
    return map;
  }, [pathway.competencies]);

  async function inspectElectives() {
    if (!activeTermId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/guc-futures/advisor/course-relevance', {
        params: { studentId, pathwayId: pathway.id, termId: activeTermId },
      });
      setResult(response.data?.data ?? null);
    } catch (requestError) {
      const code = requestError.response?.data?.error?.code;
      if (code === 'PATHWAY_NOT_SHARED' || code === 'ADVISOR_STUDENT_NOT_FOUND') {
        setResult(null);
        onAccessRevoked?.('Access to this shared pathway was revoked by the student. Your list has been refreshed.');
      } else {
        setError(requestError.response?.data?.error?.message ?? 'Eligible elective relevance could not be loaded right now.');
      }
    } finally {
      setLoading(false);
    }
  }

  if (!terms.length) {
    return (
      <div className="mt-4 border-t border-dashed border-[#c9b496] pt-3 text-xs font-semibold text-[#6d5446]">
        No active or upcoming academic term is currently available for elective guidance.
      </div>
    );
  }

  const coveredCount = result?.coveredCompetencyKeys?.length ?? 0;
  const totalSkills = result?.pathway?.competencyKeys?.length ?? pathway.competencies?.length ?? 0;
  const coveragePct = totalSkills > 0 ? Math.round((coveredCount / totalSkills) * 100) : 0;

  return (
    <div className="mt-4 border-t-2 border-[#d6c2a5] pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
          Eligible Elective Alignment (Read-Only)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Academic term for ${pathway.title}`}
            value={activeTermId}
            onChange={(event) => {
              setSelectedTermId(event.target.value);
              setResult(null);
              setError('');
            }}
            className="px-2.5 py-1 text-xs font-semibold"
          >
            {terms.map((term) => (
              <option key={term.id} value={term.id}>{term.label}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!activeTermId || loading}
            onClick={inspectElectives}
            className="gfs-btn-primary inline-flex items-center gap-1.5 px-3 py-1 text-xs disabled:opacity-50"
          >
            {loading ? <LoaderCircle size={13} className="animate-spin" /> : <BookOpenCheck size={13} />}
            {loading ? 'Checking…' : 'Check Eligible Electives'}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2.5 border-2 border-[#b35450] bg-[#fae9e7] px-3 py-1.5 text-xs font-semibold text-[#6e2421]">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-3 space-y-3 border-2 border-[#8b5e43]/55 bg-[#f8efe0] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#322118]">
              {result.term.season} {result.term.academicYear}
            </span>
            <span className="bg-[#4e7a74] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
              {result.courses.length} of {result.totalEligibleElectives ?? result.courses.length} eligible electives align
            </span>
          </div>

          {totalSkills > 0 && (
            <div>
              <div className="flex items-baseline justify-between text-[11px] font-bold text-[#466141]">
                <span>Pathway skills covered by eligible electives</span>
                <span>{coveredCount}/{totalSkills} ({coveragePct}%)</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden border border-[#5d7357]/40 bg-[#dde9d8]">
                <div className="h-full bg-[#5d7357] transition-all duration-300" style={{ width: `${coveragePct}%` }} />
              </div>
            </div>
          )}

          {result.courses.length > 0 ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {result.courses.map((course) => (
                <li key={course.courseOfferingId} className="border-2 border-[#c9b496] border-l-[4px] border-l-[#5d7357] bg-[#fffdf7] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="gfs-mono bg-[#5d7357] px-1.5 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                      {course.courseCode}
                    </span>
                    <span className="text-[11px] font-semibold text-[#6d5446]">
                      {course.creditHours ? `${course.creditHours} CH` : 'Elective'}
                      {course.recommendedSemester ? ` · Sem ${course.recommendedSemester}` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#322118]">{course.name}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {course.relevantCompetencyKeys.map((key) => (
                      <span key={key} className="inline-flex items-center gap-1 border border-[#4e7a74] bg-[#e7f1ef] px-1.5 py-0.5 text-[10px] font-bold text-[#254541]">
                        <CheckCircle2 size={10} />
                        {labelByKey.get(key) ?? readableKey(key)}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-3 py-3 text-center text-xs font-semibold text-[#543b2e]">
              {(result.totalEligibleElectives ?? 0) === 0
                ? 'This student has no officially eligible electives for the chosen term.'
                : `None of this student’s ${result.totalEligibleElectives} eligible elective(s) are currently mapped to this pathway.`}
            </p>
          )}

          {result.uncoveredCompetencyKeys?.length > 0 && (
            <p className="text-[11px] text-[#543b2e]">
              <strong>Uncovered skills this term:</strong>{' '}
              {result.uncoveredCompetencyKeys.map((key) => labelByKey.get(key) ?? readableKey(key)).join(', ')}
            </p>
          )}

          <p className="border-t border-dashed border-[#c9b496] pt-2 text-[11px] font-semibold text-[#6d5446]">
            {result.note}
          </p>
        </div>
      )}
    </div>
  );
}

export default function AdvisorGucFuturesPage() {
  const [items, setItems] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/guc-futures/advisor/shared-futures');
      const next = response.data?.data ?? [];
      setItems(next);
      setSelectedStudentId((current) => (next.some((s) => s.studentId === current) ? current : (next[0]?.studentId ?? '')));
    } catch {
      setError('Shared GUC Futures insights could not be loaded right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    api.get('/guc-futures/advisor/shared-futures')
      .then((response) => {
        if (!mounted) return;
        const next = response.data?.data ?? [];
        setItems(next);
        setSelectedStudentId(next[0]?.studentId ?? '');
      })
      .catch(() => { if (mounted) setError('Shared GUC Futures insights could not be loaded right now.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = `${item.studentName} ${item.studentNumber} ${item.faculty ?? ''} ${item.major ?? ''} ${(item.pathways ?? []).map((p) => p.title).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, search]);

  const activeStudent = useMemo(
    () => filteredItems.find((item) => item.studentId === selectedStudentId) ?? filteredItems[0] ?? null,
    [filteredItems, selectedStudentId],
  );

  const totalSharedPathways = useMemo(
    () => items.reduce((sum, item) => sum + (item.pathways?.length ?? 0), 0),
    [items],
  );

  async function handleAccessRevoked(message) {
    setNotice(message);
    await load();
  }

  return (
    <main data-guc-futures-staff className="mx-auto max-w-6xl space-y-5 pb-12">
      {/* Unified Framed Workspace — Exact Student / Admin / Coordinator Component Style */}
      <section className="gfs-frame overflow-hidden">
        {/* Warm Sage Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-5 py-4 sm:px-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f6deb0]">
              <Sparkles size={13} /> GUC Futures · Advisor
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#fffaf0]">
              Student-Shared Futures
            </h1>
            <p className="mt-0.5 text-xs text-[#eef4ec] sm:text-sm">
              Read-only pathways and preparation goals explicitly shared by your assigned advising students.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border-2 border-[#3f523a] bg-[#fffaf0] px-3.5 py-1.5 text-xs font-bold text-[#322118] shadow-[2px_2px_0_#3f523a] transition hover:bg-[#f2ca7e] disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </header>

        {/* Warm Wood Summary & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#5b3d2e] bg-[#7c513b] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 border-2 border-[#4a2e1d] bg-[#f2ca7e] px-3 py-1 text-xs font-bold text-[#322118] shadow-[2px_2px_0_#4a2e1d]">
              <Users size={13} /> {items.length} Student{items.length === 1 ? '' : 's'} Sharing
            </span>
            <span className="inline-flex items-center gap-1.5 border-2 border-[#d6b898]/50 bg-[#8f6249] px-3 py-1 text-xs font-bold text-[#fff8ee]">
              <Compass size={13} /> {totalSharedPathways} Shared Pathway{totalSharedPathways === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1.5 border-2 border-[#d6b898]/50 bg-[#8f6249] px-3 py-1 text-xs font-bold text-[#f6deb0]">
              <Eye size={13} /> Strictly Read-Only
            </span>
          </div>

          <div className="relative min-w-[220px]">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search student, ID, or pathway…"
              className="w-full py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        {/* Workspace Body */}
        <div className="space-y-4 p-4 sm:p-5">
          {/* Strict Privacy Boundary Strip (Req 212) */}
          <div className="flex items-start gap-2.5 border-2 border-[#55704e] bg-[#ebf3e8] px-4 py-3 text-xs font-semibold text-[#283b24]">
            <LockKeyhole size={15} className="mt-0.5 shrink-0" />
            <p>
              <strong>Student-controlled privacy boundary:</strong> You see only pathways and goals a student explicitly chose to share. Advisors cannot message, create tasks, edit preferences, or modify schedules, graduation plans, or applications through GUC Futures.
            </p>
          </div>

          {error && (
            <div role="alert" className="flex items-start justify-between gap-3 border-2 border-[#b35450] bg-[#fae9e7] px-4 py-2.5 text-sm font-semibold text-[#6e2421]">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 border-2 border-[#c48d32] bg-[#fdf3d9] px-4 py-2.5 text-sm font-semibold text-[#593a0c]">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice"><X size={16} /></button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-4 md:grid-cols-[260px_1fr]">
              <div className="h-44 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
              <div className="h-64 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
            </div>
          ) : items.length === 0 ? (
            <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-12 text-center">
              <p className="text-base font-bold text-[#322118]">No shared GUC Futures insights yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-[#543b2e]">
                When one of your assigned advising students explicitly shares a pathway and preparation goal from their GUC Futures workspace, it will appear here in read-only mode.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center text-sm font-semibold text-[#543b2e]">
              No shared student briefs match “{search}”.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
              {/* Left Rail: Assigned Students Sharing */}
              <aside aria-label="Students who shared pathways" className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#7c513b]">
                  Assigned Students ({filteredItems.length})
                </p>
                {filteredItems.map((student) => {
                  const selected = student.studentId === activeStudent?.studentId;
                  return (
                    <button
                      key={student.studentId}
                      type="button"
                      onClick={() => setSelectedStudentId(student.studentId)}
                      className={`w-full border-2 p-3 text-left transition ${
                        selected
                          ? 'border-[#5b3d2e] border-l-[5px] border-l-[#5d7357] bg-[#f2ca7e]/45 shadow-[3px_3px_0_#7c513b]'
                          : 'border-[#d6c2a5] bg-[#fffdf7] hover:border-[#8b5e43]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-[#322118]">{student.studentName}</p>
                        <span className="shrink-0 bg-[#5d7357] px-1.5 py-0.5 text-[10px] font-bold text-[#fffaf0]">
                          {student.pathways.length}
                        </span>
                      </div>
                      <p className="gfs-mono mt-0.5 text-xs font-semibold text-[#6d5446]">{student.studentNumber}</p>
                      {(student.major || student.faculty || student.currentSemester) && (
                        <p className="mt-1 text-[11px] text-[#543b2e]">
                          {[student.faculty, student.major, student.currentSemester ? `Sem ${student.currentSemester}` : null].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </aside>

              {/* Right Pane: Selected Student's Read-Only Advising Brief */}
              {activeStudent && (
                <section className="space-y-4">
                  <div className="gfs-inner-card flex flex-wrap items-center justify-between gap-3 border-l-[5px] border-l-[#5d7357] px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#5b3d2e] bg-[#ebf3e8] text-[#5d7357]">
                        <GraduationCap size={20} />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#4e6448]">
                          Read-Only Advising Brief · Shared by Student
                        </p>
                        <h2 className="text-lg font-bold text-[#322118]">{activeStudent.studentName}</h2>
                        <p className="text-xs text-[#543b2e]">
                          <span className="gfs-mono font-semibold">{activeStudent.studentNumber}</span>
                          {activeStudent.faculty ? ` · ${activeStudent.faculty}` : ''}
                          {activeStudent.major ? ` (${activeStudent.major})` : ''}
                          {activeStudent.currentSemester ? ` · Semester ${activeStudent.currentSemester}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="border-2 border-[#55704e] bg-[#ebf3e8] px-2.5 py-1 text-xs font-bold text-[#283b24]">
                      {activeStudent.pathways.length} shared pathway{activeStudent.pathways.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {/* Shared Pathway Cards */}
                  <div className="space-y-4">
                    {activeStudent.pathways.map((pathway) => {
                      const meta = PATHWAY_CATEGORY_META[pathway.category] ?? PATHWAY_CATEGORY_META.CAREER;
                      return (
                        <article
                          key={pathway.id}
                          className={`gfs-inner-card border-t-[4px] ${meta.topBorder} p-4 sm:p-5`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className={`px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${meta.badge}`}>
                              {meta.label}
                            </span>
                            <span className="inline-flex items-center gap-1 border border-[#c9b496] bg-[#fdf6ea] px-2 py-0.5 text-[11px] font-bold text-[#543b2e]">
                              <Eye size={11} /> Shared by student
                            </span>
                          </div>

                          <h3 className="mt-2 text-lg font-bold text-[#322118]">{pathway.title}</h3>
                          {pathway.summary && (
                            <p className="mt-1 text-xs leading-5 text-[#4a3226]">{pathway.summary}</p>
                          )}

                          {/* Student's Shared Preparation Goal */}
                          {pathway.preparationGoal && (
                            <div className="mt-3 border-2 border-[#d6c2a5] border-l-[4px] border-l-[#5d7357] bg-[#f8efe0] px-3.5 py-2.5 text-xs">
                              <p className="font-bold uppercase tracking-wider text-[#4e6448]">Shared Preparation Goal</p>
                              <p className="mt-1 text-sm font-semibold text-[#322118]">{pathway.preparationGoal}</p>
                            </div>
                          )}

                          {/* Pathway Competencies */}
                          {pathway.competencies?.length > 0 && (
                            <div className="mt-3">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7c513b]">Pathway Skills</p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {pathway.competencies.map((comp) => (
                                  <span
                                    key={comp.key}
                                    className="border border-[#4e7a74] bg-[#e7f1ef] px-2 py-0.5 text-[11px] font-bold text-[#254541]"
                                  >
                                    {comp.label} <span className="gfs-mono text-[10px] opacity-75">({comp.key})</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Read-Only Elective Relevance Panel (Req 219) */}
                          <ElectiveRelevancePanel
                            studentId={activeStudent.studentId}
                            pathway={pathway}
                            terms={activeStudent.upcomingTerms}
                            onAccessRevoked={handleAccessRevoked}
                          />
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
