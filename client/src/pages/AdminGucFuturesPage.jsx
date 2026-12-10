import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  FileUp,
  LayoutGrid,
  Layers,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Coffee,
  Trash2,
  X,
} from 'lucide-react';
import api from '../lib/api.js';
import { AdminScadBookletImporter } from '../features/guc-futures/AdminScadBookletImporter.jsx';
import { CompetencyMultiSelect } from '../features/guc-futures/CompetencyMultiSelect.jsx';
import { StaffConfirmModal } from '../features/guc-futures/StaffConfirmModal.jsx';
import { StaffSlideOver } from '../features/guc-futures/StaffSlideOver.jsx';

const PATHWAY_CATEGORY_META = {
  CAREER: { label: 'Careers', topBorder: 'border-t-[#5d7357]', badge: 'bg-[#5d7357] text-[#fffaf0]' },
  ENTREPRENEURSHIP: { label: 'Startup & Entrepreneurship', topBorder: 'border-t-[#c96436]', badge: 'bg-[#c96436] text-[#fffaf0]' },
  EXPLORATION: { label: 'Germany & Exchange', topBorder: 'border-t-[#4e7a74]', badge: 'bg-[#4e7a74] text-[#fffaf0]' },
  RESEARCH: { label: 'Research & Thesis', topBorder: 'border-t-[#7c513b]', badge: 'bg-[#7c513b] text-[#fffaf0]' },
  POSTGRADUATE: { label: 'Postgraduate & Scholarships', topBorder: 'border-t-[#c48d32]', badge: 'bg-[#dfa644] text-[#2c1c10]' },
};
const PATHWAY_CATEGORIES = Object.keys(PATHWAY_CATEGORY_META);
const OPPORTUNITY_TYPES = ['INTERNSHIP', 'PART_TIME_JOB', 'WORKSHOP', 'RESEARCH', 'EXCHANGE', 'SCHOLARSHIP', 'MASTERS', 'PHD', 'COMPETITION'];
const GUC_RELATIONSHIPS = ['GUC_OWNED', 'FACULTY_SPONSORED', 'GUC_PARTNER', 'OFFICIALLY_VERIFIED'];
const FUNDING_TYPES = ['UNSPECIFIED', 'PAID', 'UNPAID', 'STIPEND', 'FULL_SCHOLARSHIP', 'PARTIAL_SCHOLARSHIP', 'SELF_FUNDED'];
const APPROVED_COUNTRIES = ['Egypt', 'Germany', 'Austria', 'Switzerland', 'United Kingdom', 'Netherlands', 'France', 'United Arab Emirates'];
const SCHEDULE_DAYS = [
  [1, 'Sat'],
  [2, 'Sun'],
  [3, 'Mon'],
  [4, 'Tue'],
  [5, 'Wed'],
  [6, 'Thu'],
  [7, 'Fri'],
];

const pathwayInitial = {
  title: '',
  summary: '',
  category: 'CAREER',
  competencyKeys: [],
  suggestedExperiences: '',
  futureRoutes: '',
  status: 'PUBLISHED',
};

const opportunityInitial = {
  title: '',
  summary: '',
  type: 'INTERNSHIP',
  sourceUrl: '',
  country: 'Egypt',
  city: '',
  workMode: '',
  stage: 'ANY',
  fundingType: 'UNSPECIFIED',
  entryExpectations: '',
  industries: '',
  scheduleDays: [],
  scheduleStartTime: '',
  scheduleEndTime: '',
  applicationDeadline: '',
  expiresAt: '',
  estimatedWeeklyHours: '',
  durationWeeks: '',
  scadSource: '',
  applicationInstructions: '',
  gucRelationship: 'GUC_PARTNER',
  minimumSemester: '',
  maximumSemester: '',
  minimumGpa: '',
  studentTypes: ['NORMAL', 'ADVISING'],
  eligibleMajors: '',
  requiredCompetencyKeys: [],
  languageRequirement: '',
  pathwayIds: [],
  status: 'PUBLISHED',
  reverifyOnSave: false,
};

const competencyInitial = { key: '', label: '', description: '', category: 'Technical' };

