import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  LayoutGrid,
  Link2,
  LoaderCircle,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Coffee,
  Trash2,
  X,
} from 'lucide-react';
import api from '../lib/api.js';
import { StaffConfirmModal } from '../features/guc-futures/StaffConfirmModal.jsx';
import { StaffSlideOver } from '../features/guc-futures/StaffSlideOver.jsx';

const MILESTONE_TYPES = [
  ['BACHELOR_PROJECT', 'Assigned Bachelor Project'],
  ['ACCEPTED_GRADUATION_PLAN', 'Accepted Graduation Plan'],
  ['EXIT_EXAM_APPROVED', 'Approved Exit Exam'],
  ['SEMESTER_STANDING', 'Good Academic Standing'],
];

const MILESTONE_META = {
  BACHELOR_PROJECT: { label: 'Assigned Bachelor Project', accent: 'border-l-[#c96436]', badge: 'bg-[#c96436] text-[#fffaf0]' },
  ACCEPTED_GRADUATION_PLAN: { label: 'Accepted Graduation Plan', accent: 'border-l-[#5d7357]', badge: 'bg-[#5d7357] text-[#fffaf0]' },
  EXIT_EXAM_APPROVED: { label: 'Approved Exit Exam', accent: 'border-l-[#4e7a74]', badge: 'bg-[#4e7a74] text-[#fffaf0]' },
  SEMESTER_STANDING: { label: 'Good Academic Standing', accent: 'border-l-[#dfa644]', badge: 'bg-[#dfa644] text-[#2c1c10]' },
};

