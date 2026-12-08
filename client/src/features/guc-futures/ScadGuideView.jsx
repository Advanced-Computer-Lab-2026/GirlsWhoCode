import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileCheck2,
  FileText,
  HelpCircle,
  Mail,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../../lib/api.js';

const VERDICT_STYLES = {
  COUNTS: {
    box: 'border-emerald-700 bg-emerald-50 text-emerald-950',
    badge: 'bg-emerald-600 text-white',
    label: 'Counts toward SCAD requirement',
  },
  COUNTS_WITH_CONDITIONS: {
    box: 'border-amber-600 bg-amber-50 text-amber-950',
    badge: 'bg-amber-500 text-stone-950',
    label: 'Counts — check conditions',
  },
  EXPERIENCE_ONLY: {
    box: 'border-sky-700 bg-sky-50 text-sky-950',
    badge: 'bg-sky-600 text-white',
    label: 'Experience only (pre-Semester 5)',
  },
  NOT_COUNTED: {
    box: 'border-rose-700 bg-rose-50 text-rose-950',
    badge: 'bg-rose-600 text-white',
    label: 'Not counted by SCAD',
  },
};

const SCAD_TABS = [
  { key: 'CHECKER', label: '1. Will SCAD Count It?', icon: FileCheck2 },
  { key: 'SUBMISSION', label: '2. Submission Packet & Dates', icon: ClipboardCheck },
  { key: 'FAQ', label: '3. SCAD FAQ', icon: HelpCircle },
];

