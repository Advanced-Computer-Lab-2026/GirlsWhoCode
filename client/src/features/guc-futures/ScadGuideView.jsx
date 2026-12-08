import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Mail,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../../lib/api.js';

const VERDICT_STYLES = {
  COUNTS: {
    box: 'border-emerald-700 bg-emerald-50 text-emerald-950',
    badge: 'bg-emerald-700 text-white',
    label: 'Counts toward SCAD requirement',
  },
  COUNTS_WITH_CONDITIONS: {
    box: 'border-amber-700 bg-amber-50 text-amber-950',
    badge: 'bg-amber-700 text-white',
    label: 'Counts — check conditions',
  },
  EXPERIENCE_ONLY: {
    box: 'border-sky-700 bg-sky-50 text-sky-950',
    badge: 'bg-sky-700 text-white',
    label: 'Experience only (pre-Semester 5)',
  },
  NOT_COUNTED: {
    box: 'border-rose-700 bg-rose-50 text-rose-950',
    badge: 'bg-rose-700 text-white',
    label: 'Not counted by SCAD',
  },
};

export function ScadGuideView({ data, loading, onBack, onOpenOpportunities }) {
  const [checkedIds, setCheckedIds] = useState({});
  const [copiedName, setCopiedName] = useState(false);
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  // Interactive "Will SCAD count this?" form state
  const [checker, setChecker] = useState({
    activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME',
    timing: 'SUMMER_VACATION',
    durationWeeks: '4',
    consecutiveHours: '',
    weeklyHours: '16',
    daysPerWeek: '5',
    hoursPerDay: '8',
    relatedToField: true,
    hasCoursesDuringBachelor: false,
    isPetroleumEngineering: false,
  });
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [checkError, setCheckError] = useState('');

  const student = data?.student;
  const req = data?.facultyRequirement;
  const guidelines = data?.guidelines;
  const faqs = useMemo(() => data?.faqs ?? [], [data?.faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q));
  }, [faqs, faqQuery]);

  const checklistItems = guidelines?.submissionChecklist ?? [];
  const checkedCount = checklistItems.filter((item) => checkedIds[item.id]).length;

  function toggleChecklist(id) {
    setCheckedIds((current) => ({ ...current, [id]: !current[id] }));
  }

  async function copyFilename() {
    if (!student?.suggestedPdfFilename) return;
    try {
      await navigator.clipboard.writeText(student.suggestedPdfFilename);
      setCopiedName(true);
      setTimeout(() => setCopiedName(false), 1800);
    } catch {
      setCopiedName(false);
    }
  }

  async function runScadCheck(event) {
    event.preventDefault();
    setChecking(true);
    setCheckError('');
    try {
      const optionalNum = (val) => (val === '' || val == null ? null : Number(val));
      const payload = {
        activityKind: checker.activityKind,
        workArrangement: checker.workArrangement,
        timing: checker.timing,
        durationWeeks: optionalNum(checker.durationWeeks),
        consecutiveHours: checker.workArrangement === 'PART_TIME' ? optionalNum(checker.consecutiveHours) : null,
        weeklyHours: checker.workArrangement === 'PART_TIME' ? optionalNum(checker.weeklyHours) : null,
        daysPerWeek: checker.workArrangement === 'FULL_TIME' ? optionalNum(checker.daysPerWeek) : null,
        hoursPerDay: checker.workArrangement === 'FULL_TIME' ? optionalNum(checker.hoursPerDay) : null,
        relatedToField: checker.relatedToField,
        hasCoursesDuringBachelor: checker.timing === 'BACHELOR_SEMESTER' ? checker.hasCoursesDuringBachelor : false,
        isPetroleumEngineering: checker.isPetroleumEngineering,
      };
      const response = await api.post('/guc-futures/me/scad-check', payload);
      setCheckResult(response.data?.data ?? null);
    } catch {
      setCheckError('Could not evaluate SCAD internship rules right now. Check your inputs and try again.');
    } finally {
      setChecking(false);
    }
  }

  const verdictUi = checkResult ? (VERDICT_STYLES[checkResult.verdict] ?? VERDICT_STYLES.COUNTS_WITH_CONDITIONS) : null;

  return (
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-5 py-5 sm:px-8 sm:py-7">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="font-mono text-xs font-bold uppercase tracking-wider text-[#506047] hover:underline">
            ← Café menu
          </button>
          <button
            type="button"
            onClick={onOpenOpportunities}
            className="border-2 border-[#2c201b] bg-[#506047] px-3.5 py-1.5 font-mono text-xs font-bold text-white shadow-[3px_3px_0_#6d4432]"
          >
            VIEW ELIGIBLE SCAD OPPORTUNITIES →
          </button>
        </div>

        <header>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-amber-800">Official GUC SCAD Guidelines & FAQ</p>
          <h1 className="mt-1 flex items-center gap-2 text-3xl font-bold text-stone-950 sm:text-4xl">
            <BookOpen size={28} className="text-amber-700" /> SCAD Internship Guide & Rule Checker
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-700">
            Personalized to your GUC faculty and semester standing so you immediately know your obligatory weeks, whether a prospective internship counts, and the exact documents required for SCAD submission.
          </p>
        </header>

        {loading || !data ? (
          <div className="h-64 animate-pulse border-2 border-[#6d4432] bg-[#fff8ea]" />
        ) : (
          <>
            {/* Personalized Faculty Requirement Banner */}
            <section className="grid gap-4 border-[3px] border-[#2c201b] bg-[#fff1d6] p-5 shadow-[6px_6px_0_#6d4432] lg:grid-cols-3">
              <div className="lg:col-span-2">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800">
                  Tailored to {student.fullName} · {student.faculty} ({student.major}) · Semester {student.currentSemester}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-stone-950">
                  Your obligatory requirement: {req.requiredWeeks} weeks total
                </h2>
                <p className="mt-2 text-sm leading-6 text-stone-800">{req.splitRule}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-xs font-bold ${student.postSemester4Eligible ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-amber-700 bg-amber-50 text-amber-950'}`}>
                    <ShieldCheck size={14} />
                    {student.postSemester4Eligible
                      ? `Semester ${student.currentSemester}: Eligible to count internships toward credit`
                      : `Semester ${student.currentSemester}: Experience only — credit counts after finalizing Semester 4`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 border-2 border-[#6d4432] bg-[#fff8ea] px-3 py-1 text-xs font-bold text-stone-900">
                    Min. {req.minConsecutiveWeeks} consecutive weeks per internship
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between border-2 border-[#6d4432] bg-[#fff8ea] p-4">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#506047]">Required PDF filename</p>
                  <p className="mt-1 break-all font-mono text-xs font-bold text-stone-950">{student.suggestedPdfFilename}</p>
                  <p className="mt-1 text-[11px] text-stone-600">1 compiled PDF · max 10 MB · rename with your Full Name & GUC ID.</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyFilename}
                    className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#fff1d6] px-2.5 py-1 font-mono text-xs font-bold text-stone-900 hover:bg-amber-100"
                  >
                    <Copy size={13} /> {copiedName ? 'COPIED!' : 'COPY FILENAME'}
                  </button>
                  <a
                    href={guidelines.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 border-2 border-[#2c201b] bg-[#d85f31] px-2.5 py-1 font-mono text-xs font-bold text-[#fff1d6]"
                  >
                    SCAD PORTAL <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            </section>

            {/* Interactive Checker + Submission Checklist */}
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Interactive SCAD Rule Checker */}
              <form onSubmit={runScadCheck} className="border-[3px] border-[#2c201b] bg-[#fff8ea] p-5 shadow-[5px_5px_0_#6d4432]">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800">Interactive rule engine</p>
                <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-950">
                  <FileCheck2 size={20} className="text-[#506047]" /> Will SCAD count this internship?
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Test an offer against GUC SCAD’s working-condition, duration, and semester rules before you commit.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold text-stone-800 sm:col-span-2">
                    Activity type
                    <select
                      value={checker.activityKind}
                      onChange={(e) => setChecker((c) => ({ ...c, activityKind: e.target.value }))}
                      className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                    >
                      <option value="PRACTICAL_WORK">Practical work experience (real technical/field tasks)</option>
                      <option value="TRAINING_COURSE">Training / Course</option>
                      <option value="JOB_SHADOWING">Job shadowing (observation only)</option>
                      <option value="TEACHING">Teaching / TA activity</option>
                      <option value="LECTURE_BASED">Lecture-based internship</option>
                    </select>
                  </label>

                  <label className="text-xs font-bold text-stone-800">
                    Arrangement
                    <select
                      value={checker.workArrangement}
                      onChange={(e) => setChecker((c) => ({ ...c, workArrangement: e.target.value }))}
                      className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                    >
                      <option value="FULL_TIME">Full-time</option>
                      <option value="PART_TIME">Part-time / Project / Freelance</option>
                    </select>
                  </label>

                  <label className="text-xs font-bold text-stone-800">
                    When are you doing it?
                    <select
                      value={checker.timing}
                      onChange={(e) => setChecker((c) => ({ ...c, timing: e.target.value }))}
                      className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                    >
                      <option value="SUMMER_VACATION">Summer / Mid-year recess</option>
                      <option value="PARALLEL_SEMESTER">Parallel to regular semester</option>
                      <option value="BACHELOR_SEMESTER">During Bachelor semester</option>
                    </select>
                  </label>

                  <label className="text-xs font-bold text-stone-800">
                    Consecutive duration (weeks)
                    <input
                      type="number"
                      min="1"
                      max="52"
                      value={checker.durationWeeks}
                      onChange={(e) => setChecker((c) => ({ ...c, durationWeeks: e.target.value }))}
                      className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                    />
                  </label>

                  {checker.workArrangement === 'FULL_TIME' ? (
                    <>
                      <label className="text-xs font-bold text-stone-800">
                        Working days / week
                        <input
                          type="number"
                          min="1"
                          max="7"
                          value={checker.daysPerWeek}
                          onChange={(e) => setChecker((c) => ({ ...c, daysPerWeek: e.target.value }))}
                          className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="text-xs font-bold text-stone-800">
                        Hours / day
                        <input
                          type="number"
                          min="1"
                          max="16"
                          value={checker.hoursPerDay}
                          onChange={(e) => setChecker((c) => ({ ...c, hoursPerDay: e.target.value }))}
                          className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="text-xs font-bold text-stone-800">
                        Hours / week (max 20 in term)
                        <input
                          type="number"
                          min="1"
                          max="80"
                          value={checker.weeklyHours}
                          onChange={(e) => setChecker((c) => ({ ...c, weeklyHours: e.target.value }))}
                          className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="text-xs font-bold text-stone-800">
                        Total consecutive hours (optional)
                        <input
                          type="number"
                          min="1"
                          max="2000"
                          placeholder="120 hrs = 1 month"
                          value={checker.consecutiveHours}
                          onChange={(e) => setChecker((c) => ({ ...c, consecutiveHours: e.target.value }))}
                          className="mt-1 w-full border-2 border-[#6d4432] bg-white px-2.5 py-1.5 text-sm font-normal"
                        />
                      </label>
                    </>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-stone-800">
                  <label className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={checker.relatedToField}
                      onChange={(e) => setChecker((c) => ({ ...c, relatedToField: e.target.checked }))}
                    />
                    Directly related to my field of study ({student.faculty} / {student.major})
                  </label>
                  {checker.timing === 'BACHELOR_SEMESTER' && (
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={checker.hasCoursesDuringBachelor}
                        onChange={(e) => setChecker((c) => ({ ...c, hasCoursesDuringBachelor: e.target.checked }))}
                      />
                      I am also taking regular courses during this Bachelor semester
                    </label>
                  )}
                  {req.petroleumExceptionWeeks != null && (
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={checker.isPetroleumEngineering}
                        onChange={(e) => setChecker((c) => ({ ...c, isPetroleumEngineering: e.target.checked }))}
                      />
                      Petroleum-sector Engineering internship (2-week minimum exception)
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={checking}
                  className="mt-4 border-2 border-[#2c201b] bg-[#d85f31] px-4 py-2 font-mono text-xs font-bold text-[#fff1d6] shadow-[3px_3px_0_#6d4432] disabled:opacity-60"
                >
                  {checking ? 'CHECKING RULES...' : 'CHECK SCAD ELIGIBILITY'}
                </button>

                {checkError && <p className="mt-3 text-xs font-bold text-rose-700">{checkError}</p>}

                {checkResult && verdictUi && (
                  <div className={`mt-4 border-2 p-3.5 ${verdictUi.box}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 font-mono text-xs font-bold ${verdictUi.badge}`}>{verdictUi.label}</span>
                      {checkResult.countedWeeksEstimate != null && (
                        <span className="font-mono text-xs font-bold">
                          Est. counted: {checkResult.countedWeeksEstimate} / {checkResult.facultyRequirement.requiredWeeks} wks
                        </span>
                      )}
                    </div>
                    {checkResult.blockingReasons?.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs font-semibold">
                        {checkResult.blockingReasons.map((item) => (
                          <li key={item} className="flex items-start gap-1.5"><XCircle size={14} className="mt-0.5 shrink-0" /> {item}</li>
                        ))}
                      </ul>
                    )}
                    {checkResult.reasons?.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs">
                        {checkResult.reasons.map((item) => (
                          <li key={item} className="flex items-start gap-1.5"><CheckCircle2 size={14} className="mt-0.5 shrink-0" /> {item}</li>
                        ))}
                      </ul>
                    )}
                    {checkResult.warnings?.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs">
                        {checkResult.warnings.map((item) => (
                          <li key={item} className="flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {item}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 text-[11px] opacity-80">
                      Guidance based on official SCAD guidelines. If unsure about a specific program, email details to {guidelines.contactEmail}.
                    </p>
                  </div>
                )}
              </form>

              {/* Submission Packet Checklist & Cycles */}
              <div className="flex flex-col gap-5">
                <section className="border-[3px] border-[#2c201b] bg-[#fff8ea] p-5 shadow-[5px_5px_0_#6d4432]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800">Online submission packet</p>
                      <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-stone-950">
                        <ClipboardCheck size={20} className="text-[#506047]" /> Required documents checklist
                      </h2>
                    </div>
                    <span className="border-2 border-[#506047] bg-[#dceee2] px-2.5 py-1 font-mono text-xs font-bold text-[#244534]">
                      {checkedCount}/{checklistItems.length} READY
                    </span>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {checklistItems.map((item) => (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer items-start gap-2.5 border-2 p-2.5 text-xs transition ${checkedIds[item.id] ? 'border-emerald-700 bg-emerald-50/70' : 'border-[#6d4432]/40 bg-[#fff1d6]/70'}`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(checkedIds[item.id])}
                          onChange={() => toggleChecklist(item.id)}
                          className="mt-0.5"
                        />
                        <div>
                          <p className="font-bold text-stone-950">{item.title}</p>
                          <p className="mt-0.5 leading-5 text-stone-700">{item.detail}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>

                <section className="border-[3px] border-[#2c201b] bg-[#fff1d6] p-5 shadow-[5px_5px_0_#6d4432]">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-stone-950">
                    <CalendarClock size={18} className="text-amber-700" /> Submission cycles & support letters
                  </h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {(guidelines.submissionCycles ?? []).map((item) => (
                      <div key={item.cycle} className="border border-[#6d4432]/40 bg-[#fff8ea] p-2.5 text-xs">
                        <p className="font-bold text-stone-950">{item.cycle}</p>
                        <p className="mt-0.5 text-stone-700">{item.note}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-dashed border-[#6d4432]/40 pt-3 text-xs text-stone-700">
                    <p className="font-bold text-stone-950">Support letters & SCAD contact</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {(guidelines.supportLetterRules ?? []).map((rule) => <li key={rule}>{rule}</li>)}
                    </ul>
                    <p className="mt-2 inline-flex items-center gap-1.5 font-mono font-bold text-[#506047]">
                      <Mail size={13} /> Questions or pre-checks: {guidelines.contactEmail}
                    </p>
                  </div>
                </section>
              </div>
            </div>

            {/* Common Rejection Pitfalls + Searchable FAQ */}
            <div className="grid gap-5 lg:grid-cols-3">
              <section className="border-[3px] border-rose-800/80 bg-rose-50/70 p-5 shadow-[5px_5px_0_#6d4432]">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-rose-800">Avoid these pitfalls</p>
                <h2 className="mt-1 text-lg font-bold text-stone-950">When SCAD rejects an internship</h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-5 text-stone-800">
                  {(guidelines.rejectionReasons ?? []).map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              </section>

              <section className="border-[3px] border-[#2c201b] bg-[#fff8ea] p-5 shadow-[5px_5px_0_#6d4432] lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-stone-950">
                    <HelpCircle size={18} className="text-[#506047]" /> SCAD Internships FAQ
                  </h2>
                  <input
                    type="search"
                    value={faqQuery}
                    onChange={(e) => setFaqQuery(e.target.value)}
                    placeholder="Filter FAQ..."
                    className="border-2 border-[#6d4432] bg-white px-2.5 py-1 text-xs"
                  />
                </div>
                <div className="mt-3 space-y-2">
                  {filteredFaqs.map((item, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={item.q} className="border-2 border-[#6d4432]/40 bg-[#fff1d6]">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-stone-950"
                        >
                          <span>{item.q}</span>
                          <span className="font-mono text-amber-800">{isOpen ? '−' : '+'}</span>
                        </button>
                        {isOpen && <p className="border-t border-dashed border-[#6d4432]/30 bg-[#fff8ea] px-3 py-2.5 text-xs leading-5 text-stone-700">{item.a}</p>}
                      </div>
                    );
                  })}
                  {filteredFaqs.length === 0 && (
                    <p className="text-xs text-stone-600">No FAQ entries match “{faqQuery}”.</p>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