const readableKey = (key) => String(key ?? '').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function CoordinatorGucFuturesPage() {
  const [section, setSection] = useState('overview'); // overview | courses | milestones | electives
  const [data, setData] = useState({
    courses: [],
    competencies: [],
    allCompetencies: [],
    mappings: [],
    milestoneMappings: [],
    publishedPathwayCount: 0,
  });
  const [electiveContext, setElectiveContext] = useState({ students: [], pathways: [], upcomingTerms: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Slide-over drawer ('course' | 'milestone' | null)
  const [drawer, setDrawer] = useState(null);

  // Course Mapping list filters & pagination
  const COURSE_PAGE_SIZE = 4;
  const [listFacultyFilter, setListFacultyFilter] = useState('ALL');
  const [listSearch, setListSearch] = useState('');
  const [coursePage, setCoursePage] = useState(1);

  // Course Mapping modal state
  const [drawerFacultyFilter, setDrawerFacultyFilter] = useState('ALL');
  const [drawerCourseSearch, setDrawerCourseSearch] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedCompetencyKey, setSelectedCompetencyKey] = useState('');

  // Milestone Mapping state & pagination
  const MILESTONE_PAGE_SIZE = 4;
  const [milestoneFacultyFilter, setMilestoneFacultyFilter] = useState('ALL');
  const [milestonePage, setMilestonePage] = useState(1);
  const [milestoneForm, setMilestoneForm] = useState({
    milestoneType: 'BACHELOR_PROJECT',
    label: 'Assigned Bachelor Project',
    faculty: 'ALL',
    competencyKey: '',
  });

  // Elective Relevance Inspector state (Req 219)
  const [studentSearch, setStudentSearch] = useState('');
  const [guidanceQuery, setGuidanceQuery] = useState({ studentId: '', pathwayId: '', termId: '' });
  const [guidanceResult, setGuidanceResult] = useState(null);
  const [guidanceLoading, setGuidanceLoading] = useState(false);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState(null);

  const applyResponses = useCallback(([mappingsRes, contextRes]) => {
    const result = mappingsRes.data?.data ?? {
      courses: [],
      competencies: [],
      allCompetencies: [],
      mappings: [],
      milestoneMappings: [],
      publishedPathwayCount: 0,
    };
    const ctx = contextRes.data?.data ?? { students: [], pathways: [], upcomingTerms: [] };
    setData(result);
    setElectiveContext(ctx);
    setSelectedCourseId((current) => current || result.courses[0]?.id || '');
    const activeCompetency = (key) => result.competencies.some((item) => item.key === key) ? key : (result.competencies[0]?.key ?? '');
    setSelectedCompetencyKey(activeCompetency);
    setMilestoneForm((current) => ({
      ...current,
      competencyKey: activeCompetency(current.competencyKey),
    }));
    setGuidanceQuery((current) => ({
      studentId: current.studentId || ctx.students[0]?.id || '',
      pathwayId: ctx.pathways.some((pathway) => pathway.id === current.pathwayId) ? current.pathwayId : (ctx.pathways[0]?.id ?? ''),
      termId: current.termId || ctx.upcomingTerms[0]?.id || '',
    }));
    setGuidanceResult(null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applyResponses(await Promise.all([
        api.get('/guc-futures/coordinator/course-mappings'),
        api.get('/guc-futures/coordinator/elective-guidance-context'),
      ]));
    } catch {
      setError('Could not load the Coordinator GUC Futures workspace.');
    } finally {
      setLoading(false);
    }
  }, [applyResponses]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/guc-futures/coordinator/course-mappings'),
      api.get('/guc-futures/coordinator/elective-guidance-context'),
    ])
      .then((responses) => { if (mounted) applyResponses(responses); })
      .catch(() => { if (mounted) setError('Could not load the Coordinator GUC Futures workspace.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [applyResponses]);

  const faculties = useMemo(() => {
    const set = new Set();
    for (const course of data.courses ?? []) {
      for (const fac of course.faculties ?? []) set.add(fac);
    }
    for (const m of data.milestoneMappings ?? []) {
      if (m.faculty && m.faculty !== 'ALL') set.add(m.faculty);
    }
    return ['ALL', ...[...set].sort()];
  }, [data.courses, data.milestoneMappings]);

  const competencyLabelByKey = useMemo(() => {
    const map = new Map();
    for (const c of data.allCompetencies ?? data.competencies ?? []) {
      map.set(c.key, c.label);
    }
    return map;
  }, [data.allCompetencies, data.competencies]);

  const drawerCourses = useMemo(() => {
    const q = drawerCourseSearch.trim().toLowerCase();
    return (data.courses ?? []).filter((course) => {
      if (drawerFacultyFilter !== 'ALL' && !(course.faculties ?? []).includes(drawerFacultyFilter)) return false;
      if (q) {
        const hay = `${course.courseCode} ${course.name} ${(course.faculties ?? []).join(' ')} ${course.courseType ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.courses, drawerFacultyFilter, drawerCourseSearch]);

  const filteredCourseMappings = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return (data.mappings ?? []).filter((map) => {
      if (listFacultyFilter !== 'ALL' && !(map.course?.faculties ?? []).includes(listFacultyFilter)) return false;
      if (q) {
        const hay = `${map.course?.courseCode ?? ''} ${map.course?.name ?? ''} ${map.competencyKey} ${map.competencyLabel ?? ''} ${(map.pathways ?? []).map((p) => p.title).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.mappings, listFacultyFilter, listSearch]);

  const totalCoursePages = Math.max(1, Math.ceil(filteredCourseMappings.length / COURSE_PAGE_SIZE));
  const safeCoursePage = Math.min(coursePage, totalCoursePages);
  const pagedCourseMappings = useMemo(() => {
    const start = (safeCoursePage - 1) * COURSE_PAGE_SIZE;
    return filteredCourseMappings.slice(start, start + COURSE_PAGE_SIZE);
  }, [filteredCourseMappings, safeCoursePage]);

  const filteredMilestones = useMemo(() => {
    if (milestoneFacultyFilter === 'ALL') return data.milestoneMappings ?? [];
    return (data.milestoneMappings ?? []).filter((m) => m.faculty === milestoneFacultyFilter);
  }, [data.milestoneMappings, milestoneFacultyFilter]);

  const totalMilestonePages = Math.max(1, Math.ceil(filteredMilestones.length / MILESTONE_PAGE_SIZE));
  const safeMilestonePage = Math.min(milestonePage, totalMilestonePages);
  const pagedMilestones = useMemo(() => {
    const start = (safeMilestonePage - 1) * MILESTONE_PAGE_SIZE;
    return filteredMilestones.slice(start, start + MILESTONE_PAGE_SIZE);
  }, [filteredMilestones, safeMilestonePage]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = electiveContext.students ?? [];
    if (!q) return list;
    return list.filter((s) => `${s.studentNumber} ${s.studentName} ${s.faculty ?? ''} ${s.major ?? ''}`.toLowerCase().includes(q));
  }, [electiveContext.students, studentSearch]);

  const selectedCourse = useMemo(
    () => (data.courses ?? []).find((c) => c.id === selectedCourseId) ?? null,
    [data.courses, selectedCourseId],
  );

  const selectedCourseExistingSkills = useMemo(() => {
    if (!selectedCourseId) return [];
    return (data.mappings ?? [])
      .filter((m) => m.course?.id === selectedCourseId)
      .map((m) => m.competencyLabel || readableKey(m.competencyKey));
  }, [data.mappings, selectedCourseId]);

  const selectedActiveComp = useMemo(
    () => (data.competencies ?? []).find((c) => c.key === selectedCompetencyKey) ?? null,
    [data.competencies, selectedCompetencyKey],
  );

  const selectedMilestoneComp = useMemo(
    () => (data.competencies ?? []).find((c) => c.key === milestoneForm.competencyKey) ?? null,
    [data.competencies, milestoneForm.competencyKey],
  );

  const selectedStudent = useMemo(
    () => (electiveContext.students ?? []).find((s) => s.id === guidanceQuery.studentId) ?? null,
    [electiveContext.students, guidanceQuery.studentId],
  );

  const mappedCourseCount = useMemo(
    () => new Set((data.mappings ?? []).map((m) => m.course?.id).filter(Boolean)).size,
    [data.mappings],
  );

  const retiredMappingCount = useMemo(
    () => (data.mappings ?? []).filter((m) => m.competencyRetired).length
      + (data.milestoneMappings ?? []).filter((m) => m.competencyRetired).length,
    [data.mappings, data.milestoneMappings],
  );

  function openCourseDrawer() {
    setError('');
    setDrawerCourseSearch('');
    setDrawerFacultyFilter('ALL');
    if (!selectedCourseId && data.courses[0]) setSelectedCourseId(data.courses[0].id);
    if (!selectedCompetencyKey && data.competencies[0]) setSelectedCompetencyKey(data.competencies[0].key);
    setDrawer('course');
  }

  function openMilestoneDrawer() {
    setError('');
    setMilestoneForm((current) => ({
      ...current,
      competencyKey: current.competencyKey || data.competencies[0]?.key || '',
    }));
    setDrawer('milestone');
  }

  async function submitCourseMapping(event) {
    event.preventDefault();
    if (!selectedCourseId || !selectedCompetencyKey) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/guc-futures/coordinator/course-mappings', {
        courseId: selectedCourseId,
        competencyKey: selectedCompetencyKey,
      });
      const outcome = response.data?.data?.outcome;
      const course = data.courses.find((c) => c.id === selectedCourseId);
      const label = course ? `${course.courseCode}` : 'Course';
      if (outcome === 'alreadyActive') {
        setNotice(`${label} is already mapped to ${selectedCompetencyKey}.`);
      } else if (outcome === 'reactivated') {
        setNotice(`Reactivated mapping: ${label} → ${selectedCompetencyKey}.`);
      } else {
        setNotice(`Mapped ${label} → ${selectedCompetencyKey}.`);
      }
      setDrawer(null);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not save this course mapping.');
    } finally {
      setSaving(false);
    }
  }

  function requestRetireCourseMapping(map) {
    setConfirmState({
      title: `Retire ${map.course.courseCode} → ${map.competencyKey}?`,
      description: 'Retiring removes this course from future GUC Futures competency matching without touching the course catalogue or prerequisites.',
      consequences: [
        'Official course definitions, credit hours, and prerequisite rules remain completely untouched.',
        'You can re-map this course to the same competency anytime.',
      ],
      confirmLabel: 'Retire mapping',
      tone: 'warning',
      action: async () => {
        setBusyId(map.id);
        setError('');
        setNotice('');
        try {
          await api.patch(`/guc-futures/coordinator/course-mappings/${map.id}/retire`, {});
          setNotice(`Retired mapping ${map.course.courseCode} → ${map.competencyKey}.`);
          await load();
        } catch {
          setError('Could not retire this course mapping.');
        } finally {
          setBusyId('');
        }
      },
    });
  }

  async function submitMilestoneMapping(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/guc-futures/coordinator/milestone-mappings', milestoneForm);
      const outcome = response.data?.data?.outcome;
      if (outcome === 'alreadyActive') {
        setNotice(`${milestoneForm.label} (${milestoneForm.faculty}) is already mapped to ${milestoneForm.competencyKey}.`);
      } else if (outcome === 'reactivated') {
        setNotice(`Reactivated milestone mapping: ${milestoneForm.label} → ${milestoneForm.competencyKey}.`);
      } else {
        setNotice(`Mapped ${milestoneForm.label} (${milestoneForm.faculty}) → ${milestoneForm.competencyKey}.`);
      }
      setDrawer(null);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not save this milestone mapping.');
    } finally {
      setSaving(false);
    }
  }

  function requestRetireMilestoneMapping(map) {
    setConfirmState({
      title: `Retire ${map.label} → ${map.competencyKey}?`,
      description: `Removes this milestone mapping for ${map.faculty === 'ALL' ? 'all faculties' : map.faculty} from GUC Futures evidence calculations.`,
      consequences: [
        'Student graduation plans, bachelor projects, and exit exam records are never altered.',
        'You can reactivate this mapping later if needed.',
      ],
      confirmLabel: 'Retire milestone map',
      tone: 'warning',
      action: async () => {
        setBusyId(map.id);
        setError('');
        setNotice('');
        try {
          await api.patch(`/guc-futures/coordinator/milestone-mappings/${map.id}/retire`, {});
          setNotice(`Retired milestone mapping ${map.label} → ${map.competencyKey}.`);
          await load();
        } catch {
          setError('Could not retire this milestone mapping.');
        } finally {
          setBusyId('');
        }
      },
    });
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
      setGuidanceResult(null);
      setError(requestError.response?.data?.error?.message ?? 'Eligible elective relevance could not be loaded.');
    } finally {
      setGuidanceLoading(false);
    }
  }

  async function executeConfirm() {
    if (!confirmState?.action) return;
    const action = confirmState.action;
    setConfirmState(null);
    await action();
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'courses', label: 'Course Mappings', icon: Link2, count: data.mappings.length },
    { id: 'milestones', label: 'Academic Milestones', icon: Award, count: data.milestoneMappings.length },
    { id: 'electives', label: 'Elective Relevance', icon: Compass },
  ];

  const coveredCount = guidanceResult?.coveredCompetencyKeys?.length ?? 0;
  const totalPathwaySkills = guidanceResult?.pathway?.competencyKeys?.length ?? 0;
  const coveragePct = totalPathwaySkills > 0 ? Math.round((coveredCount / totalPathwaySkills) * 100) : 0;

  return (
    <main data-guc-futures-staff>
      {/* Card 1: Warm Sage Header & Metadata Boundary */}
      <section className="gfs-frame overflow-hidden">
        <header className="gfs-desk-header flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#5b3d2e] px-5 py-4 sm:px-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f6deb0]">
              <Coffee size={13} aria-hidden="true" /> GUC Futures · Coordinator
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#fffaf0]">
              Curriculum &amp; Elective Desk
            </h1>
            <p className="mt-0.5 text-xs text-[#f2e2d2] sm:text-sm">
              Map faculty courses and academic milestones to pathway skills, and inspect eligible elective alignment.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border-2 border-[#76513d] bg-[#fffaf0] px-3.5 py-1.5 text-xs font-bold text-[#322118] shadow-[2px_2px_0_#322118] transition hover:bg-[#f2ca7e] disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </header>

        <div className="gfs-desk-note flex items-start gap-2.5 px-5 py-3 text-xs font-semibold sm:px-6">
          <Lock size={14} className="mt-0.5 shrink-0" />
          <p>
            <strong>Metadata &amp; read-only guidance only:</strong> GUC Futures never changes official course catalogue records, prerequisites, course eligibility rules, or student schedules.
          </p>
        </div>
      </section>

      {/* Card 2: Warm Wood Navigation & Workspace */}
      <section className="gfs-workspace gfs-frame overflow-hidden">
        {/* Warm Wood Tab Bar */}
        <nav
          aria-label="Coordinator sections"
          role="tablist"
          className="flex flex-wrap items-center gap-2 border-b-2 border-[#5b3d2e] bg-[#7c513b] px-4 py-3 sm:px-5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[#4a2e1d] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#4a2e1d]'
                    : 'border-[#d6b898]/50 bg-[#8f6249] text-[#fff8ee] hover:border-[#f2ca7e] hover:bg-[#9f7056]'
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-[#5d7357] text-[#fffaf0]' : 'bg-[#5d7357] text-[#fffaf0]'}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Workspace Body */}
        <div className="gfs-workspace-body space-y-4 p-4 sm:p-5">
          {error && (
            <div role="alert" className="flex items-start justify-between gap-3 border-2 border-[#b35450] bg-[#fae9e7] px-4 py-2.5 text-sm font-semibold text-[#6e2421]">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
            </div>
          )}
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 border-2 border-[#55704e] bg-[#ebf3e8] px-4 py-2.5 text-sm font-semibold text-[#283b24]">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice"><X size={16} /></button>
            </div>
          )}

          {/* ===============================================================
              OVERVIEW HUB (3 Calm Color-Coded Station Cards)
             =============================================================== */}
          {section === 'overview' && (
            <div className="space-y-4">
              {retiredMappingCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#c48d32] border-l-[5px] border-l-[#c96436] bg-[#fdf3d9] px-4 py-3 text-xs text-[#593a0c]">
                  <p className="flex items-center gap-2 font-semibold">
                    <AlertTriangle size={15} className="shrink-0 text-[#c96436]" />
                    <span>
                      {retiredMappingCount} active mapping{retiredMappingCount === 1 ? ' references' : 's reference'} a competency retired by Administration. Historical links remain preserved until you retire them.
                    </span>
                  </p>
                  <button type="button" onClick={() => setSection('courses')} className="gfs-btn-gold px-3 py-1 text-xs">
                    Review Mappings
                  </button>
                </div>
              )}

              <div className="gfs-station-grid grid gap-4 md:grid-cols-3">
                {/* Station 1: Course Mappings */}
                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#5d7357] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4e6448]">
                        <Link2 size={14} /> Catalogue Metadata
                      </span>
                      <span className="bg-[#5d7357] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {data.mappings.length} active
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Course Mappings</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Link faculty-relevant catalogue courses to controlled pathway skills ({mappedCourseCount} course{mappedCourseCount === 1 ? '' : 's'} mapped across {Math.max(0, faculties.length - 1)} faculties).
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('courses')} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Open Mappings <ArrowRight size={13} />
                    </button>
                    <button type="button" onClick={openCourseDrawer} className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs">
                      <Plus size={13} /> Map Course
                    </button>
                  </div>
                </article>

                {/* Station 2: Academic Milestones */}
                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#c96436] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b5552b]">
                        <Award size={14} /> Institutional Milestones
                      </span>
                      <span className="bg-[#c96436] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {data.milestoneMappings.length} active
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Academic Milestones</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Connect Bachelor Projects, accepted graduation plans, approved exit exams, and good standing to pathway skills.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('milestones')} className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Open Milestones <ArrowRight size={13} />
                    </button>
                    <button type="button" onClick={openMilestoneDrawer} className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs">
                      <Plus size={13} /> Map Milestone
                    </button>
                  </div>
                </article>

                {/* Station 3: Elective Relevance */}
                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#4e7a74] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
                        <Compass size={14} /> Read-Only Guidance
                      </span>
                      <span className="bg-[#4e7a74] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {electiveContext.students.length} advising
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Elective Relevance</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Inspect how an advising student’s officially eligible electives for a term align with any published GUC Futures pathway.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('electives')} className="gfs-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Inspect Electives <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              </div>
            </div>
          )}

          {/* ===============================================================
              SECTION 1: COURSE-TO-COMPETENCY MAPPINGS (Req 201)
             =============================================================== */}
          {section === 'courses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d6c2a5] pb-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {faculties.map((fac) => (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => { setListFacultyFilter(fac); setCoursePage(1); }}
                      className={`border-2 px-2.5 py-1 text-xs font-bold transition ${
                        listFacultyFilter === fac
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                          : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                      }`}
                    >
                      {fac}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                    <input
                      type="search"
                      value={listSearch}
                      onChange={(e) => { setListSearch(e.target.value); setCoursePage(1); }}
                      placeholder="Search course, skill, pathway…"
                      className="w-full py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>
                  <button type="button" onClick={openCourseDrawer} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                    <Plus size={14} /> Map Course
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="space-y-2.5">
                  <div className="h-20 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
                  <div className="h-20 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
                </div>
              ) : filteredCourseMappings.length === 0 ? (
                <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center">
                  <p className="text-sm font-bold text-[#322118]">
                    {data.mappings.length === 0 ? 'No course-to-competency mappings exist yet.' : 'No active mappings match your filter.'}
                  </p>
                  <button type="button" onClick={openCourseDrawer} className="gfs-btn-primary mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs">
                    <Plus size={14} /> Map your first course
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {pagedCourseMappings.map((map) => {
                      const isBusy = busyId === map.id;
                      return (
                        <article
                          key={map.id}
                          className={`gfs-inner-card flex flex-col justify-between border-l-[5px] p-4 ${
                            map.competencyRetired ? 'border-l-[#dfa644]' : 'border-l-[#5d7357]'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                              <span className="gfs-mono font-bold text-[#466141]">
                                {map.course.courseCode}
                                {map.course.courseType ? ` · ${map.course.courseType}` : ''}
                              </span>
                              {(map.course.faculties ?? []).length > 0 && (
                                <span className="font-bold uppercase tracking-wider text-[#7c513b]">
                                  {(map.course.faculties ?? []).join(', ')}
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1 text-base font-bold text-[#322118]">{map.course.name}</h3>

                            <p title={map.competencyKey} className="mt-2 text-xs text-[#3b605b]">
                              <span className="font-bold uppercase tracking-wider text-[#7c513b]">Skill: </span>
                              <span className="font-bold">{map.competencyLabel || readableKey(map.competencyKey)}</span>
                              {map.competencyRetired && (
                                <span className="ml-1.5 bg-[#dfa644] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#2c1c10]">
                                  Retired
                                </span>
                              )}
                            </p>

                            {map.pathways?.length > 0 && (
                              <p className="mt-1.5 text-xs text-[#6d5446]">
                                Feeds {map.pathways.length} pathway{map.pathways.length === 1 ? '' : 's'}:{' '}
                                <span className="font-semibold text-[#4a3226]">
                                  {map.pathways.slice(0, 3).map((p) => p.title).join(', ')}
                                  {map.pathways.length > 3 ? ` +${map.pathways.length - 3} more` : ''}
                                </span>
                              </p>
                            )}
                          </div>

                          <div className="mt-3 flex items-center justify-end border-t border-dashed border-[#c9b496] pt-2.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => requestRetireCourseMapping(map)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#b35450] hover:underline disabled:opacity-50"
                            >
                              <Trash2 size={12} /> Retire mapping
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalCoursePages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] pt-3">
                      <p className="text-xs font-semibold text-[#6d5446]">
                        Showing {(safeCoursePage - 1) * COURSE_PAGE_SIZE + 1}–{Math.min(safeCoursePage * COURSE_PAGE_SIZE, filteredCourseMappings.length)} of {filteredCourseMappings.length} mappings
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeCoursePage <= 1}
                          onClick={() => setCoursePage(safeCoursePage - 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-xs font-bold text-[#322118]">
                          Page {safeCoursePage} of {totalCoursePages}
                        </span>
                        <button
                          type="button"
                          disabled={safeCoursePage >= totalCoursePages}
                          onClick={() => setCoursePage(safeCoursePage + 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===============================================================
              SECTION 2: ACADEMIC MILESTONE MAPPINGS (Req 201)
             =============================================================== */}
          {section === 'milestones' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d6c2a5] pb-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {faculties.map((fac) => (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => { setMilestoneFacultyFilter(fac); setMilestonePage(1); }}
                      className={`border-2 px-2.5 py-1 text-xs font-bold transition ${
                        milestoneFacultyFilter === fac
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                          : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                      }`}
                    >
                      {fac === 'ALL' ? 'All Faculties' : fac}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={openMilestoneDrawer} className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                  <Plus size={14} /> Map Milestone
                </button>
              </div>

              {loading ? (
                <div className="h-24 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
              ) : filteredMilestones.length === 0 ? (
                <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center">
                  <p className="text-sm font-bold text-[#322118]">No academic milestone mappings exist for this scope yet.</p>
                  <button type="button" onClick={openMilestoneDrawer} className="gfs-btn-terracotta mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs">
                    <Plus size={14} /> Map an academic milestone
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {pagedMilestones.map((map) => {
                      const meta = MILESTONE_META[map.milestoneType] ?? MILESTONE_META.BACHELOR_PROJECT;
                      const isBusy = busyId === map.id;
                      return (
                        <article key={map.id} className={`gfs-inner-card flex flex-col justify-between border-l-[5px] ${meta.accent} p-4`}>
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.badge}`}>
                                {meta.label}
                              </span>
                              <span className="text-xs font-bold text-[#6d5446]">
                                {map.faculty === 'ALL' ? 'All Faculties' : map.faculty}
                              </span>
                            </div>
                            <h3 className="mt-2 text-base font-bold text-[#322118]">{map.label}</h3>
                            <p title={map.competencyKey} className="mt-1.5 text-xs text-[#3b605b]">
                              <span className="font-bold uppercase tracking-wider text-[#7c513b]">Skill: </span>
                              <span className="font-bold">{map.competencyLabel || readableKey(map.competencyKey)}</span>
                              {map.competencyRetired && (
                                <span className="ml-1.5 bg-[#dfa644] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#2c1c10]">
                                  Retired
                                </span>
                              )}
                            </p>
                            {map.pathways?.length > 0 && (
                              <p className="mt-1.5 text-xs text-[#6d5446]">
                                Feeds: <span className="font-semibold text-[#4a3226]">{map.pathways.slice(0, 3).map((p) => p.title).join(', ')}</span>
                              </p>
                            )}
                          </div>
                          <div className="mt-3 flex items-center justify-end border-t border-dashed border-[#c9b496] pt-2.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => requestRetireMilestoneMapping(map)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#b35450] hover:underline disabled:opacity-50"
                            >
                              <Trash2 size={12} /> Retire mapping
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalMilestonePages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] pt-3">
                      <p className="text-xs font-semibold text-[#6d5446]">
                        Showing {(safeMilestonePage - 1) * MILESTONE_PAGE_SIZE + 1}–{Math.min(safeMilestonePage * MILESTONE_PAGE_SIZE, filteredMilestones.length)} of {filteredMilestones.length} milestones
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeMilestonePage <= 1}
                          onClick={() => setMilestonePage(safeMilestonePage - 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-xs font-bold text-[#322118]">
                          Page {safeMilestonePage} of {totalMilestonePages}
                        </span>
                        <button
                          type="button"
                          disabled={safeMilestonePage >= totalMilestonePages}
                          onClick={() => setMilestonePage(safeMilestonePage + 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===============================================================
              SECTION 3: ELIGIBLE ELECTIVE RELEVANCE INSPECTOR (Req 219)
             =============================================================== */}
          {section === 'electives' && (
            <div className="space-y-4">
              <form onSubmit={inspectElectiveRelevance} className="border-2 border-[#8b5e43]/60 bg-[#fffdf7] p-4 shadow-[3px_3px_0_rgba(109,68,50,0.14)]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
                  Read-Only Elective Guidance · Reuses Official Term Eligibility
                </p>
                <div className="mt-3 grid gap-3.5 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="gfs-field-label">
                      1. Advising Student
                      <div className="relative mt-1">
                        <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                        <input
                          type="search"
                          value={studentSearch}
                          onChange={(e) => {
                            const nextQuery = e.target.value;
                            setStudentSearch(nextQuery);
                            const q = nextQuery.trim().toLowerCase();
                            const matches = (electiveContext.students ?? []).filter((s) =>
                              !q || `${s.studentNumber} ${s.studentName} ${s.faculty ?? ''} ${s.major ?? ''}`.toLowerCase().includes(q),
                            );
                            if (matches.length > 0 && !matches.some((s) => s.id === guidanceQuery.studentId)) {
                              setGuidanceQuery((c) => ({ ...c, studentId: matches[0].id }));
                              setGuidanceResult(null);
                            }
                          }}
                          placeholder="Search by name, ID, or major…"
                          className="w-full py-1 pl-7 pr-2 text-xs font-normal"
                        />
                      </div>
                      <select
                        required
                        value={guidanceQuery.studentId}
                        onChange={(e) => { setGuidanceQuery((c) => ({ ...c, studentId: e.target.value })); setGuidanceResult(null); }}
                        className="mt-1.5 w-full px-2.5 py-2 text-xs font-normal"
                      >
                        <option value="">Select advising student ({filteredStudents.length})</option>
                        {filteredStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.studentNumber} — {s.studentName} ({s.major || s.faculty})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="gfs-field-label">
                    2. GUC Futures Pathway
                    <select
                      required
                      value={guidanceQuery.pathwayId}
                      onChange={(e) => { setGuidanceQuery((c) => ({ ...c, pathwayId: e.target.value })); setGuidanceResult(null); }}
                      className="mt-1 w-full px-2.5 py-2 text-xs font-normal"
                    >
                      <option value="">Select published pathway</option>
                      {electiveContext.pathways.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </label>

                  <label className="gfs-field-label">
                    3. Academic Term
                    <select
                      required
                      value={guidanceQuery.termId}
                      onChange={(e) => { setGuidanceQuery((c) => ({ ...c, termId: e.target.value })); setGuidanceResult(null); }}
                      className="mt-1 w-full px-2.5 py-2 text-xs font-normal"
                    >
                      <option value="">Select term</option>
                      {electiveContext.upcomingTerms.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#c9b496] pt-3">
                  <p className="text-xs text-[#6d5446]">
                    {selectedStudent
                      ? `Selected: ${selectedStudent.studentName} (${selectedStudent.studentNumber}) · ${selectedStudent.faculty ?? ''} ${selectedStudent.major ?? ''}${selectedStudent.currentSemester ? ` · Sem ${selectedStudent.currentSemester}` : ''}`
                      : 'Choose an advising student, pathway, and academic term to check elective alignment.'}
                  </p>
                  <button
                    type="submit"
                    disabled={guidanceLoading || !guidanceQuery.studentId || !guidanceQuery.pathwayId || !guidanceQuery.termId}
                    className="gfs-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs disabled:opacity-50"
                  >
                    {guidanceLoading ? <LoaderCircle size={14} className="animate-spin" /> : <BookOpenCheck size={14} />}
                    {guidanceLoading ? 'Checking eligible electives…' : 'Check Eligible Electives'}
                  </button>
                </div>
              </form>

              {/* Guidance Result Card */}
              {guidanceResult && (
                <section className="gfs-inner-card border-t-[4px] border-t-[#4e7a74] p-4 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e2d1b8] pb-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
                        {guidanceResult.term.season} {guidanceResult.term.academicYear} · Official Elective Alignment
                      </p>
                      <h3 className="mt-0.5 text-base font-bold text-[#322118]">{guidanceResult.pathway.title}</h3>
                    </div>
                    <span className="text-xs font-bold text-[#3b605b]">
                      {guidanceResult.courses.length} of {guidanceResult.totalEligibleElectives ?? guidanceResult.courses.length} eligible electives align
                    </span>
                  </div>

                  <div className="mt-4 space-y-4">
                    {/* Pathway Skill Coverage Progress Bar */}
                    {totalPathwaySkills > 0 && (
                      <div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-semibold text-[#466141]">
                          <span>Pathway skills covered by this term’s eligible electives</span>
                          <span className="font-bold">{coveredCount}/{totalPathwaySkills} ({coveragePct}%)</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden bg-[#dde9d8]">
                          <div className="h-full bg-[#5d7357] transition-all duration-300" style={{ width: `${coveragePct}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Matching Eligible Electives List */}
                    {guidanceResult.courses.length > 0 ? (
                      <ul className="divide-y divide-[#e2d1b8] bg-[#f8efe0] px-4">
                        {guidanceResult.courses.map((course) => (
                          <li key={course.courseOfferingId} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#322118]">
                                <span className="gfs-mono text-[#466141]">{course.courseCode}</span>
                                {' — '}
                                {course.name}
                              </p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#3b605b]">
                                {course.relevantCompetencyKeys.map((key) => (
                                  <span key={key} className="inline-flex items-center gap-1 font-semibold">
                                    <CheckCircle2 size={12} />
                                    {competencyLabelByKey.get(key) ?? readableKey(key)}
                                  </span>
                                ))}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-semibold text-[#6d5446]">
                              {course.creditHours ? `${course.creditHours} CH` : 'Elective'}
                              {course.recommendedSemester ? ` · Sem ${course.recommendedSemester}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="bg-[#f8efe0] p-5 text-center">
                        <p className="text-sm font-bold text-[#322118]">
                          {(guidanceResult.totalEligibleElectives ?? 0) === 0
                            ? 'This student has no officially eligible electives for the selected term.'
                            : `None of the student’s ${guidanceResult.totalEligibleElectives} eligible elective(s) are currently mapped to “${guidanceResult.pathway.title}”.`}
                        </p>
                        {(guidanceResult.totalEligibleElectives ?? 0) > 0 && (
                          <button type="button" onClick={openCourseDrawer} className="gfs-btn-primary mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                            <Plus size={13} /> Map a faculty elective to this pathway’s skills
                          </button>
                        )}
                      </div>
                    )}

                    {/* Uncovered Pathway Skills Line */}
                    {guidanceResult.uncoveredCompetencyKeys?.length > 0 && (
                      <p className="text-xs text-[#543b2e]">
                        <strong>Not covered by electives this term:</strong>{' '}
                        {guidanceResult.uncoveredCompetencyKeys.map((key) => competencyLabelByKey.get(key) ?? readableKey(key)).join(' · ')}
                      </p>
                    )}

                    <p className="border-t border-dashed border-[#c9b496] pt-2.5 text-xs text-[#6d5446]">
                      {guidanceResult.note}
                    </p>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================
          MODAL 1: MAP COURSE TO COMPETENCY (Req 201)
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'course'}
        error={error}
        mode="modal"
        title="Map Course to Competency"
        subtitle="Adds GUC Futures metadata only — never changes catalogue, prerequisites, or official eligibility."
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={submitCourseMapping} className="space-y-4">
          <div className="space-y-2">
            <span className="gfs-field-label">1. Catalogue Course *</span>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                <input
                  type="search"
                  value={drawerCourseSearch}
                  onChange={(e) => {
                    const nextQuery = e.target.value;
                    setDrawerCourseSearch(nextQuery);
                    const q = nextQuery.trim().toLowerCase();
                    const nextMatches = (data.courses ?? []).filter((course) => {
                      if (drawerFacultyFilter !== 'ALL' && !(course.faculties ?? []).includes(drawerFacultyFilter)) return false;
                      if (!q) return true;
                      return `${course.courseCode} ${course.name} ${(course.faculties ?? []).join(' ')} ${course.courseType ?? ''}`.toLowerCase().includes(q);
                    });
                    if (nextMatches.length > 0 && !nextMatches.some((c) => c.id === selectedCourseId)) {
                      setSelectedCourseId(nextMatches[0].id);
                    }
                  }}
                  placeholder="Search by course code or title (e.g. CSEL911)…"
                  className="w-full py-1.5 pl-8 pr-3 text-xs font-normal"
                />
              </div>
              {faculties.length > 2 && (
                <select
                  aria-label="Filter courses by faculty"
                  value={drawerFacultyFilter}
                  onChange={(e) => {
                    const fac = e.target.value;
                    setDrawerFacultyFilter(fac);
                    const nextList = fac === 'ALL' ? data.courses : data.courses.filter((c) => (c.faculties ?? []).includes(fac));
                    if (nextList[0]) setSelectedCourseId(nextList[0].id);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold"
                >
                  {faculties.map((fac) => (
                    <option key={fac} value={fac}>{fac === 'ALL' ? 'All Faculties' : fac}</option>
                  ))}
                </select>
              )}
            </div>

            <select
              required
              aria-label="Select catalogue course"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full px-3 py-2 text-sm font-normal"
            >
              {drawerCourses.length === 0 ? (
                <option value="" disabled>No courses match “{drawerCourseSearch}”</option>
              ) : (
                drawerCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.courseCode} — {course.name}{course.courseType ? ` (${course.courseType.toLowerCase()})` : ''}
                  </option>
                ))
              )}
            </select>

            {selectedCourse && (
              <p className="text-xs text-[#6d5446]">
                Showing {drawerCourses.length} course{drawerCourses.length === 1 ? '' : 's'}
                {selectedCourseExistingSkills.length > 0
                  ? ` · Already mapped to: ${selectedCourseExistingSkills.join(', ')}`
                  : ' · Not mapped to any skill yet'}
              </p>
            )}
          </div>

          <label className="gfs-field-label">
            2. Controlled Pathway Skill *
            <select
              required
              value={selectedCompetencyKey}
              onChange={(e) => setSelectedCompetencyKey(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-normal"
            >
              {data.competencies.map((comp) => (
                <option key={comp.key} value={comp.key}>
                  {comp.label} ({comp.pathways?.length ?? 0} pathway{(comp.pathways?.length ?? 0) === 1 ? '' : 's'})
                </option>
              ))}
            </select>
          </label>

          {selectedActiveComp && (
            <p className="border-l-[3px] border-l-[#5d7357] bg-[#f8efe0] px-3 py-2 text-xs text-[#4a3226]">
              <strong>{selectedActiveComp.label}</strong>
              {selectedActiveComp.pathways?.length
                ? ` — used by ${selectedActiveComp.pathways.length} pathway(s): ${selectedActiveComp.pathways.slice(0, 3).map((p) => p.title).join(', ')}${selectedActiveComp.pathways.length > 3 ? ` +${selectedActiveComp.pathways.length - 3} more` : ''}`
                : ' — no published pathways currently require this skill yet.'}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t-2 border-[#d6c2a5] pt-4">
            <button type="button" onClick={() => setDrawer(null)} className="gfs-btn-secondary px-4 py-1.5 text-xs">Cancel</button>
            <button type="submit" disabled={saving || !selectedCourseId || !selectedCompetencyKey} className="gfs-btn-primary inline-flex items-center gap-1.5 px-5 py-1.5 text-xs disabled:opacity-50">
              {saving ? <LoaderCircle size={14} className="animate-spin" /> : null}
              Save Course Mapping
            </button>
          </div>
        </form>
      </StaffSlideOver>

      {/* ===================================================================
          MODAL 2: MAP ACADEMIC MILESTONE (Req 201)
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'milestone'}
        error={error}
        mode="modal"
        title="Map Academic Milestone"
        subtitle="Connect approved institutional milestones to controlled GUC Futures pathway skills."
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={submitMilestoneMapping} className="space-y-4">
          <label className="gfs-field-label">
            1. Approved Milestone *
            <select
              value={milestoneForm.milestoneType}
              onChange={(event) => {
                const match = MILESTONE_TYPES.find(([code]) => code === event.target.value);
                setMilestoneForm((current) => ({ ...current, milestoneType: event.target.value, label: match?.[1] ?? current.label }));
              }}
              className="mt-1 w-full px-3 py-2 text-sm font-normal"
            >
              {MILESTONE_TYPES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>

          <label className="gfs-field-label">
            2. Display Label *
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={milestoneForm.label}
              onChange={(e) => setMilestoneForm((c) => ({ ...c, label: e.target.value }))}
              className="mt-1 w-full px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="gfs-field-label">
            3. Faculty Scope *
            <select
              required
              value={milestoneForm.faculty}
              onChange={(e) => setMilestoneForm((c) => ({ ...c, faculty: e.target.value }))}
              className="mt-1 w-full px-3 py-2 text-sm font-normal"
            >
              {faculties.map((fac) => (
                <option key={fac} value={fac}>{fac === 'ALL' ? 'ALL (All GUC Faculties)' : fac}</option>
              ))}
            </select>
          </label>

          <label className="gfs-field-label">
            4. Controlled Pathway Skill *
            <select
              required
              value={milestoneForm.competencyKey}
              onChange={(e) => setMilestoneForm((c) => ({ ...c, competencyKey: e.target.value }))}
              className="mt-1 w-full px-3 py-2 text-xs font-normal"
            >
              {data.competencies.map((comp) => (
                <option key={comp.key} value={comp.key}>
                  {comp.label} ({comp.pathways?.length ?? 0} pathway{(comp.pathways?.length ?? 0) === 1 ? '' : 's'})
                </option>
              ))}
            </select>
          </label>

          {selectedMilestoneComp && (
            <p className="border-l-[3px] border-l-[#c96436] bg-[#f8efe0] px-3 py-2 text-xs text-[#4a3226]">
              <strong>{selectedMilestoneComp.label}</strong>
              {selectedMilestoneComp.pathways?.length
                ? ` — used by: ${selectedMilestoneComp.pathways.slice(0, 3).map((p) => p.title).join(', ')}${selectedMilestoneComp.pathways.length > 3 ? ` +${selectedMilestoneComp.pathways.length - 3} more` : ''}`
                : ' — no published pathways currently require this skill yet.'}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t-2 border-[#d6c2a5] pt-4">
            <button type="button" onClick={() => setDrawer(null)} className="gfs-btn-secondary px-4 py-1.5 text-xs">Cancel</button>
            <button type="submit" disabled={saving || !milestoneForm.competencyKey} className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-5 py-1.5 text-xs disabled:opacity-50">
              {saving ? <LoaderCircle size={14} className="animate-spin" /> : null}
              Save Milestone Mapping
            </button>
          </div>
        </form>
      </StaffSlideOver>

      {/* Confirmation Modal */}
      <StaffConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        consequences={confirmState?.consequences ?? []}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        tone={confirmState?.tone ?? 'warning'}
        busy={Boolean(busyId)}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </main>
  );
}