export function ScadGuideView({ data, loading, onBack, onOpenOpportunities }) {
  const [activeTab, setActiveTab] = useState('CHECKER');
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
  const checklistPct = checklistItems.length > 0 ? Math.round((checkedCount / checklistItems.length) * 100) : 0;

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
    <section data-guc-futures-pixel className="min-h-[calc(100vh-5rem)] px-4 py-4 sm:px-8 sm:py-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="border-2 border-[#2c201b] bg-[#203628] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#fffaf0] shadow-[2px_2px_0_#2c201b] transition hover:bg-[#2f4e3b]"
          >
            ← Café menu
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {guidelines?.portalUrl && (
              <a
                href={guidelines.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-white px-3 py-1.5 text-xs font-bold text-[#2c201b] shadow-[2px_2px_0_#2c201b] transition hover:bg-[#f6f4ef]"
              >
                Official SCAD Portal <ExternalLink size={13} />
              </a>
            )}
            <button
              type="button"
              onClick={onOpenOpportunities}
              className="border-2 border-[#2c201b] bg-[#d85f31] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#2c201b] transition hover:bg-[#b84920]"
            >
              Browse SCAD Opportunities →
            </button>
          </div>
        </div>

        {/* Page Title */}
        <header>
          <p className="gf-pixel-label inline-flex items-center gap-1.5 bg-[#203628] px-2.5 py-0.5 text-xs font-bold text-[#f2b84b]">
            <BookOpen size={14} /> Official GUC SCAD Guidelines
          </p>
          <h1 className="mt-1 text-[#1c1410]">SCAD Internship Guide & Rule Checker</h1>
          <p className="mt-1 max-w-3xl text-sm font-semibold text-[#2c201b]">
            Tailored to your faculty and semester so you know your required weeks, can test any offer before accepting, and can assemble your submission PDF cleanly.
          </p>
        </header>

        {loading || !data ? (
          <div className="h-64 animate-pulse border-[3px] border-[#2c201b] bg-white" />
        ) : (
          <>
            {/* AT-A-GLANCE PERSONAL SUMMARY CARD */}
            <section className="overflow-hidden border-[3px] border-[#2c201b] bg-[#f6f4ef] shadow-[5px_5px_0_#6d4432]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#2c201b] bg-[#203628] px-4 py-3 sm:px-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#f2b84b]">
                    Your SCAD profile · Semester {student.currentSemester}
                  </p>
                  <p className="text-base font-bold text-[#fffaf0]">
                    {student.fullName} — {student.faculty} ({student.major})
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-xs font-bold shadow-[2px_2px_0_#0f1b14] ${
                    student.postSemester4Eligible
                      ? 'border-emerald-950 bg-emerald-600 text-white'
                      : 'border-amber-950 bg-amber-400 text-stone-950'
                  }`}
                >
                  <ShieldCheck size={15} />
                  {student.postSemester4Eligible
                    ? `Sem ${student.currentSemester}: Counts for SCAD Credit`
                    : `Sem ${student.currentSemester}: Experience Only (Credit starts after Sem 4)`}
                </span>
              </div>

              <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-3">
                {/* Tile 1: Required Weeks */}
                <div className="border-2 border-[#2c201b]/25 border-l-[5px] border-l-indigo-600 bg-white p-3.5 shadow-[2px_2px_0_rgba(44,32,27,0.08)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Obligatory Duration</p>
                  <p className="mt-1 text-2xl font-bold text-stone-950">{req.requiredWeeks} weeks total</p>
                  <p className="mt-1 text-xs leading-5 text-stone-700">{req.splitRule}</p>
                </div>

                {/* Tile 2: Minimum Block */}
                <div className="border-2 border-[#2c201b]/25 border-l-[5px] border-l-emerald-600 bg-white p-3.5 shadow-[2px_2px_0_rgba(44,32,27,0.08)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Minimum Per Internship</p>
                  <p className="mt-1 text-2xl font-bold text-stone-950">{req.minConsecutiveWeeks} consecutive weeks</p>
                  <p className="mt-1 text-xs leading-5 text-stone-700">
                    Must be practical field work (full-time or 120 consecutive part-time hrs = 1 month).
                  </p>
                </div>

                {/* Tile 3: Required PDF Filename */}
                <div className="flex flex-col justify-between border-2 border-[#2c201b]/25 border-l-[5px] border-l-[#d85f31] bg-white p-3.5 shadow-[2px_2px_0_rgba(44,32,27,0.08)]">
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#c9532b]">
                      <FileText size={13} /> Required Submission Filename
                    </p>
                    <p className="mt-1.5 break-all border border-stone-300 bg-[#f6f4ef] px-2 py-1 text-xs font-bold text-stone-950">
                      {student.suggestedPdfFilename}
                    </p>
                    <p className="mt-1 text-[11px] text-stone-600">1 compiled PDF · max 10 MB</p>
                  </div>
                  <button
                    type="button"
                    onClick={copyFilename}
                    className={`mt-2.5 inline-flex w-fit items-center gap-1.5 border-2 border-[#2c201b] px-3 py-1 text-xs font-bold transition ${
                      copiedName
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#fff1ea] text-[#c9532b] hover:bg-[#d85f31] hover:text-white'
                    }`}
                  >
                    {copiedName ? <Check size={13} /> : <Copy size={13} />}
                    {copiedName ? 'Copied!' : 'Copy filename'}
                  </button>
                </div>
              </div>
            </section>

            {/* FOCUSED 3-TAB WORKSPACE */}
            <section className="overflow-hidden border-[3px] border-[#2c201b] bg-[#f6f4ef] shadow-[5px_5px_0_#6d4432]">
              {/* Tab Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#2c201b] bg-[#2c201b] px-4 py-3 sm:px-5">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="SCAD Guide sections">
                  {SCAD_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.key)}
                        className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1.5 text-xs font-bold transition ${
                          active
                            ? 'border-[#1c1410] bg-[#f2b84b] text-[#1c1410] shadow-[2px_2px_0_#0f1b14]'
                            : 'border-[#7a6357]/60 bg-[#3d2d25] text-[#f5efe6] hover:border-[#f2b84b] hover:bg-[#4e3a30]'
                        }`}
                      >
                        <Icon size={14} />
                        {tab.label}
                        {tab.key === 'SUBMISSION' && checklistItems.length > 0 && (
                          <span
                            className={`ml-1 px-1.5 py-0.5 text-[10px] font-bold ${
                              active ? 'bg-[#203628] text-[#fffaf0]' : 'bg-emerald-700 text-white'
                            }`}
                          >
                            {checkedCount}/{checklistItems.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="hidden items-center gap-1.5 text-xs font-semibold text-[#f2b84b] md:inline-flex">
                  <Mail size={13} /> {guidelines.contactEmail}
                </p>
              </div>

              {/* TAB 1: RULE CHECKER + REJECTION PITFALLS */}
              {activeTab === 'CHECKER' && (
                <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-12">
                  {/* Rule Checker Form */}
                  <form
                    onSubmit={runScadCheck}
                    className="border-2 border-[#2c201b] bg-white p-5 shadow-[4px_4px_0_rgba(44,32,27,0.12)] lg:col-span-7"
                  >
                    <div className="border-b-2 border-dashed border-stone-200 pb-3">
                      <span className="inline-block bg-indigo-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        Interactive Rule Engine
                      </span>
                      <h2 className="mt-1 text-stone-950">Will SCAD count this internship?</h2>
                      <p className="mt-0.5 text-xs text-stone-600">
                        Enter your offer details to test against official GUC SCAD duration, working-hours, and semester rules.
                      </p>
                    </div>

                    <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                      <label className="text-xs font-bold text-stone-800 sm:col-span-2">
                        Activity type
                        <select
                          value={checker.activityKind}
                          onChange={(e) => setChecker((c) => ({ ...c, activityKind: e.target.value }))}
                          className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                        >
                          <option value="PRACTICAL_WORK">Practical work experience (real technical/field tasks)</option>
                          <option value="TRAINING_COURSE">Training / Course</option>
                          <option value="JOB_SHADOWING">Job shadowing (observation only)</option>
                          <option value="TEACHING">Teaching / TA activity</option>
                          <option value="LECTURE_BASED">Lecture-based internship</option>
                        </select>
                      </label>

                      <label className="text-xs font-bold text-stone-800">
                        Work arrangement
                        <select
                          value={checker.workArrangement}
                          onChange={(e) => setChecker((c) => ({ ...c, workArrangement: e.target.value }))}
                          className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                          className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                          className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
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
                              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    <div className="mt-4 space-y-2 border-t border-stone-200 pt-3 text-xs text-stone-800">
                      <label className="flex cursor-pointer items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={checker.relatedToField}
                          onChange={(e) => setChecker((c) => ({ ...c, relatedToField: e.target.checked }))}
                        />
                        Directly related to my field of study ({student.faculty} / {student.major})
                      </label>
                      {checker.timing === 'BACHELOR_SEMESTER' && (
                        <label className="flex cursor-pointer items-center gap-2 font-semibold">
                          <input
                            type="checkbox"
                            checked={checker.hasCoursesDuringBachelor}
                            onChange={(e) => setChecker((c) => ({ ...c, hasCoursesDuringBachelor: e.target.checked }))}
                          />
                          I am also taking regular courses during this Bachelor semester
                        </label>
                      )}
                      {req.petroleumExceptionWeeks != null && (
                        <label className="flex cursor-pointer items-center gap-2 font-semibold">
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
                      className="mt-4 inline-flex items-center gap-2 border-2 border-[#2c201b] bg-[#d85f31] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[3px_3px_0_#2c201b] transition hover:bg-[#b5451d] disabled:opacity-60"
                    >
                      <FileCheck2 size={15} />
                      {checking ? 'Checking rules...' : 'Check SCAD eligibility'}
                    </button>

                    {checkError && (
                      <p className="mt-3 border-2 border-rose-600 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                        {checkError}
                      </p>
                    )}

                    {checkResult && verdictUi && (
                      <div className={`mt-4 border-2 p-4 ${verdictUi.box}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${verdictUi.badge}`}>
                            {verdictUi.label}
                          </span>
                          {checkResult.countedWeeksEstimate != null && (
                            <span className="border border-current/30 bg-white/80 px-2 py-0.5 text-xs font-bold">
                              Est. counted: {checkResult.countedWeeksEstimate} / {checkResult.facultyRequirement.requiredWeeks} wks
                            </span>
                          )}
                        </div>
                        {checkResult.blockingReasons?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs font-semibold">
                            {checkResult.blockingReasons.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <XCircle size={15} className="mt-0.5 shrink-0 text-rose-700" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        {checkResult.reasons?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs">
                            {checkResult.reasons.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-700" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        {checkResult.warnings?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs">
                            {checkResult.warnings.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="mt-3 border-t border-current/15 pt-2 text-[11px] opacity-85">
                          Based on official SCAD guidelines. Unsure about a specific company? Email details to{' '}
                          <span className="font-bold">{guidelines.contactEmail}</span>.
                        </p>
                      </div>
                    )}
                  </form>

                  {/* Right Column: Common Rejection Pitfalls */}
                  <aside className="flex flex-col gap-4 lg:col-span-5">
                    <div className="overflow-hidden border-2 border-rose-800 bg-white shadow-[4px_4px_0_rgba(159,18,57,0.2)]">
                      <div className="flex items-center gap-2 border-b-2 border-rose-900 bg-rose-700 px-4 py-2.5 text-white">
                        <ShieldAlert size={17} />
                        <h2 className="text-white">When SCAD rejects an internship</h2>
                      </div>
                      <ul className="divide-y divide-rose-100 p-4 text-xs leading-5 text-stone-800">
                        {(guidelines.rejectionReasons ?? []).map((reason) => (
                          <li key={reason} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                            <XCircle size={14} className="mt-0.5 shrink-0 text-rose-600" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="border-2 border-[#203628] bg-emerald-50/90 p-4 text-xs text-emerald-950">
                      <p className="font-bold uppercase tracking-wider text-emerald-800">Quick pre-check tip</p>
                      <p className="mt-1 leading-5">
                        If a role mixes training sessions with hands-on project work, email the job description to{' '}
                        <span className="font-bold underline">{guidelines.contactEmail}</span> before starting so you have written confirmation.
                      </p>
                    </div>
                  </aside>
                </div>
              )}

              {/* TAB 2: SUBMISSION PACKET CHECKLIST + CYCLES */}
              {activeTab === 'SUBMISSION' && (
                <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-12">
                  {/* Left: Interactive Document Checklist */}
                  <div className="border-2 border-[#2c201b] bg-white p-5 shadow-[4px_4px_0_rgba(44,32,27,0.12)] lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-stone-200 pb-3">
                      <div>
                        <span className="inline-block bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Online Submission Packet
                        </span>
                        <h2 className="mt-1 text-stone-950">Required documents checklist</h2>
                      </div>
                      <span className="border-2 border-emerald-900 bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-[2px_2px_0_#064e3b]">
                        {checkedCount} / {checklistItems.length} READY ({checklistPct}%)
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-3 h-2.5 w-full overflow-hidden border border-[#2c201b]/30 bg-stone-200">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${checklistPct}%` }}
                      />
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {checklistItems.map((item, idx) => {
                        const checked = Boolean(checkedIds[item.id]);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-start gap-3 border-2 border-l-[5px] p-3 text-xs transition ${
                              checked
                                ? 'border-emerald-700 border-l-emerald-600 bg-emerald-50/90'
                                : 'border-[#2c201b]/20 border-l-stone-400 bg-white hover:border-[#2c201b]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChecklist(item.id)}
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className={`text-sm font-bold ${checked ? 'text-emerald-950 line-through decoration-emerald-700/60' : 'text-stone-950'}`}>
                                {idx + 1}. {item.title}
                              </p>
                              <p className="mt-0.5 leading-5 text-stone-700">{item.detail}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Submission Cycles + Support Letters */}
                  <div className="flex flex-col gap-5 lg:col-span-5">
                    <div className="overflow-hidden border-2 border-[#2c201b] bg-white shadow-[4px_4px_0_rgba(44,32,27,0.12)]">
                      <div className="flex items-center gap-2 border-b-2 border-[#2c201b] bg-indigo-800 px-4 py-2.5 text-white">
                        <CalendarClock size={17} />
                        <h2 className="text-white">Submission cycles</h2>
                      </div>
                      <div className="grid gap-2.5 p-4">
                        {(guidelines.submissionCycles ?? []).map((item) => (
                          <div key={item.cycle} className="border-2 border-indigo-200 border-l-[4px] border-l-indigo-600 bg-indigo-50/50 p-3 text-xs">
                            <p className="text-sm font-bold text-indigo-950">{item.cycle}</p>
                            <p className="mt-0.5 text-stone-700">{item.note}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-hidden border-2 border-[#2c201b] bg-white shadow-[4px_4px_0_rgba(44,32,27,0.12)]">
                      <div className="flex items-center gap-2 border-b-2 border-[#2c201b] bg-[#203628] px-4 py-2.5 text-white">
                        <Mail size={16} className="text-[#f2b84b]" />
                        <h2 className="text-white">Support letters & contact</h2>
                      </div>
                      <div className="p-4 text-xs text-stone-800">
                        <ul className="list-disc space-y-1.5 pl-4 leading-5 marker:text-[#d85f31]">
                          {(guidelines.supportLetterRules ?? []).map((rule) => (
                            <li key={rule}>{rule}</li>
                          ))}
                        </ul>
                        <div className="mt-3 border-t border-dashed border-stone-300 pt-3">
                          <a
                            href={`mailto:${guidelines.contactEmail}`}
                            className="inline-flex items-center gap-1.5 border-2 border-[#2c201b] bg-[#fff1ea] px-3 py-1.5 text-xs font-bold text-[#c9532b] transition hover:bg-[#d85f31] hover:text-white"
                          >
                            <Mail size={13} /> {guidelines.contactEmail}
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SEARCHABLE FAQ */}
              {activeTab === 'FAQ' && (
                <div className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-stone-200 pb-4">
                    <div>
                      <span className="inline-block bg-[#203628] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f2b84b]">
                        {filteredFaqs.length} of {faqs.length} Answers
                      </span>
                      <h2 className="mt-1 text-stone-950">Frequently asked SCAD questions</h2>
                    </div>
                    <label className="relative flex items-center">
                      <Search size={14} className="pointer-events-none absolute left-2.5 text-stone-500" />
                      <input
                        type="search"
                        value={faqQuery}
                        onChange={(e) => setFaqQuery(e.target.value)}
                        placeholder="Search FAQ (e.g. remote, hours, PDF)..."
                        className="w-72 py-1.5 pl-8 pr-3 text-xs"
                      />
                    </label>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {filteredFaqs.map((item, idx) => {
                      const isOpen = openFaqIndex === idx;
                      return (
                        <div
                          key={item.q}
                          className={`border-2 transition ${
                            isOpen
                              ? 'border-emerald-800 bg-white shadow-[3px_3px_0_#203628]'
                              : 'border-[#2c201b]/25 bg-white hover:border-[#2c201b]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                            className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold transition ${
                              isOpen ? 'bg-emerald-50 text-emerald-950' : 'text-stone-950 hover:bg-[#f6f4ef]'
                            }`}
                          >
                            <span>{item.q}</span>
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-bold ${
                                isOpen
                                  ? 'border-emerald-900 bg-emerald-600 text-white'
                                  : 'border-[#2c201b]/40 bg-[#f6f4ef] text-stone-800'
                              }`}
                            >
                              {isOpen ? '−' : '+'}
                            </span>
                          </button>
                          {isOpen && (
                            <p className="border-t border-emerald-200 bg-white px-4 py-3 text-sm leading-6 text-stone-700">
                              {item.a}
                            </p>
                          )}
                        </div>
                      );
                    })}
                    {filteredFaqs.length === 0 && (
                      <p className="border-2 border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
                        No FAQ entries match “{faqQuery}”.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </section>
  );
}