const optionalNumber = (value) => (value === '' || value == null ? null : Number(value));
const commaSeparated = (value) => String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
const toDateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');
const formatDate = (value) => {
  if (!value) return 'Not set';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
};
const formatEnum = (value) => String(value ?? '')
  .toLowerCase()
  .replaceAll('_', ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const REASON_LABELS = {
  DRAFT: 'Draft — needs first verification',
  EXPIRED: 'Expired — hidden from students',
  EXPIRING_SOON: 'Expiring within 14 days',
  STALE_VERIFICATION: 'Last verified > 30 days ago',
};

function StatusTag({ status }) {
  const map = {
    PUBLISHED: { label: 'Published', cls: 'bg-[#5d7357] text-[#fffaf0]' },
    VERIFIED: { label: 'Live & Verified', cls: 'bg-[#5d7357] text-[#fffaf0]' },
    ACTIVE: { label: 'Active', cls: 'bg-[#5d7357] text-[#fffaf0]' },
    DRAFT: { label: 'Draft', cls: 'bg-[#f4cd7c] text-[#3a250a]' },
    AWAITING_VERIFICATION: { label: 'Needs Review', cls: 'bg-[#f4cd7c] text-[#3a250a]' },
    NEEDS_REVERIFICATION: { label: 'Check Due', cls: 'bg-[#f4cd7c] text-[#3a250a]' },
    EXPIRED: { label: 'Expired', cls: 'bg-[#b35450] text-[#fffaf0]' },
    RETIRED: { label: 'Retired', cls: 'bg-[#7c513b] text-[#fffaf0]' },
    ARCHIVED: { label: 'Archived', cls: 'bg-[#7c513b] text-[#fffaf0]' },
  };
  const entry = map[status] ?? { label: formatEnum(status), cls: 'bg-[#7c513b] text-[#fffaf0]' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${entry.cls}`}>
      {entry.label}
    </span>
  );
}

export default function AdminGucFuturesPage() {
  const [section, setSection] = useState('overview');
  const [catalog, setCatalog] = useState({ pathways: [], opportunities: [], competencies: [] });
  const [insights, setInsights] = useState({ minimumDistinctStudents: 5, pathways: [], opportunities: [] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Slide-over drawer ('opportunity' | 'pathway' | 'competency' | 'scad' | null)
  const [drawer, setDrawer] = useState(null);

  // Opportunities filters & pagination
  const OPP_PAGE_SIZE = 4;
  const [oppView, setOppView] = useState('NEEDS_REVIEW');
  const [oppSearch, setOppSearch] = useState('');
  const [oppPage, setOppPage] = useState(1);
  const [customDateOpenId, setCustomDateOpenId] = useState(null);
  const [extendDates, setExtendDates] = useState({});
  const [extendDeadlines, setExtendDeadlines] = useState({});

  // Opportunity drawer state
  const [editingOpportunityId, setEditingOpportunityId] = useState(null);
  const [editingOpportunityOriginalStatus, setEditingOpportunityOriginalStatus] = useState(null);
  const [opportunity, setOpportunity] = useState(opportunityInitial);
  const [showEligibilitySection, setShowEligibilitySection] = useState(false);
  const [showScheduleSection, setShowScheduleSection] = useState(false);

  // Pathway state
  const PATHWAY_PAGE_SIZE = 4;
  const [editingPathwayId, setEditingPathwayId] = useState(null);
  const [pathway, setPathway] = useState(pathwayInitial);
  const [pathwaySearch, setPathwaySearch] = useState('');
  const [pathwayCategoryFilter, setPathwayCategoryFilter] = useState('ALL');
  const [pathwayPage, setPathwayPage] = useState(1);

  // Competency state
  const COMP_PAGE_SIZE = 4;
  const [editingCompetencyKey, setEditingCompetencyKey] = useState(null);
  const [compForm, setCompForm] = useState(competencyInitial);
  const [compSearch, setCompSearch] = useState('');
  const [compFilter, setCompFilter] = useState('ACTIVE');
  const [compCategoryFilter, setCompCategoryFilter] = useState('ALL');
  const [compPage, setCompPage] = useState(1);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState(null);

  const applyResponses = useCallback(([catalogResponse, insightsResponse]) => {
    setCatalog(catalogResponse.data?.data ?? { pathways: [], opportunities: [], competencies: [] });
    const rawInsights = insightsResponse.data?.data;
    if (Array.isArray(rawInsights)) {
      setInsights({ minimumDistinctStudents: 5, pathways: rawInsights, opportunities: [] });
    } else {
      setInsights({
        minimumDistinctStudents: rawInsights?.minimumDistinctStudents ?? 5,
        pathways: rawInsights?.pathways ?? [],
        opportunities: rawInsights?.opportunities ?? [],
      });
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      applyResponses(await Promise.all([
        api.get('/guc-futures/admin/catalog'),
        api.get('/guc-futures/admin/insights'),
      ]));
    } catch {
      setError('Could not load GUC Futures right now.');
    } finally {
      setLoading(false);
    }
  }, [applyResponses]);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/guc-futures/admin/catalog'),
      api.get('/guc-futures/admin/insights'),
    ])
      .then((responses) => { if (mounted) applyResponses(responses); })
      .catch(() => { if (mounted) setError('Could not load GUC Futures right now.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [applyResponses]);

  const competencyByKey = useMemo(
    () => new Map((catalog.competencies ?? []).map((item) => [item.key, item])),
    [catalog.competencies],
  );

  const safePathwayInsights = useMemo(
    () => (insights.pathways ?? []).filter((item) => item.studentCount >= 5),
    [insights.pathways],
  );
  const safeOpportunityInsights = useMemo(
    () => (insights.opportunities ?? []).filter((item) => item.studentCount >= 5),
    [insights.opportunities],
  );

  const stats = useMemo(() => {
    const needsReview = catalog.opportunities.filter((o) => o.awaitingVerification).length;
    const expired = catalog.opportunities.filter((o) => o.isExpired && o.status !== 'ARCHIVED').length;
    const liveOpps = catalog.opportunities.filter((o) => o.status === 'PUBLISHED' && !o.isExpired).length;
    const publishedPathways = catalog.pathways.filter((p) => p.status === 'PUBLISHED').length;
    const activeCompetencies = catalog.competencies.filter((c) => !c.retiredAt).length;
    const retiredCompetencies = catalog.competencies.filter((c) => Boolean(c.retiredAt)).length;
    return {
      needsReview,
      expired,
      liveOpps,
      totalOpps: catalog.opportunities.length,
      publishedPathways,
      totalPathways: catalog.pathways.length,
      activeCompetencies,
      retiredCompetencies,
    };
  }, [catalog]);

  const filteredOpportunities = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return catalog.opportunities.filter((item) => {
      if (oppView === 'NEEDS_REVIEW' && !item.awaitingVerification) return false;
      if (oppView === 'LIVE' && !(item.status === 'PUBLISHED' && !item.isExpired)) return false;
      if (q) {
        const hay = `${item.title} ${item.country} ${item.city ?? ''} ${item.type} ${item.gucRelationship} ${item.lastVerifiedByName ?? ''} ${(item.eligibilityRules?.eligibleMajors ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.opportunities, oppView, oppSearch]);

  const totalOppPages = Math.max(1, Math.ceil(filteredOpportunities.length / OPP_PAGE_SIZE));
  const safeOppPage = Math.min(oppPage, totalOppPages);
  const pagedOpportunities = useMemo(() => {
    const start = (safeOppPage - 1) * OPP_PAGE_SIZE;
    return filteredOpportunities.slice(start, start + OPP_PAGE_SIZE);
  }, [filteredOpportunities, safeOppPage]);

  const filteredPathways = useMemo(() => {
    const q = pathwaySearch.trim().toLowerCase();
    return catalog.pathways.filter((item) => {
      if (pathwayCategoryFilter !== 'ALL' && item.category !== pathwayCategoryFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${(item.competencyKeys ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.pathways, pathwaySearch, pathwayCategoryFilter]);

  const totalPathwayPages = Math.max(1, Math.ceil(filteredPathways.length / PATHWAY_PAGE_SIZE));
  const safePathwayPage = Math.min(pathwayPage, totalPathwayPages);
  const pagedPathways = useMemo(() => {
    const start = (safePathwayPage - 1) * PATHWAY_PAGE_SIZE;
    return filteredPathways.slice(start, start + PATHWAY_PAGE_SIZE);
  }, [filteredPathways, safePathwayPage]);

  const competencyCategories = useMemo(() => {
    const set = new Set();
    for (const item of catalog.competencies) {
      set.add(item.category || 'General');
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [catalog.competencies]);

  const filteredCompetencies = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return catalog.competencies
      .filter((item) => {
        if (compFilter === 'ACTIVE' && item.retiredAt) return false;
        if (compFilter === 'RETIRED' && !item.retiredAt) return false;
        const cat = item.category || 'General';
        if (compCategoryFilter !== 'ALL' && cat !== compCategoryFilter) return false;
        if (q) {
          const hay = `${item.key} ${item.label} ${item.description} ${cat}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.category || 'General').localeCompare(b.category || 'General') || a.label.localeCompare(b.label));
  }, [catalog.competencies, compSearch, compFilter, compCategoryFilter]);

  const totalCompPages = Math.max(1, Math.ceil(filteredCompetencies.length / COMP_PAGE_SIZE));
  const safeCompPage = Math.min(compPage, totalCompPages);
  const pagedCompetencies = useMemo(() => {
    const start = (safeCompPage - 1) * COMP_PAGE_SIZE;
    return filteredCompetencies.slice(start, start + COMP_PAGE_SIZE);
  }, [filteredCompetencies, safeCompPage]);

  function openOpportunities(view = 'NEEDS_REVIEW') {
    setOppView(view === 'NEEDS_REVIEW' && stats.needsReview === 0 ? 'LIVE' : view);
    setOppPage(1);
    setSection('opportunities');
  }

  function openNewOpportunity() {
    setEditingOpportunityId(null);
    setEditingOpportunityOriginalStatus(null);
    setOpportunity(opportunityInitial);
    setShowEligibilitySection(false);
    setShowScheduleSection(false);
    setError('');
    setDrawer('opportunity');
  }

  function startEditOpportunity(item) {
    const rules = item.eligibilityRules ?? {};
    setEditingOpportunityId(item.id);
    setEditingOpportunityOriginalStatus(item.status ?? 'DRAFT');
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
      scheduleDays: item.scheduleDays ?? [],
      scheduleStartTime: item.scheduleStartTime ?? '',
      scheduleEndTime: item.scheduleEndTime ?? '',
      applicationDeadline: toDateInput(item.applicationDeadline),
      expiresAt: toDateInput(item.expiresAt),
      estimatedWeeklyHours: item.estimatedWeeklyHours ?? '',
      durationWeeks: item.durationWeeks ?? '',
      scadSource: item.scadSource ?? '',
      applicationInstructions: item.applicationInstructions ?? '',
      gucRelationship: item.gucRelationship ?? 'GUC_PARTNER',
      minimumSemester: rules.minimumSemester ?? '',
      maximumSemester: rules.maximumSemester ?? '',
      minimumGpa: rules.minimumGpa ?? '',
      studentTypes: rules.studentTypes?.length ? rules.studentTypes : ['NORMAL', 'ADVISING'],
      eligibleMajors: (rules.eligibleMajors ?? []).join(', '),
      requiredCompetencyKeys: rules.requiredCompetencyKeys ?? [],
      languageRequirement: rules.languageRequirement ?? '',
      pathwayIds: item.pathwayIds ?? [],
      status: item.status ?? 'PUBLISHED',
      reverifyOnSave: false,
    });
    setShowEligibilitySection(Boolean(
      rules.minimumSemester || rules.maximumSemester || rules.minimumGpa
      || rules.eligibleMajors?.length || rules.requiredCompetencyKeys?.length || rules.languageRequirement,
    ));
    setShowScheduleSection(Boolean(
      item.scheduleDays?.length || item.estimatedWeeklyHours || item.durationWeeks || item.pathwayIds?.length,
    ));
    setError('');
    setDrawer('opportunity');
  }

  function openNewPathway() {
    setEditingPathwayId(null);
    setPathway(pathwayInitial);
    setError('');
    setDrawer('pathway');
  }

  function startEditPathway(item) {
    setEditingPathwayId(item.id);
    setPathway({
      title: item.title ?? '',
      summary: item.summary ?? '',
      category: item.category ?? 'CAREER',
      competencyKeys: item.competencyKeys ?? [],
      suggestedExperiences: (item.suggestedExperiences ?? []).join(', '),
      futureRoutes: (item.futureRoutes ?? []).join(', '),
      status: item.status ?? 'PUBLISHED',
    });
    setError('');
    setDrawer('pathway');
  }

  function openNewCompetency() {
    setEditingCompetencyKey(null);
    setCompForm(competencyInitial);
    setError('');
    setDrawer('competency');
  }

  function startEditCompetency(item) {
    setEditingCompetencyKey(item.key);
    setCompForm({
      key: item.key,
      label: item.label,
      description: item.description,
      category: item.category,
    });
    setError('');
    setDrawer('competency');
  }

  function toggleOppListValue(field, value) {
    setOpportunity((current) => {
      const list = current[field] ?? [];
      return {
        ...current,
        [field]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
      };
    });
  }

  async function savePathway(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const body = {
        title: pathway.title,
        summary: pathway.summary,
        category: pathway.category,
        competencyKeys: pathway.competencyKeys,
        suggestedExperiences: commaSeparated(pathway.suggestedExperiences),
        futureRoutes: commaSeparated(pathway.futureRoutes),
        status: pathway.status,
      };
      if (editingPathwayId) {
        await api.patch(`/guc-futures/admin/pathways/${editingPathwayId}`, body);
        setNotice(`Updated pathway “${pathway.title}”.`);
      } else {
        await api.post('/guc-futures/pathways', body);
        setNotice(`Created pathway “${pathway.title}”.`);
      }
      setDrawer(null);
      setEditingPathwayId(null);
      setPathway(pathwayInitial);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not save this pathway.');
    } finally {
      setSubmitting(false);
    }
  }

  async function saveOpportunity(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (opportunity.applicationDeadline && opportunity.expiresAt && opportunity.expiresAt < opportunity.applicationDeadline) {
      setError('Expiry date must be on or after the application deadline.');
      return;
    }
    if (Boolean(opportunity.scheduleStartTime) !== Boolean(opportunity.scheduleEndTime)) {
      setError('Enter both start and end times for the weekly schedule.');
      return;
    }
    if (opportunity.scheduleStartTime && opportunity.scheduleEndTime && opportunity.scheduleEndTime <= opportunity.scheduleStartTime) {
      setError('Schedule end time must be after the start time.');
      return;
    }

    setSubmitting(true);
    try {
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
        scheduleDays: opportunity.scheduleDays ?? [],
        scheduleStartTime: opportunity.scheduleStartTime || null,
        scheduleEndTime: opportunity.scheduleEndTime || null,
        applicationDeadline: opportunity.applicationDeadline || null,
        expiresAt: opportunity.expiresAt || null,
        estimatedWeeklyHours: optionalNumber(opportunity.estimatedWeeklyHours),
        durationWeeks: optionalNumber(opportunity.durationWeeks),
        scadSource: opportunity.scadSource || null,
        applicationInstructions: opportunity.applicationInstructions || null,
        pathwayIds: opportunity.pathwayIds ?? [],
        eligibilityRules: {
          minimumSemester: optionalNumber(opportunity.minimumSemester),
          maximumSemester: optionalNumber(opportunity.maximumSemester),
          minimumGpa: optionalNumber(opportunity.minimumGpa),
          studentTypes: opportunity.studentTypes ?? [],
          eligibleMajors: commaSeparated(opportunity.eligibleMajors),
          requiredCompetencyKeys: opportunity.requiredCompetencyKeys ?? [],
          languageRequirement: opportunity.languageRequirement || null,
        },
        status: opportunity.status,
      };
      if (editingOpportunityId) {
        if (opportunity.reverifyOnSave) body.reverify = true;
        await api.patch(`/guc-futures/admin/opportunities/${editingOpportunityId}`, body);
        setNotice(`Updated “${opportunity.title}”.`);
      } else {
        await api.post('/guc-futures/opportunities', body);
        setNotice(`Added “${opportunity.title}”.`);
      }
      setDrawer(null);
      setEditingOpportunityId(null);
      setEditingOpportunityOriginalStatus(null);
      setOpportunity(opportunityInitial);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not save this opportunity.');
    } finally {
      setSubmitting(false);
    }
  }

  async function saveCompetency(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (editingCompetencyKey) {
        const existing = competencyByKey.get(editingCompetencyKey);
        await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(editingCompetencyKey)}`, {
          label: compForm.label,
          description: compForm.description,
          category: compForm.category,
          retired: Boolean(existing?.retiredAt),
        });
        setNotice(`Updated competency ${editingCompetencyKey}.`);
      } else {
        await api.post('/guc-futures/admin/competencies', compForm);
        setNotice(`Added competency ${compForm.key.trim().toUpperCase()}.`);
      }
      setDrawer(null);
      setEditingCompetencyKey(null);
      setCompForm(competencyInitial);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not save competency.');
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(item, resourceKind, status) {
    setError('');
    setNotice('');
    setBusyId(item.id);
    try {
      await api.patch(`/guc-futures/admin/${resourceKind === 'pathway' ? 'pathways' : 'opportunities'}/${item.id}/status`, { status });
      setNotice(`“${item.title}” is now ${formatEnum(status).toLowerCase()}.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not update status.');
    } finally {
      setBusyId('');
    }
  }

  async function reverifyOpportunity(item, { expiresAt, applicationDeadline } = {}) {
    setError('');
    setNotice('');
    const resolvedExpiry = expiresAt ?? (extendDates[item.id] || undefined);
    const resolvedDeadline = applicationDeadline ?? (extendDeadlines[item.id] || undefined);
    if (item.isExpired && !resolvedExpiry) {
      setError(`“${item.title}” has expired. Choose a future expiry date before re-verifying.`);
      return;
    }
    setBusyId(item.id);
    try {
      const payload = {};
      if (resolvedExpiry) payload.expiresAt = resolvedExpiry;
      if (resolvedDeadline) payload.applicationDeadline = resolvedDeadline;
      await api.patch(`/guc-futures/admin/opportunities/${item.id}/reverify`, payload);
      setExtendDates((c) => ({ ...c, [item.id]: '' }));
      setExtendDeadlines((c) => ({ ...c, [item.id]: '' }));
      setCustomDateOpenId(null);
      setNotice(`Verified “${item.title}”${resolvedExpiry ? ` through ${formatDate(resolvedExpiry)}` : ''}.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not verify this opportunity.');
    } finally {
      setBusyId('');
    }
  }

  function requestArchiveOpportunity(item) {
    setConfirmState({
      title: `Archive “${item.title}”?`,
      description: 'This hides the listing from student matching and notifies students who saved it.',
      consequences: [
        'Interested / Preparing trackers close automatically; Applied / Offered statuses stay preserved.',
        'You can restore it to Draft anytime.',
      ],
      confirmLabel: 'Archive',
      tone: 'warning',
      action: () => changeStatus(item, 'opportunity', 'ARCHIVED'),
    });
  }

  function requestRemoveOpportunity(item) {
    setConfirmState({
      title: `Remove “${item.title}” permanently?`,
      description: 'This permanently deletes the opportunity and notifies students who saved it.',
      consequences: [
        'Saved students receive an in-app unavailability notice.',
        'All student trackers tied to this listing are removed.',
      ],
      confirmLabel: 'Remove permanently',
      tone: 'danger',
      action: async () => {
        setBusyId(item.id);
        setError('');
        setNotice('');
        try {
          await api.delete(`/guc-futures/admin/opportunities/${item.id}`);
          setNotice(`Removed “${item.title}”.`);
          await load();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message ?? 'Could not remove this opportunity.');
        } finally {
          setBusyId('');
        }
      },
    });
  }

  function requestRetireCompetency(item) {
    const u = item.usage ?? { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 };
    setConfirmState({
      title: `Retire ${item.key}?`,
      description: `“${item.label}” won't appear for new links, while all historical mappings and student evidence stay intact.`,
      consequences: [
        `Preserved: ${u.pathwayCount} pathway(s), ${u.opportunityCount} opportunity rule(s), ${u.courseMappingCount} course map(s), ${u.milestoneMappingCount} milestone map(s).`,
        'You can reactivate this stable key anytime.',
      ],
      confirmLabel: 'Retire competency',
      tone: 'warning',
      action: async () => {
        setBusyId(item.key);
        setError('');
        setNotice('');
        try {
          await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(item.key)}`, {
            label: item.label,
            description: item.description,
            category: item.category,
            retired: true,
          });
          setNotice(`Retired ${item.key}. Historical mappings and evidence remain preserved.`);
          await load();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message ?? 'Could not retire competency.');
        } finally {
          setBusyId('');
        }
      },
    });
  }

  async function reactivateCompetency(item) {
    setBusyId(item.key);
    setError('');
    setNotice('');
    try {
      await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(item.key)}`, {
        label: item.label,
        description: item.description,
        category: item.category,
        retired: false,
      });
      setNotice(`Reactivated ${item.key}.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'Could not reactivate competency.');
    } finally {
      setBusyId('');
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
    { id: 'opportunities', label: 'Opportunities', icon: BriefcaseBusiness, alertCount: stats.needsReview },
    { id: 'pathways', label: 'Pathways', icon: Compass },
    { id: 'competencies', label: 'Competencies', icon: Layers },
    { id: 'insights', label: 'Demand Insights', icon: BarChart3 },
  ];

  return (
    <main data-guc-futures-staff>
      {/* Card 1: Warm Sage Header */}
      <section className="gfs-frame overflow-hidden">
        <header className="gfs-desk-header flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f6deb0]">
              <Coffee size={13} aria-hidden="true" /> GUC Futures · Administrator
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#fffaf0]">
              GUC Futures Desk
            </h1>
            <p className="mt-0.5 text-xs text-[#f2e2d2] sm:text-sm">
              Curate pathways, verify student opportunities, manage shared skills, and review anonymized demand.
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
      </section>

      {/* Card 2: Warm Wood Navigation & Workspace */}
      <section className="gfs-workspace gfs-frame overflow-hidden">
        {/* Warm Wood Tab Bar */}
        <nav
          aria-label="Admin sections"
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
                onClick={() => (item.id === 'opportunities' ? openOpportunities('NEEDS_REVIEW') : setSection(item.id))}
                className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[#4a2e1d] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#4a2e1d]'
                    : 'border-[#d6b898]/50 bg-[#8f6249] text-[#fff8ee] hover:border-[#f2ca7e] hover:bg-[#9f7056]'
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
                {item.alertCount > 0 && (
                  <span className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-[#c96436] text-[#fffaf0]' : 'bg-[#f2ca7e] text-[#322118]'}`}>
                    {item.alertCount}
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
              OVERVIEW HUB
             =============================================================== */}
          {section === 'overview' && (
            <div className="space-y-4">
              {!loading && stats.needsReview > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-2 border-[#c48d32] border-l-[5px] border-l-[#c96436] bg-[#fdf3d9] px-4 py-3.5 shadow-[3px_3px_0_rgba(109,68,50,0.18)]">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#5b3d2e] bg-[#f2ca7e] text-[#322118]">
                      <Clock size={18} />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#322118]">
                        {stats.needsReview} opportunit{stats.needsReview === 1 ? 'y needs' : 'ies need'} verification
                      </p>
                      <p className="text-xs text-[#593a0c]">
                        {stats.expired > 0
                          ? `${stats.expired} expired (hidden from students) — extend with new dates or archive.`
                          : 'Draft, expiring, or stale listings waiting for a quick check.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openOpportunities('NEEDS_REVIEW')}
                    className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-4 py-1.5 text-xs uppercase tracking-wider"
                  >
                    Review Queue <ArrowRight size={14} />
                  </button>
                </div>
              )}

              {/* 2x2 Tactile Student-Style Station Cards */}
              <div className="gfs-station-grid grid gap-4 md:grid-cols-2">
                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#5d7357] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4e6448]">
                        <BriefcaseBusiness size={14} /> Opportunities &amp; Verification
                      </span>
                      <span className="bg-[#5d7357] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {stats.liveOpps} live / {stats.totalOpps}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Verified Opportunities</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Add verified internships, scholarships, and exchanges, import SCAD booklets, and re-verify expiring listings.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => openOpportunities('NEEDS_REVIEW')} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Open Opportunities <ArrowRight size={13} />
                    </button>
                    <button type="button" onClick={() => setDrawer('scad')} className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
                      <FileUp size={13} /> Import SCAD PDF
                    </button>
                  </div>
                </article>

                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#c96436] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b5552b]">
                        <Compass size={14} /> Pathways Catalogue
                      </span>
                      <span className="bg-[#c96436] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {stats.publishedPathways} published / {stats.totalPathways}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Student Pathways</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Curate Career, Startup, Exchange, Research, and Postgraduate tracks with skills and suggested experiences.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('pathways')} className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Open Pathways <ArrowRight size={13} />
                    </button>
                    <button type="button" onClick={openNewPathway} className="gfs-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs">
                      <Plus size={13} /> New Pathway
                    </button>
                  </div>
                </article>

                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#4e7a74] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
                        <Layers size={14} /> Shared Skill Dictionary
                      </span>
                      <span className="bg-[#4e7a74] px-2 py-0.5 text-[11px] font-bold text-[#fffaf0]">
                        {stats.activeCompetencies} active · {stats.retiredCompetencies} retired
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Controlled Competencies</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      Maintain stable skill keys shared across pathways, coordinator course mappings, and student evidence.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('competencies')} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      Open Competencies <ArrowRight size={13} />
                    </button>
                    <button type="button" onClick={openNewCompetency} className="gfs-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs">
                      <Plus size={13} /> Add Skill Key
                    </button>
                  </div>
                </article>

                <article className="gfs-station-card flex flex-col justify-between border-l-[5px] border-l-[#dfa644] p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8f5e16]">
                        <BarChart3 size={14} /> Anonymized Analytics
                      </span>
                      <span className="inline-flex items-center gap-1 bg-[#f4cd7c] px-2 py-0.5 text-[11px] font-bold text-[#3a250a]">
                        <Lock size={10} /> 5+ students
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#322118]">Student Demand Insights</h2>
                    <p className="mt-1 text-xs leading-5 text-[#543b2e]">
                      View privacy-safe anonymized interest across pathways and opportunities without revealing student identities.
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#c9b496] pt-3">
                    <button type="button" onClick={() => setSection('insights')} className="gfs-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                      View Insights <ArrowRight size={13} />
                    </button>
                    <span className="text-xs font-semibold text-[#6d5446]">
                      {safePathwayInsights.length} pathways · {safeOpportunityInsights.length} listings
                    </span>
                  </div>
                </article>
              </div>
            </div>
          )}

          {/* ===============================================================
              SECTION 1: OPPORTUNITIES & VERIFICATION (Reqs 200 & 216)
             =============================================================== */}
          {section === 'opportunities' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d6c2a5] pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    ['NEEDS_REVIEW', `Needs Attention (${stats.needsReview})`],
                    ['LIVE', `Live (${stats.liveOpps})`],
                    ['ALL', `All (${stats.totalOpps})`],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setOppView(key); setOppPage(1); }}
                      className={`border-2 px-3 py-1.5 text-xs font-bold transition ${
                        oppView === key
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                          : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                    <input
                      type="search"
                      value={oppSearch}
                      onChange={(e) => { setOppSearch(e.target.value); setOppPage(1); }}
                      placeholder="Search title, country, major…"
                      className="w-full py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>
                  <button type="button" onClick={() => setDrawer('scad')} className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
                    <FileUp size={13} /> SCAD PDF
                  </button>
                  <button type="button" onClick={openNewOpportunity} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                    <Plus size={14} /> Add Opportunity
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="space-y-3">
                  <div className="h-24 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
                  <div className="h-24 animate-pulse border-2 border-[#d6c2a5] bg-[#fffdf7]" />
                </div>
              ) : filteredOpportunities.length === 0 ? (
                <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center">
                  <p className="text-sm font-bold text-[#322118]">
                    {oppView === 'NEEDS_REVIEW' ? 'Everything is verified — nothing waiting in your queue.' : 'No opportunities match your search.'}
                  </p>
                  {oppView !== 'ALL' && (
                    <button type="button" onClick={() => { setOppView('ALL'); setOppPage(1); }} className="gfs-btn-secondary mt-3 px-4 py-1.5 text-xs">
                      Show all opportunities
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {pagedOpportunities.map((item) => {
                    const isBusy = busyId === item.id;
                    const customOpen = customDateOpenId === item.id;
                    const accent = item.status === 'ARCHIVED'
                      ? 'border-l-[#8b5a3c]'
                      : item.isExpired
                        ? 'border-l-[#b35450]'
                        : item.awaitingVerification
                          ? 'border-l-[#dfa644]'
                          : 'border-l-[#5d7357]';

                    return (
                      <article key={item.id} className={`gfs-inner-card border-l-[5px] ${accent} p-4`}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-[#322118]">{item.title}</h3>
                              <StatusTag status={item.verificationStatus} />
                            </div>

                            <p className="mt-1.5 text-xs text-[#4a3226]">
                              <strong>{formatEnum(item.type)}</strong>
                              {' · '}
                              {[item.city, item.country].filter(Boolean).join(', ')}
                              {' · '}
                              {formatEnum(item.gucRelationship)}
                              {item.expiresAt ? ` · Expires ${formatDate(item.expiresAt)}` : ''}
                            </p>

                            <p className="mt-1 text-xs text-[#6d5446]">
                              Last verified: <strong className="text-[#322118]">{item.lastVerifiedAt ? formatDate(item.lastVerifiedAt) : 'Not yet'}</strong>
                              {item.lastVerifiedByName ? ` by ${item.lastVerifiedByName}` : ''}
                              {item.sourceUrl && (
                                <>
                                  {' · '}
                                  <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#7c513b] underline underline-offset-2 hover:text-[#322118]">
                                    Official link <ExternalLink size={11} />
                                  </a>
                                </>
                              )}
                            </p>

                            {item.verificationReasons?.length > 0 && (
                              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
                                {item.verificationReasons.map((reason) => (
                                  <span
                                    key={reason}
                                    className={`inline-flex items-center gap-1 ${
                                      reason === 'EXPIRED' ? 'text-[#9e3834]' : 'text-[#8c5a0d]'
                                    }`}
                                  >
                                    {reason === 'EXPIRED' ? <ShieldAlert size={12} /> : <Clock size={12} />}
                                    {REASON_LABELS[reason] ?? formatEnum(reason)}
                                  </span>
                                ))}
                              </p>
                            )}
                          </div>

                          {/* 1 Clear Primary Button + Calm Secondary Actions */}
                          <div className="flex flex-col items-end gap-2">
                            {item.status === 'ARCHIVED' ? (
                              <button type="button" disabled={isBusy} onClick={() => changeStatus(item, 'opportunity', 'DRAFT')} className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
                                <RotateCcw size={13} /> Restore to Draft
                              </button>
                            ) : item.isExpired ? (
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setCustomDateOpenId(customOpen ? null : item.id)}
                                  className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs disabled:opacity-50"
                                >
                                  <CalendarClock size={13} /> Extend &amp; Re-verify
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => requestArchiveOpportunity(item)}
                                  className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
                                >
                                  <Archive size={13} /> Archive
                                </button>
                              </div>
                            ) : (
                              <button type="button" disabled={isBusy} onClick={() => reverifyOpportunity(item)} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs disabled:opacity-50">
                                <CheckCircle2 size={13} /> {item.status === 'DRAFT' ? 'Verify & Publish' : 'Re-verify'}
                              </button>
                            )}

                            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#7c513b]">
                              {item.status !== 'ARCHIVED' && !item.isExpired && (
                                <button type="button" onClick={() => setCustomDateOpenId(customOpen ? null : item.id)} className="inline-flex items-center gap-1 hover:text-[#322118] hover:underline">
                                  <CalendarClock size={12} /> Dates
                                </button>
                              )}
                              <button type="button" onClick={() => startEditOpportunity(item)} className="inline-flex items-center gap-1 hover:text-[#322118] hover:underline">
                                <Pencil size={12} /> Edit
                              </button>
                              {item.status !== 'ARCHIVED' && !item.isExpired && (
                                <button type="button" disabled={isBusy} onClick={() => requestArchiveOpportunity(item)} className="inline-flex items-center gap-1 hover:text-[#322118] hover:underline">
                                  <Archive size={12} /> Archive
                                </button>
                              )}
                              <button type="button" disabled={isBusy} onClick={() => requestRemoveOpportunity(item)} className="inline-flex items-center gap-1 text-[#b35450] hover:underline">
                                <Trash2 size={12} /> Remove
                              </button>
                            </div>
                          </div>
                        </div>

                        {customOpen && item.status !== 'ARCHIVED' && (
                          <div className="mt-3 flex flex-wrap items-end gap-2.5 border-2 border-[#d6c2a5] bg-[#f8efe0] px-3.5 py-2.5">
                            <label className="text-xs font-bold text-[#543b2e]">
                              New expiry date
                              <input type="date" value={extendDates[item.id] ?? ''} onChange={(e) => setExtendDates((c) => ({ ...c, [item.id]: e.target.value }))} className="mt-1 block px-2.5 py-1 text-xs font-normal" />
                            </label>
                            <label className="text-xs font-bold text-[#543b2e]">
                              New deadline (optional)
                              <input type="date" value={extendDeadlines[item.id] ?? ''} onChange={(e) => setExtendDeadlines((c) => ({ ...c, [item.id]: e.target.value }))} className="mt-1 block px-2.5 py-1 text-xs font-normal" />
                            </label>
                            <button type="button" disabled={isBusy || (item.isExpired && !extendDates[item.id])} onClick={() => reverifyOpportunity(item)} className="gfs-btn-primary px-3 py-1.5 text-xs disabled:opacity-50">
                              Save &amp; Verify
                            </button>
                            <button type="button" onClick={() => setCustomDateOpenId(null)} className="gfs-btn-secondary px-2.5 py-1.5 text-xs">
                              Cancel
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}

                  {totalOppPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] pt-3">
                      <p className="text-xs font-semibold text-[#6d5446]">
                        Showing {(safeOppPage - 1) * OPP_PAGE_SIZE + 1}–{Math.min(safeOppPage * OPP_PAGE_SIZE, filteredOpportunities.length)} of {filteredOpportunities.length} opportunities
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeOppPage <= 1}
                          onClick={() => setOppPage(safeOppPage - 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-xs font-bold text-[#322118]">
                          Page {safeOppPage} of {totalOppPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeOppPage >= totalOppPages}
                          onClick={() => setOppPage(safeOppPage + 1)}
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
              SECTION 2: PATHWAYS (Req 199)
             =============================================================== */}
          {section === 'pathways' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d6c2a5] pb-3.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setPathwayCategoryFilter('ALL'); setPathwayPage(1); }}
                    className={`border-2 px-3 py-1 text-xs font-bold transition ${
                      pathwayCategoryFilter === 'ALL'
                        ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                        : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                    }`}
                  >
                    All ({catalog.pathways.length})
                  </button>
                  {PATHWAY_CATEGORIES.map((cat) => {
                    const meta = PATHWAY_CATEGORY_META[cat];
                    const count = catalog.pathways.filter((p) => p.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => { setPathwayCategoryFilter(cat); setPathwayPage(1); }}
                        className={`border-2 px-3 py-1 text-xs font-bold transition ${
                          pathwayCategoryFilter === cat
                            ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                            : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                        }`}
                      >
                        {meta.label} ({count})
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative min-w-[190px]">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                    <input type="search" value={pathwaySearch} onChange={(e) => { setPathwaySearch(e.target.value); setPathwayPage(1); }} placeholder="Search pathways…" className="w-full py-1.5 pl-8 pr-3 text-xs" />
                  </div>
                  <button type="button" onClick={openNewPathway} className="gfs-btn-terracotta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                    <Plus size={14} /> New Pathway
                  </button>
                </div>
              </div>

              <p className="text-xs font-semibold text-[#6d5446]">
                Pathways represent exploration directions (competencies, suggested experiences, and future routes) — never official degree plans.
              </p>

              {filteredPathways.length === 0 ? (
                <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center text-sm font-semibold text-[#543b2e]">
                  No pathways match this filter.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    {pagedPathways.map((item) => {
                      const meta = PATHWAY_CATEGORY_META[item.category] ?? PATHWAY_CATEGORY_META.CAREER;
                      const isBusy = busyId === item.id;
                      return (
                        <article key={item.id} className={`gfs-inner-card flex flex-col justify-between border-t-[4px] ${meta.topBorder} p-4`}>
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className={`px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${meta.badge}`}>
                                {meta.label}
                              </span>
                              <StatusTag status={item.status} />
                            </div>
                            <h3 className="mt-2 text-base font-bold text-[#322118]">{item.title}</h3>
                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#4a3226]">{item.summary}</p>
                            {(item.competencyKeys ?? []).length > 0 && (
                              <p className="mt-2.5 text-xs leading-5 text-[#543b2e]">
                                <span className="font-bold uppercase tracking-wider text-[#7c513b]">Skills: </span>
                                {(item.competencyKeys ?? []).map((key, idx) => {
                                  const def = competencyByKey.get(key);
                                  return (
                                    <span key={key} title={key}>
                                      {idx > 0 ? ' · ' : ''}
                                      <span className={def?.retiredAt ? 'font-semibold text-[#8c5a0d]' : ''}>
                                        {def?.label ?? formatEnum(key)}
                                        {def?.retiredAt ? ' (Retired)' : ''}
                                      </span>
                                    </span>
                                  );
                                })}
                              </p>
                            )}
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-dashed border-[#c9b496] pt-3">
                            <span className="text-xs font-semibold text-[#6d5446]">
                              {(item.suggestedExperiences ?? []).length} experiences · {(item.futureRoutes ?? []).length} routes
                            </span>
                            <div className="flex items-center gap-2">
                              <button type="button" onClick={() => startEditPathway(item)} className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs">
                                <Pencil size={12} /> Edit
                              </button>
                              {item.status !== 'PUBLISHED' ? (
                                <button type="button" disabled={isBusy} onClick={() => changeStatus(item, 'pathway', 'PUBLISHED')} className="gfs-btn-primary px-2.5 py-1 text-xs">
                                  Publish
                                </button>
                              ) : (
                                <button type="button" disabled={isBusy} onClick={() => changeStatus(item, 'pathway', 'RETIRED')} className="gfs-btn-secondary px-2.5 py-1 text-xs">
                                  Retire
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalPathwayPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] pt-3">
                      <p className="text-xs font-semibold text-[#6d5446]">
                        Showing {(safePathwayPage - 1) * PATHWAY_PAGE_SIZE + 1}–{Math.min(safePathwayPage * PATHWAY_PAGE_SIZE, filteredPathways.length)} of {filteredPathways.length} pathways
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safePathwayPage <= 1}
                          onClick={() => setPathwayPage(safePathwayPage - 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-xs font-bold text-[#322118]">
                          Page {safePathwayPage} of {totalPathwayPages}
                        </span>
                        <button
                          type="button"
                          disabled={safePathwayPage >= totalPathwayPages}
                          onClick={() => setPathwayPage(safePathwayPage + 1)}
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
              SECTION 3: CONTROLLED COMPETENCIES (Req 214)
             =============================================================== */}
          {section === 'competencies' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d6c2a5] pb-3.5">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['ACTIVE', `Active (${stats.activeCompetencies})`],
                    ['RETIRED', `Retired (${stats.retiredCompetencies})`],
                    ['ALL', 'All'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setCompFilter(key); setCompPage(1); }}
                      className={`border-2 px-3 py-1.5 text-xs font-bold transition ${
                        compFilter === key
                          ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                          : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by skill category"
                    value={compCategoryFilter}
                    onChange={(e) => { setCompCategoryFilter(e.target.value); setCompPage(1); }}
                    className="px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="ALL">All categories</option>
                    {competencyCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <div className="relative min-w-[180px]">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
                    <input type="search" value={compSearch} onChange={(e) => { setCompSearch(e.target.value); setCompPage(1); }} placeholder="Search skills…" className="w-full py-1.5 pl-8 pr-3 text-xs" />
                  </div>
                  <button type="button" onClick={openNewCompetency} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
                    <Plus size={14} /> Add Competency
                  </button>
                </div>
              </div>

              <p className="text-xs font-semibold text-[#6d5446]">
                Competencies use immutable stable keys. Retiring a competency preserves all historical mappings and student evidence.
              </p>

              {filteredCompetencies.length === 0 ? (
                <div className="border-2 border-dashed border-[#c9b496] bg-[#fffdf7] px-6 py-10 text-center text-sm font-semibold text-[#543b2e]">
                  No competencies match this filter.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    {pagedCompetencies.map((item) => {
                      const u = item.usage ?? { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 };
                      const isBusy = busyId === item.key;
                      return (
                        <article key={item.key} className="gfs-inner-card flex flex-col justify-between border-l-[4px] border-l-[#4e7a74] p-4">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#3b605b]">
                                {item.category || 'General'}
                              </span>
                              {item.retiredAt && <StatusTag status="RETIRED" />}
                            </div>
                            <p title={item.key} className="mt-1 text-base font-bold text-[#322118]">
                              {item.label}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#4a3226]">{item.description}</p>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-[#c9b496] pt-2.5">
                            <span className="text-[11px] font-semibold text-[#6d5446]">
                              {u.pathwayCount} pathways · {u.courseMappingCount} courses
                            </span>
                            <div className="flex items-center gap-3 text-xs font-bold">
                              <button type="button" onClick={() => startEditCompetency(item)} className="text-[#7c513b] hover:underline">
                                Edit
                              </button>
                              {item.retiredAt ? (
                                <button type="button" disabled={isBusy} onClick={() => reactivateCompetency(item)} className="text-[#466141] hover:underline">
                                  Reactivate
                                </button>
                              ) : (
                                <button type="button" disabled={isBusy} onClick={() => requestRetireCompetency(item)} className="text-[#b35450] hover:underline">
                                  Retire
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalCompPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#d6c2a5] pt-3">
                      <p className="text-xs font-semibold text-[#6d5446]">
                        Showing {(safeCompPage - 1) * COMP_PAGE_SIZE + 1}–{Math.min(safeCompPage * COMP_PAGE_SIZE, filteredCompetencies.length)} of {filteredCompetencies.length} competencies
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeCompPage <= 1}
                          onClick={() => setCompPage(safeCompPage - 1)}
                          className="gfs-btn-secondary px-3 py-1 text-xs disabled:opacity-45"
                        >
                          Previous
                        </button>
                        <span className="px-2 text-xs font-bold text-[#322118]">
                          Page {safeCompPage} of {totalCompPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeCompPage >= totalCompPages}
                          onClick={() => setCompPage(safeCompPage + 1)}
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
              SECTION 4: DEMAND INSIGHTS (Req 213)
             =============================================================== */}
          {section === 'insights' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 border-l-[4px] border-l-[#5d7357] bg-[#ebf3e8] px-4 py-3 text-xs font-semibold text-[#283b24]">
                <Lock size={14} className="mt-0.5 shrink-0" />
                <p>
                  <strong>Anonymized demand only (minimum {insights.minimumDistinctStudents ?? 5} distinct students):</strong> Any pathway or opportunity with fewer than {insights.minimumDistinctStudents ?? 5} students is automatically hidden. No individual students, grades, or preferences are ever shown.
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="gfs-inner-card border-t-[4px] border-t-[#5d7357] p-4 sm:p-5">
                  <div className="border-b border-[#e2d1b8] pb-3">
                    <h2 className="text-base font-bold text-[#322118]">Most Saved Pathways</h2>
                    <p className="mt-0.5 text-xs text-[#6d5446]">
                      Ranked by distinct students who saved each pathway to explore.
                    </p>
                  </div>
                  {safePathwayInsights.length === 0 ? (
                    <p className="py-8 text-center text-xs font-semibold text-[#6d5446]">
                      No pathway has reached {insights.minimumDistinctStudents ?? 5} distinct students yet.
                    </p>
                  ) : (
                    <ol className="divide-y divide-[#e2d1b8]">
                      {safePathwayInsights.map((item, idx) => (
                        <li key={item.pathway} className="flex items-center justify-between gap-3 py-3">
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="w-5 shrink-0 text-xs font-bold text-[#7c513b]">#{idx + 1}</span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#322118]">{item.pathway}</p>
                              {item.category && (
                                <p className="text-xs text-[#6d5446]">
                                  {PATHWAY_CATEGORY_META[item.category]?.label ?? formatEnum(item.category)}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-base font-bold leading-tight text-[#466141]">{item.studentCount}</p>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6d5446]">students</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className="gfs-inner-card border-t-[4px] border-t-[#c96436] p-4 sm:p-5">
                  <div className="border-b border-[#e2d1b8] pb-3">
                    <h2 className="text-base font-bold text-[#322118]">Most Tracked Opportunities</h2>
                    <p className="mt-0.5 text-xs text-[#6d5446]">
                      Ranked by distinct students saving or preparing for each listing.
                    </p>
                  </div>
                  {safeOpportunityInsights.length === 0 ? (
                    <p className="py-8 text-center text-xs font-semibold text-[#6d5446]">
                      No opportunity has reached {insights.minimumDistinctStudents ?? 5} distinct students yet.
                    </p>
                  ) : (
                    <ol className="divide-y divide-[#e2d1b8]">
                      {safeOpportunityInsights.map((item, idx) => (
                        <li key={item.opportunity} className="flex items-center justify-between gap-3 py-3">
                          <div className="flex min-w-0 items-baseline gap-3">
                            <span className="w-5 shrink-0 text-xs font-bold text-[#7c513b]">#{idx + 1}</span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#322118]">{item.opportunity}</p>
                              <p className="text-xs text-[#6d5446]">
                                {[item.type ? formatEnum(item.type) : null, item.country].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-base font-bold leading-tight text-[#b5552b]">{item.studentCount}</p>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6d5446]">students</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================
          SLIDE-OVER 1: OPPORTUNITY CREATE / EDIT (Req 200)
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'opportunity'}
        error={error}
        wide
        title={editingOpportunityId ? 'Edit Opportunity' : 'Add Opportunity'}
        subtitle="GUC-owned, faculty-sponsored, partner, or officially verified opportunities."
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={saveOpportunity} className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="gfs-field-label sm:col-span-2">
              Title *
              <input type="text" required minLength={3} maxLength={160} value={opportunity.title} onChange={(e) => setOpportunity((c) => ({ ...c, title: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
            </label>
            <label className="gfs-field-label">
              Type *
              <select value={opportunity.type} onChange={(e) => setOpportunity((c) => ({ ...c, type: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                {OPPORTUNITY_TYPES.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
              </select>
            </label>
            <label className="gfs-field-label">
              GUC Relationship *
              <select value={opportunity.gucRelationship} onChange={(e) => setOpportunity((c) => ({ ...c, gucRelationship: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                {GUC_RELATIONSHIPS.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
              </select>
            </label>
            <label className="gfs-field-label sm:col-span-2">
              Official Source URL *
              <input type="url" required value={opportunity.sourceUrl} onChange={(e) => setOpportunity((c) => ({ ...c, sourceUrl: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="https://…" />
            </label>
            <label className="gfs-field-label">
              Country *
              <input type="text" required list="gfs-countries" value={opportunity.country} onChange={(e) => setOpportunity((c) => ({ ...c, country: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
              <datalist id="gfs-countries">
                {APPROVED_COUNTRIES.map((country) => <option key={country} value={country} />)}
              </datalist>
            </label>
            <label className="gfs-field-label">
              City
              <input type="text" value={opportunity.city} onChange={(e) => setOpportunity((c) => ({ ...c, city: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="Cairo, Berlin…" />
            </label>
            <label className="gfs-field-label">
              Work Mode
              <select value={opportunity.workMode} onChange={(e) => setOpportunity((c) => ({ ...c, workMode: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                <option value="">Unspecified</option>
                <option value="ON_SITE">On site</option>
                <option value="HYBRID">Hybrid</option>
                <option value="REMOTE">Remote</option>
                <option value="FLEXIBLE">Flexible</option>
              </select>
            </label>
            <label className="gfs-field-label">
              Stage Suitability
              <select value={opportunity.stage} onChange={(e) => setOpportunity((c) => ({ ...c, stage: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                <option value="ANY">Any stage</option>
                <option value="DURING_STUDY">During study</option>
                <option value="FINAL_YEAR">Final year</option>
                <option value="AFTER_GRADUATION">After graduation</option>
              </select>
            </label>
            <label className="gfs-field-label">
              Application Deadline
              <input type="date" value={opportunity.applicationDeadline} onChange={(e) => setOpportunity((c) => ({ ...c, applicationDeadline: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
            </label>
            <label className="gfs-field-label">
              Expiry Date
              <input type="date" value={opportunity.expiresAt} onChange={(e) => setOpportunity((c) => ({ ...c, expiresAt: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
            </label>
            <label className="gfs-field-label sm:col-span-2">
              Summary *
              <textarea required minLength={10} maxLength={1200} rows={3} value={opportunity.summary} onChange={(e) => setOpportunity((c) => ({ ...c, summary: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
            </label>
            <label className="gfs-field-label">
              Funding
              <select value={opportunity.fundingType} onChange={(e) => setOpportunity((c) => ({ ...c, fundingType: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                {FUNDING_TYPES.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
              </select>
            </label>
            <label className="gfs-field-label">
              Status
              <select value={opportunity.status} onChange={(e) => setOpportunity((c) => ({ ...c, status: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                <option value="PUBLISHED">Published (verified)</option>
                <option value="DRAFT">Draft (needs review)</option>
                {editingOpportunityId && <option value="ARCHIVED">Archived</option>}
              </select>
            </label>
          </div>

          <div className="border-2 border-[#d6c2a5] bg-[#f8efe0]">
            <button type="button" onClick={() => setShowEligibilitySection((v) => !v)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
              <span>Eligibility Criteria, Languages &amp; Skills</span>
              {showEligibilitySection ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showEligibilitySection && (
              <div className="grid gap-3.5 border-t-2 border-[#d6c2a5] bg-[#fffdf7] p-4 sm:grid-cols-3">
                <label className="gfs-field-label">Min Semester<input type="number" min="1" value={opportunity.minimumSemester} onChange={(e) => setOpportunity((c) => ({ ...c, minimumSemester: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <label className="gfs-field-label">Max Semester<input type="number" min="1" value={opportunity.maximumSemester} onChange={(e) => setOpportunity((c) => ({ ...c, maximumSemester: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <label className="gfs-field-label">Min GPA (0–4)<input type="number" min="0" max="4" step="0.1" value={opportunity.minimumGpa} onChange={(e) => setOpportunity((c) => ({ ...c, minimumGpa: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <label className="gfs-field-label sm:col-span-2">Eligible Majors / Faculties<input type="text" value={opportunity.eligibleMajors} onChange={(e) => setOpportunity((c) => ({ ...c, eligibleMajors: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" placeholder="CS, MET, IET, BI" /></label>
                <label className="gfs-field-label">Language Requirement<input type="text" value={opportunity.languageRequirement} onChange={(e) => setOpportunity((c) => ({ ...c, languageRequirement: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" placeholder="English B2 / German A2" /></label>
                <div className="sm:col-span-3">
                  <span className="gfs-field-label">Student Types</span>
                  <div className="mt-1.5 flex gap-4 text-xs font-bold">
                    {['NORMAL', 'ADVISING'].map((st) => (
                      <label key={st} className="inline-flex items-center gap-1.5">
                        <input type="checkbox" checked={(opportunity.studentTypes ?? []).includes(st)} onChange={() => toggleOppListValue('studentTypes', st)} />
                        {st === 'NORMAL' ? 'Normal Student' : 'Advising Student'}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <CompetencyMultiSelect label="Required Competencies" competencies={catalog.competencies} selectedKeys={opportunity.requiredCompetencyKeys} onChange={(keys) => setOpportunity((c) => ({ ...c, requiredCompetencyKeys: keys }))} />
                </div>
                <label className="gfs-field-label sm:col-span-3">Entry Expectations<input type="text" value={opportunity.entryExpectations} onChange={(e) => setOpportunity((c) => ({ ...c, entryExpectations: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
              </div>
            )}
          </div>

          <div className="border-2 border-[#d6c2a5] bg-[#f8efe0]">
            <button type="button" onClick={() => setShowScheduleSection((v) => !v)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-[#5b3d2e]">
              <span>Commitment, WIL Schedule &amp; Linked Pathways</span>
              {showScheduleSection ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showScheduleSection && (
              <div className="grid gap-3.5 border-t-2 border-[#d6c2a5] bg-[#fffdf7] p-4 sm:grid-cols-2">
                <label className="gfs-field-label">Estimated Hours / Week<input type="number" min="0" max="80" value={opportunity.estimatedWeeklyHours} onChange={(e) => setOpportunity((c) => ({ ...c, estimatedWeeklyHours: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <label className="gfs-field-label">Duration (Weeks)<input type="number" min="1" max="52" value={opportunity.durationWeeks} onChange={(e) => setOpportunity((c) => ({ ...c, durationWeeks: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <div className="sm:col-span-2">
                  <span className="gfs-field-label mb-1.5">Weekly Schedule (for timetable clash checks)</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {SCHEDULE_DAYS.map(([dayNum, dayLabel]) => {
                      const active = (opportunity.scheduleDays ?? []).includes(dayNum);
                      return (
                        <button key={dayNum} type="button" onClick={() => toggleOppListValue('scheduleDays', dayNum)} className={`border-2 px-2.5 py-1 text-xs font-bold ${active ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118]' : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e]'}`}>
                          {dayLabel}
                        </button>
                      );
                    })}
                    <input type="time" aria-label="Schedule start time" value={opportunity.scheduleStartTime} onChange={(e) => setOpportunity((c) => ({ ...c, scheduleStartTime: e.target.value }))} className="px-2 py-1 text-xs" />
                    <span className="text-xs font-bold text-[#6d5446]">to</span>
                    <input type="time" aria-label="Schedule end time" value={opportunity.scheduleEndTime} onChange={(e) => setOpportunity((c) => ({ ...c, scheduleEndTime: e.target.value }))} className="px-2 py-1 text-xs" />
                  </div>
                </div>
                <label className="gfs-field-label">Industries<input type="text" value={opportunity.industries} onChange={(e) => setOpportunity((c) => ({ ...c, industries: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" placeholder="AI, FinTech" /></label>
                <label className="gfs-field-label">SCAD Source Label<input type="text" value={opportunity.scadSource} onChange={(e) => setOpportunity((c) => ({ ...c, scadSource: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                <label className="gfs-field-label sm:col-span-2">External Application Instructions<textarea rows={2} value={opportunity.applicationInstructions} onChange={(e) => setOpportunity((c) => ({ ...c, applicationInstructions: e.target.value }))} className="mt-1 w-full px-3 py-1.5 text-sm font-normal" /></label>
                {catalog.pathways.length > 0 && (
                  <div className="space-y-2 sm:col-span-2">
                    <span className="gfs-field-label">Linked Pathways</span>
                    {(opportunity.pathwayIds ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(opportunity.pathwayIds ?? []).map((pid) => {
                          const p = catalog.pathways.find((item) => item.id === pid);
                          if (!p) return null;
                          return (
                            <span
                              key={pid}
                              className="inline-flex items-center gap-1.5 border-2 border-[#55704e] bg-[#ebf3e8] px-2.5 py-1 text-xs font-semibold text-[#283b24]"
                            >
                              <span>{p.title}</span>
                              <button
                                type="button"
                                onClick={() => toggleOppListValue('pathwayIds', pid)}
                                aria-label={`Unlink ${p.title}`}
                                className="ml-0.5 p-0.5 hover:bg-[#322118]/10"
                              >
                                <X size={12} />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <select
                      aria-label="Link a pathway"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) toggleOppListValue('pathwayIds', e.target.value);
                      }}
                      className="w-full px-3 py-2 text-sm font-normal"
                    >
                      <option value="">+ Link a pathway…</option>
                      {PATHWAY_CATEGORIES.map((cat) => {
                        const available = catalog.pathways.filter(
                          (p) => p.category === cat && p.status !== 'RETIRED' && !(opportunity.pathwayIds ?? []).includes(p.id),
                        );
                        if (available.length === 0) return null;
                        return (
                          <optgroup key={cat} label={PATHWAY_CATEGORY_META[cat].label}>
                            {available.map((p) => (
                              <option key={p.id} value={p.id}>{p.title}</option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {editingOpportunityId && editingOpportunityOriginalStatus === 'PUBLISHED' && opportunity.status === 'PUBLISHED' && (
            <label className="flex items-start gap-2 border-2 border-[#c48d32] bg-[#fdf3d9] px-3.5 py-2.5 text-xs text-[#322118]">
              <input type="checkbox" checked={opportunity.reverifyOnSave} onChange={(e) => setOpportunity((c) => ({ ...c, reverifyOnSave: e.target.checked }))} className="mt-0.5" />
              <span><strong>Stamp as re-verified today</strong> — check only if you verified the external link and dates.</span>
            </label>
          )}

          <div className="sticky -bottom-5 -mx-5 flex justify-end gap-2 border-t-2 border-[#d6c2a5] bg-[#fffdf7] px-5 py-3.5 sm:-mx-6 sm:px-6">
            <button type="button" onClick={() => setDrawer(null)} className="gfs-btn-secondary px-4 py-1.5 text-xs">Cancel</button>
            <button type="submit" disabled={submitting} className="gfs-btn-primary inline-flex items-center gap-1.5 px-5 py-1.5 text-xs disabled:opacity-60">
              {submitting ? <LoaderCircle size={14} className="animate-spin" /> : null}
              {editingOpportunityId ? 'Save Changes' : 'Create Opportunity'}
            </button>
          </div>
        </form>
      </StaffSlideOver>

      {/* ===================================================================
          MODAL: PATHWAY CREATE / EDIT (Req 199)
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'pathway'}
        error={error}
        mode="modal"
        wide
        title={editingPathwayId ? 'Edit Pathway' : 'New Pathway'}
        subtitle="Guidance direction for student exploration — not a degree plan."
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={savePathway} className="space-y-4">
          <label className="gfs-field-label">
            Title *
            <input type="text" required minLength={3} maxLength={120} value={pathway.title} onChange={(e) => setPathway((c) => ({ ...c, title: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. Applied AI & Data Systems" />
          </label>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="gfs-field-label">
              Category *
              <select value={pathway.category} onChange={(e) => setPathway((c) => ({ ...c, category: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                {PATHWAY_CATEGORIES.map((value) => <option key={value} value={value}>{PATHWAY_CATEGORY_META[value].label}</option>)}
              </select>
            </label>
            <label className="gfs-field-label">
              Status
              <select value={pathway.status} onChange={(e) => setPathway((c) => ({ ...c, status: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal">
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                {editingPathwayId && <option value="RETIRED">Retired</option>}
              </select>
            </label>
          </div>
          <label className="gfs-field-label">
            Summary *
            <textarea required minLength={10} maxLength={1000} rows={3} value={pathway.summary} onChange={(e) => setPathway((c) => ({ ...c, summary: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
          </label>
          <CompetencyMultiSelect label="Competencies" competencies={catalog.competencies} selectedKeys={pathway.competencyKeys} onChange={(keys) => setPathway((c) => ({ ...c, competencyKeys: keys }))} />
          <label className="gfs-field-label">
            Suggested Experiences <span className="font-normal text-[#6d5446]">(comma-separated)</span>
            <input type="text" value={pathway.suggestedExperiences} onChange={(e) => setPathway((c) => ({ ...c, suggestedExperiences: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="SCAD internship, Research assistantship" />
          </label>
          <label className="gfs-field-label">
            Future Routes <span className="font-normal text-[#6d5446]">(comma-separated)</span>
            <input type="text" value={pathway.futureRoutes} onChange={(e) => setPathway((c) => ({ ...c, futureRoutes: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="Data Engineer, M.Sc. Machine Learning" />
          </label>

          <div className="flex justify-end gap-2 border-t-2 border-[#d6c2a5] pt-4">
            <button type="button" onClick={() => setDrawer(null)} className="gfs-btn-secondary px-4 py-1.5 text-xs">Cancel</button>
            <button type="submit" disabled={submitting} className="gfs-btn-primary inline-flex items-center gap-1.5 px-5 py-1.5 text-xs disabled:opacity-60">
              {submitting ? <LoaderCircle size={14} className="animate-spin" /> : null}
              {editingPathwayId ? 'Save Changes' : 'Create Pathway'}
            </button>
          </div>
        </form>
      </StaffSlideOver>

      {/* ===================================================================
          MODAL: COMPETENCY CREATE / EDIT (Req 214)
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'competency'}
        error={error}
        mode="modal"
        title={editingCompetencyKey ? `Edit ${editingCompetencyKey}` : 'Add Controlled Competency'}
        subtitle={editingCompetencyKey ? 'Stable key stays locked so historical mappings and student evidence remain linked.' : 'Define a shared skill key used across pathways, courses, and evidence.'}
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={saveCompetency} className="space-y-4">
          <label className="gfs-field-label">
            Stable Key * {editingCompetencyKey && <span className="font-normal text-[#6d5446]">(locked)</span>}
            <input
              type="text"
              required
              disabled={Boolean(editingCompetencyKey)}
              value={compForm.key}
              onChange={(e) => setCompForm((c) => ({ ...c, key: e.target.value.toUpperCase() }))}
              className="gfs-mono mt-1 w-full px-3 py-2 text-sm font-normal"
              placeholder="DATA_ANALYSIS"
            />
          </label>
          <label className="gfs-field-label">
            Label *
            <input type="text" required minLength={2} maxLength={120} value={compForm.label} onChange={(e) => setCompForm((c) => ({ ...c, label: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="Data Analysis" />
          </label>
          <label className="gfs-field-label">
            Category *
            <input type="text" required minLength={2} maxLength={80} value={compForm.category} onChange={(e) => setCompForm((c) => ({ ...c, category: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" placeholder="Technical" />
          </label>
          <label className="gfs-field-label">
            Description * <span className="font-normal text-[#6d5446]">(min 5 chars)</span>
            <textarea required minLength={5} maxLength={500} rows={3} value={compForm.description} onChange={(e) => setCompForm((c) => ({ ...c, description: e.target.value }))} className="mt-1 w-full px-3 py-2 text-sm font-normal" />
          </label>
          <div className="flex justify-end gap-2 border-t-2 border-[#d6c2a5] pt-4">
            <button type="button" onClick={() => setDrawer(null)} className="gfs-btn-secondary px-4 py-1.5 text-xs">Cancel</button>
            <button type="submit" disabled={submitting} className="gfs-btn-primary px-5 py-1.5 text-xs disabled:opacity-60">
              {submitting ? 'Saving…' : editingCompetencyKey ? 'Save Changes' : 'Create Competency'}
            </button>
          </div>
        </form>
      </StaffSlideOver>

      {/* ===================================================================
          SLIDE-OVER 4: SCAD BOOKLET IMPORTER
         =================================================================== */}
      <StaffSlideOver
        open={drawer === 'scad'}
        error={error}
        wide
        title="Import SCAD Booklet"
        subtitle="Extract opportunities from official SCAD PDF booklets and review before importing."
        onClose={() => setDrawer(null)}
      >
        <AdminScadBookletImporter
          pathways={catalog.pathways}
          onImported={async () => {
            await load();
            setNotice('SCAD opportunities imported.');
          }}
        />
      </StaffSlideOver>

      {/* Confirmation Modal */}
      <StaffConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        consequences={confirmState?.consequences ?? []}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        tone={confirmState?.tone ?? 'danger'}
        busy={Boolean(busyId)}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </main>
  );
}
