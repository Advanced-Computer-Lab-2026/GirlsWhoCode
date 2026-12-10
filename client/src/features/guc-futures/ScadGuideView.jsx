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
    box: 'border-[#55704e] bg-[#ebf3e8] text-[#283b24]',
    badge: 'bg-[#55704e] text-[#fffaf0]',
    label: 'Counts toward SCAD requirement',
  },
  COUNTS_WITH_CONDITIONS: {
    box: 'border-[#c48d32] bg-[#fdf3d9] text-[#593a0c]',
    badge: 'bg-[#dfa644] text-[#2c1c10]',
    label: 'Counts — check conditions',
  },
  EXPERIENCE_ONLY: {
    box: 'border-[#4e7a74] bg-[#e7f1ef] text-[#23413d]',
    badge: 'bg-[#4e7a74] text-[#fffaf0]',
    label: 'Experience only (pre-Semester 5)',
  },
  NOT_COUNTED: {
    box: 'border-[#b35450] bg-[#fae9e7] text-[#66221f]',
    badge: 'bg-[#b35450] text-[#fffaf0]',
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
            className="border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
          >
            ← Café menu
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {guidelines?.portalUrl && (
              <a
                href={guidelines.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 border-2 border-[#5b3d2e] bg-[#fffaf0] px-3 py-1.5 text-xs font-bold text-[#4a3226] shadow-[2px_2px_0_#8b5e43] transition hover:bg-[#f4e6cf]"
              >
                Official SCAD Portal <ExternalLink size={13} />
              </a>
            )}
            <button
              type="button"
              onClick={onOpenOpportunities}
              className="border-2 border-[#5b3d2e] bg-[#c96436] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b]"
            >
              Browse SCAD Opportunities →
            </button>
          </div>
        </div>

        {/* Page Title */}
        <header>
          <p className="gf-pixel-label inline-flex items-center gap-1.5 border border-[#55704e]/50 bg-[#e6efe3] px-2.5 py-0.5 text-xs font-bold text-[#3a5235]">
            <BookOpen size={14} /> Official GUC SCAD Guidelines
          </p>
          <h1 className="mt-1 text-[#322118]">SCAD Internship Guide & Rule Checker</h1>
          <p className="mt-1 max-w-3xl text-sm font-semibold text-[#543b2e]">
            Tailored to your faculty and semester so you know your required weeks, can test any offer before accepting, and can assemble your submission PDF cleanly.
          </p>
        </header>

        {loading || !data ? (
          <div className="h-64 animate-pulse border-2 border-[#6d4432] bg-[#fffaf0]" />
        ) : (
          <>
            {/* AT-A-GLANCE PERSONAL SUMMARY CARD */}
            <section className="overflow-hidden border-[3px] border-[#5b3d2e] bg-[#f5ebd9] shadow-[5px_5px_0_#8b5e43]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#5b3d2e] bg-[#5d7357] px-4 py-3 sm:px-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#f6deb0]">
                    Your SCAD profile · Semester {student.currentSemester}
                  </p>
                  <p className="gf-readable-font mt-0.5 text-sm font-semibold text-[#fffaf0] sm:text-[15px]">
                    {student.fullName} — {student.faculty} ({student.major})
                  </p>
                </div>
                <span
                  className={`gf-readable-font inline-flex items-center gap-1.5 border-2 px-3 py-1 text-xs font-semibold shadow-[2px_2px_0_rgba(44,32,27,0.25)] ${
                    student.postSemester4Eligible
                      ? 'border-[#334a2e] bg-[#e6f2e2] text-[#283f23]'
                      : 'border-[#8f5e16] bg-[#fdf1cf] text-[#5e3d0b]'
                  }`}
                >
                  <ShieldCheck size={15} />
                  {student.postSemester4Eligible
                    ? `Sem ${student.currentSemester}: Counts for SCAD Credit`
                    : `Sem ${student.currentSemester}: Experience Only (Credit starts after Sem 4)`}
                </span>
              </div>

              <div className="grid gap-3.5 p-4 sm:p-5 md:grid-cols-3">
                {/* Tile 1: Required Weeks */}
                <div className="border-2 border-[#8b5e43]/40 border-l-[5px] border-l-[#8b5a3c] bg-[#fffdf7] p-3.5 shadow-[2px_2px_0_rgba(109,68,50,0.12)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8b5a3c]">Obligatory Duration</p>
                  <p className="gf-readable-font mt-1 text-xl font-bold text-[#322118]">{req.requiredWeeks} weeks total</p>
                  <p className="gf-readable-font mt-1 text-xs leading-5 text-[#5a4336]">{req.splitRule}</p>
                </div>

                {/* Tile 2: Minimum Block */}
                <div className="border-2 border-[#8b5e43]/40 border-l-[5px] border-l-[#5d7357] bg-[#fffdf7] p-3.5 shadow-[2px_2px_0_rgba(109,68,50,0.12)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4e6448]">Minimum Per Internship</p>
                  <p className="gf-readable-font mt-1 text-xl font-bold text-[#322118]">{req.minConsecutiveWeeks} consecutive weeks</p>
                  <p className="gf-readable-font mt-1 text-xs leading-5 text-[#5a4336]">
                    Must be practical field work (full-time or 120 consecutive part-time hrs = 1 month).
                  </p>
                </div>

                {/* Tile 3: Required PDF Filename */}
                <div className="flex flex-col justify-between border-2 border-[#8b5e43]/40 border-l-[5px] border-l-[#c96436] bg-[#fffdf7] p-3.5 shadow-[2px_2px_0_rgba(109,68,50,0.12)]">
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#b5552b]">
                      <FileText size={13} /> Required Submission Filename
                    </p>
                    <p className="gf-readable-font mt-1.5 break-all border border-[#d6c2a5] bg-[#f8efe0] px-2 py-1 text-xs font-semibold text-[#322118]">
                      {student.suggestedPdfFilename}
                    </p>
                    <p className="gf-readable-font mt-1 text-xs text-[#6d5446]">1 compiled PDF · max 10 MB</p>
                  </div>
                  <button
                    type="button"
                    onClick={copyFilename}
                    className={`mt-2.5 inline-flex w-fit items-center gap-1.5 border-2 px-3 py-1 text-xs font-bold transition ${
                      copiedName
                        ? 'border-[#3d5437] bg-[#5d7357] text-[#fffaf0]'
                        : 'border-[#c96436] bg-[#faeae2] text-[#9e431c] hover:bg-[#c96436] hover:text-[#fffaf0]'
                    }`}
                  >
                    {copiedName ? <Check size={13} /> : <Copy size={13} />}
                    {copiedName ? 'Copied!' : 'Copy filename'}
                  </button>
                </div>
              </div>
            </section>

            {/* FOCUSED 3-TAB WORKSPACE */}
            <section className="overflow-hidden border-[3px] border-[#5b3d2e] bg-[#f5ebd9] shadow-[5px_5px_0_#8b5e43]">
              {/* Warm Wood Tab Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#5b3d2e] bg-[#7c513b] px-4 py-3 sm:px-5">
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
                            ? 'border-[#4a2e1d] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#4a2e1d]'
                            : 'border-[#d6b898]/50 bg-[#8f6249] text-[#fff8ee] hover:border-[#f2ca7e] hover:bg-[#9f7056]'
                        }`}
                      >
                        <Icon size={14} />
                        {tab.label}
                        {tab.key === 'SUBMISSION' && checklistItems.length > 0 && (
                          <span
                            className={`ml-1 px-1.5 py-0.5 text-[10px] font-bold ${
                              active ? 'bg-[#5d7357] text-[#fffaf0]' : 'bg-[#5d7357] text-[#fffaf0]'
                            }`}
                          >
                            {checkedCount}/{checklistItems.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="gf-readable-font hidden items-center gap-1.5 text-xs font-medium text-[#f8dfb5] md:inline-flex">
                  <Mail size={13} /> {guidelines.contactEmail}
                </p>
              </div>

              {/* TAB 1: RULE CHECKER + REJECTION PITFALLS */}
              {activeTab === 'CHECKER' && (
                <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-12">
                  {/* Rule Checker Form */}
                  <form
                    onSubmit={runScadCheck}
                    className="border-2 border-[#8b5e43]/55 bg-[#fffdf7] p-5 shadow-[3px_3px_0_rgba(109,68,50,0.14)] lg:col-span-7"
                  >
                    <div className="border-b-2 border-dashed border-[#d8c5a8] pb-3">
                      <span className="inline-block border border-[#5d7357]/40 bg-[#e6efe3] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#3a5235]">
                        Interactive Rule Engine
                      </span>
                      <h2 className="mt-1 text-[#322118]">Will SCAD count this internship?</h2>
                      <p className="gf-readable-font mt-0.5 text-xs leading-5 text-[#6d5446]">
                        Enter your offer details to test against official GUC SCAD duration, working-hours, and semester rules.
                      </p>
                    </div>

                    <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                      <label className="text-xs font-bold text-[#4a3226] sm:col-span-2">
                        Activity type
                        <select
                          value={checker.activityKind}
                          onChange={(e) => setChecker((c) => ({ ...c, activityKind: e.target.value }))}
                          className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                        >
                          <option value="PRACTICAL_WORK">Practical work experience (real technical/field tasks)</option>
                          <option value="TRAINING_COURSE">Training / Course</option>
                          <option value="JOB_SHADOWING">Job shadowing (observation only)</option>
                          <option value="TEACHING">Teaching / TA activity</option>
                          <option value="LECTURE_BASED">Lecture-based internship</option>
                        </select>
                      </label>

                      <label className="text-xs font-bold text-[#4a3226]">
                        Work arrangement
                        <select
                          value={checker.workArrangement}
                          onChange={(e) => setChecker((c) => ({ ...c, workArrangement: e.target.value }))}
                          className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                        >
                          <option value="FULL_TIME">Full-time</option>
                          <option value="PART_TIME">Part-time / Project / Freelance</option>
                        </select>
                      </label>

                      <label className="text-xs font-bold text-[#4a3226]">
                        When are you doing it?
                        <select
                          value={checker.timing}
                          onChange={(e) => setChecker((c) => ({ ...c, timing: e.target.value }))}
                          className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                        >
                          <option value="SUMMER_VACATION">Summer / Mid-year recess</option>
                          <option value="PARALLEL_SEMESTER">Parallel to regular semester</option>
                          <option value="BACHELOR_SEMESTER">During Bachelor semester</option>
                        </select>
                      </label>

                      <label className="text-xs font-bold text-[#4a3226]">
                        Consecutive duration (weeks)
                        <input
                          type="number"
                          min="1"
                          max="52"
                          value={checker.durationWeeks}
                          onChange={(e) => setChecker((c) => ({ ...c, durationWeeks: e.target.value }))}
                          className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                        />
                      </label>

                      {checker.workArrangement === 'FULL_TIME' ? (
                        <>
                          <label className="text-xs font-bold text-[#4a3226]">
                            Working days / week
                            <input
                              type="number"
                              min="1"
                              max="7"
                              value={checker.daysPerWeek}
                              onChange={(e) => setChecker((c) => ({ ...c, daysPerWeek: e.target.value }))}
                              className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="text-xs font-bold text-[#4a3226]">
                            Hours / day
                            <input
                              type="number"
                              min="1"
                              max="16"
                              value={checker.hoursPerDay}
                              onChange={(e) => setChecker((c) => ({ ...c, hoursPerDay: e.target.value }))}
                              className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                            />
                          </label>
                        </>
                      ) : (
                        <>
                          <label className="text-xs font-bold text-[#4a3226]">
                            Hours / week (max 20 in term)
                            <input
                              type="number"
                              min="1"
                              max="80"
                              value={checker.weeklyHours}
                              onChange={(e) => setChecker((c) => ({ ...c, weeklyHours: e.target.value }))}
                              className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="text-xs font-bold text-[#4a3226]">
                            Total consecutive hours (optional)
                            <input
                              type="number"
                              min="1"
                              max="2000"
                              placeholder="120 hrs = 1 month"
                              value={checker.consecutiveHours}
                              onChange={(e) => setChecker((c) => ({ ...c, consecutiveHours: e.target.value }))}
                              className="gf-readable-font mt-1 w-full px-2.5 py-1.5 text-sm font-normal"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    <div className="gf-readable-font mt-4 space-y-2 border-t border-[#e5d5bc] pt-3 text-xs text-[#4a3226]">
                      <label className="flex cursor-pointer items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={checker.relatedToField}
                          onChange={(e) => setChecker((c) => ({ ...c, relatedToField: e.target.checked }))}
                        />
                        Directly related to my field of study ({student.faculty} / {student.major})
                      </label>
                      {checker.timing === 'BACHELOR_SEMESTER' && (
                        <label className="flex cursor-pointer items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            checked={checker.hasCoursesDuringBachelor}
                            onChange={(e) => setChecker((c) => ({ ...c, hasCoursesDuringBachelor: e.target.checked }))}
                          />
                          I am also taking regular courses during this Bachelor semester
                        </label>
                      )}
                      {req.petroleumExceptionWeeks != null && (
                        <label className="flex cursor-pointer items-center gap-2 font-medium">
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
                      className="mt-4 inline-flex items-center gap-2 border-2 border-[#5b3d2e] bg-[#c96436] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#fffaf0] shadow-[3px_3px_0_#6d4432] transition hover:bg-[#b5552b] disabled:opacity-60"
                    >
                      <FileCheck2 size={15} />
                      {checking ? 'Checking rules...' : 'Check SCAD eligibility'}
                    </button>

                    {checkError && (
                      <p className="gf-readable-font mt-3 border-2 border-[#b35450] bg-[#fae9e7] px-3 py-2 text-xs font-semibold text-[#6e2421]">
                        {checkError}
                      </p>
                    )}

                    {checkResult && verdictUi && (
                      <div className={`gf-readable-font mt-4 border-2 p-4 ${verdictUi.box}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${verdictUi.badge}`}>
                            {verdictUi.label}
                          </span>
                          {checkResult.countedWeeksEstimate != null && (
                            <span className="border border-current/25 bg-[#fffdf7]/85 px-2 py-0.5 text-xs font-semibold">
                              Est. counted: {checkResult.countedWeeksEstimate} / {checkResult.facultyRequirement.requiredWeeks} wks
                            </span>
                          )}
                        </div>
                        {checkResult.blockingReasons?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs font-semibold leading-5">
                            {checkResult.blockingReasons.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <XCircle size={15} className="mt-0.5 shrink-0 text-[#b35450]" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        {checkResult.reasons?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs leading-5">
                            {checkResult.reasons.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#55704e]" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        {checkResult.warnings?.length > 0 && (
                          <ul className="mt-2.5 space-y-1.5 text-xs leading-5">
                            {checkResult.warnings.map((item) => (
                              <li key={item} className="flex items-start gap-1.5">
                                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#b57a1e]" /> {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="mt-3 border-t border-current/15 pt-2 text-xs opacity-90">
                          Based on official SCAD guidelines. Unsure about a specific company? Email details to{' '}
                          <span className="font-bold">{guidelines.contactEmail}</span>.
                        </p>
                      </div>
                    )}
                  </form>

                  {/* Right Column: Common Rejection Pitfalls */}
                  <aside className="flex flex-col gap-4 lg:col-span-5">
                    <div className="overflow-hidden border-2 border-[#b35450]/75 bg-[#fffdf7] shadow-[3px_3px_0_rgba(179,84,80,0.18)]">
                      <div className="flex items-center gap-2 border-b-2 border-[#94423f] bg-[#b85c57] px-4 py-2.5 text-[#fffaf0]">
                        <ShieldAlert size={17} />
                        <h2 className="text-[#fffaf0]">When SCAD rejects an internship</h2>
                      </div>
                      <ul className="gf-readable-font divide-y divide-[#f0d8d5] p-4 text-[13px] leading-5 text-[#4a3226]">
                        {(guidelines.rejectionReasons ?? []).map((reason) => (
                          <li key={reason} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                            <XCircle size={14} className="mt-0.5 shrink-0 text-[#b85c57]" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="border-2 border-[#5d7357]/60 bg-[#ebf3e8] p-4 text-[#2f452b]">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#466141]">Quick pre-check tip</p>
                      <p className="gf-readable-font mt-1 text-[13px] leading-5">
                        If a role mixes training sessions with hands-on project work, email the job description to{' '}
                        <span className="font-semibold underline">{guidelines.contactEmail}</span> before starting so you have written confirmation.
                      </p>
                    </div>
                  </aside>
                </div>
              )}

              {/* TAB 2: SUBMISSION PACKET CHECKLIST + CYCLES */}
              {activeTab === 'SUBMISSION' && (
                <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-12">
                  {/* Left: Interactive Document Checklist */}
                  <div className="border-2 border-[#8b5e43]/55 bg-[#fffdf7] p-5 shadow-[3px_3px_0_rgba(109,68,50,0.14)] lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-[#d8c5a8] pb-3">
                      <div>
                        <span className="inline-block border border-[#5d7357]/40 bg-[#e6efe3] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#3a5235]">
                          Online Submission Packet
                        </span>
                        <h2 className="mt-1 text-[#322118]">Required documents checklist</h2>
                      </div>
                      <span className="border-2 border-[#466141] bg-[#5d7357] px-3 py-1 text-xs font-bold text-[#fffaf0] shadow-[2px_2px_0_#3a4f35]">
                        {checkedCount} / {checklistItems.length} READY ({checklistPct}%)
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-3 h-2.5 w-full overflow-hidden border border-[#8b5e43]/35 bg-[#efe2cc]">
                      <div
                        className="h-full bg-[#5d7357] transition-all duration-300"
                        style={{ width: `${checklistPct}%` }}
                      />
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {checklistItems.map((item, idx) => {
                        const checked = Boolean(checkedIds[item.id]);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-start gap-3 border-2 border-l-[5px] p-3 transition ${
                              checked
                                ? 'border-[#5d7357] border-l-[#5d7357] bg-[#ebf3e8]'
                                : 'border-[#d6c2a5] border-l-[#c96436] bg-[#fffdf7] hover:border-[#8b5e43]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChecklist(item.id)}
                              className="mt-0.5 shrink-0"
                            />
                            <div className="gf-readable-font min-w-0">
                              <p className={`text-sm font-semibold ${checked ? 'text-[#2f452b] line-through decoration-[#5d7357]/70' : 'text-[#322118]'}`}>
                                {idx + 1}. {item.title}
                              </p>
                              <p className="mt-0.5 text-xs leading-5 text-[#5a4336]">{item.detail}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Submission Cycles + Support Letters */}
                  <div className="flex flex-col gap-5 lg:col-span-5">
                    <div className="overflow-hidden border-2 border-[#8b5e43]/60 bg-[#fffdf7] shadow-[3px_3px_0_rgba(109,68,50,0.14)]">
                      <div className="flex items-center gap-2 border-b-2 border-[#5b3d2e] bg-[#c96436] px-4 py-2.5 text-[#fffaf0]">
                        <CalendarClock size={17} />
                        <h2 className="text-[#fffaf0]">Submission cycles</h2>
                      </div>
                      <div className="gf-readable-font grid gap-2.5 p-4">
                        {(guidelines.submissionCycles ?? []).map((item) => (
                          <div key={item.cycle} className="border border-[#e3c8a4] border-l-[4px] border-l-[#c96436] bg-[#fdf5e8] p-3">
                            <p className="text-sm font-semibold text-[#6e3217]">{item.cycle}</p>
                            <p className="mt-0.5 text-xs leading-5 text-[#5a4336]">{item.note}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-hidden border-2 border-[#8b5e43]/60 bg-[#fffdf7] shadow-[3px_3px_0_rgba(109,68,50,0.14)]">
                      <div className="flex items-center gap-2 border-b-2 border-[#466141] bg-[#5d7357] px-4 py-2.5 text-[#fffaf0]">
                        <Mail size={16} className="text-[#f6deb0]" />
                        <h2 className="text-[#fffaf0]">Support letters & contact</h2>
                      </div>
                      <div className="p-4 text-[#4a3226]">
                        <ul className="gf-readable-font list-disc space-y-1.5 pl-4 text-[13px] leading-5 marker:text-[#c96436]">
                          {(guidelines.supportLetterRules ?? []).map((rule) => (
                            <li key={rule}>{rule}</li>
                          ))}
                        </ul>
                        <div className="mt-3 border-t border-dashed border-[#d8c5a8] pt-3">
                          <a
                            href={`mailto:${guidelines.contactEmail}`}
                            className="gf-readable-font inline-flex items-center gap-1.5 border-2 border-[#c96436] bg-[#faeae2] px-3 py-1.5 text-xs font-semibold text-[#9e431c] transition hover:bg-[#c96436] hover:text-[#fffaf0]"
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
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d8c5a8] pb-4">
                    <div>
                      <span className="inline-block border border-[#5d7357]/40 bg-[#e6efe3] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#3a5235]">
                        {filteredFaqs.length} of {faqs.length} Answers
                      </span>
                      <h2 className="mt-1 text-[#322118]">Frequently asked SCAD questions</h2>
                    </div>
                    <label className="relative flex items-center">
                      <Search size={14} className="pointer-events-none absolute left-2.5 text-[#7c513b]" />
                      <input
                        type="search"
                        value={faqQuery}
                        onChange={(e) => setFaqQuery(e.target.value)}
                        placeholder="Search FAQ (e.g. remote, hours, PDF)..."
                        className="gf-readable-font w-72 py-1.5 pl-8 pr-3 text-xs"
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
                              ? 'border-[#5d7357] bg-[#fffdf7] shadow-[3px_3px_0_rgba(93,115,87,0.28)]'
                              : 'border-[#d6c2a5] bg-[#fffdf7] hover:border-[#8b5e43]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                            className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold transition ${
                              isOpen ? 'bg-[#ebf3e8] text-[#283b24]' : 'text-[#322118] hover:bg-[#f8efe0]'
                            }`}
                          >
                            <span className="gf-readable-font">{item.q}</span>
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-bold ${
                                isOpen
                                  ? 'border-[#466141] bg-[#5d7357] text-[#fffaf0]'
                                  : 'border-[#c4ad8e] bg-[#f5ebd9] text-[#5b3d2e]'
                              }`}
                            >
                              {isOpen ? '−' : '+'}
                            </span>
                          </button>
                          {isOpen && (
                            <p className="gf-readable-font border-t border-[#cde0c7] bg-[#fffdf7] px-4 py-3 text-sm leading-6 text-[#543b2e]">
                              {item.a}
                            </p>
                          )}
                        </div>
                      );
                    })}
                    {filteredFaqs.length === 0 && (
                      <p className="gf-readable-font border-2 border-dashed border-[#c4ad8e] bg-[#fffdf7] p-6 text-center text-sm text-[#6d5446]">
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
