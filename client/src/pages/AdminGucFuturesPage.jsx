import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Layers,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import api from '../lib/api.js';
import { AdminScadBookletImporter } from '../features/guc-futures/AdminScadBookletImporter.jsx';
import { CompetencyMultiSelect } from '../features/guc-futures/CompetencyMultiSelect.jsx';
import { StaffConfirmModal } from '../features/guc-futures/StaffConfirmModal.jsx';

const PATHWAY_CATEGORIES = ['CAREER', 'POSTGRADUATE', 'RESEARCH', 'ENTREPRENEURSHIP', 'EXPLORATION'];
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
  status: 'DRAFT',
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
  status: 'DRAFT',
  reverifyOnSave: false,
};

const competencyInitial = { key: '', label: '', description: '', category: 'Technical' };

const optionalNumber = (value) => (value === '' || value == null ? null : Number(value));
const commaSeparated = (value) => String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
const toDateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');
const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
};
const formatEnum = (value) => String(value ?? '').replaceAll('_', ' ');

const VERIFICATION_REASON_LABELS = {
  DRAFT: 'Draft — awaiting initial verification',
  EXPIRED: 'Expired — hidden from student matching',
  EXPIRING_SOON: 'Expiring within 14 days',
  STALE_VERIFICATION: 'Stale — verified over 30 days ago',
};

function StatusBadge({ status }) {
  const styles = {
    PUBLISHED: 'border-[#9cb394] bg-[#ebf3e8] text-[#2d4527]',
    VERIFIED: 'border-[#9cb394] bg-[#ebf3e8] text-[#2d4527]',
    ACTIVE: 'border-[#9cb394] bg-[#ebf3e8] text-[#2d4527]',
    DRAFT: 'border-[#cfa04e] bg-[#fdf3d9] text-[#8a5a14]',
    AWAITING_VERIFICATION: 'border-[#cfa04e] bg-[#fdf3d9] text-[#8a5a14]',
    NEEDS_REVERIFICATION: 'border-[#cfa04e] bg-[#fdf3d9] text-[#8a5a14]',
    EXPIRED: 'border-[#d59a97] bg-[#fae9e7] text-[#8f3532]',
    RETIRED: 'border-[#c9b496] bg-[#f5ebd9] text-[#5a4336]',
    ARCHIVED: 'border-[#c9b496] bg-[#f5ebd9] text-[#5a4336]',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${styles[status] ?? 'border-[#d8c7ae] bg-[#f5ebd9] text-[#5a4336]'}`}>
      {formatEnum(status)}
    </span>
  );
}

export default function AdminGucFuturesPage() {
  const [activeTab, setActiveTab] = useState('verification');
  const [catalog, setCatalog] = useState({ pathways: [], opportunities: [], competencies: [] });
  const [insights, setInsights] = useState({ minimumDistinctStudents: 5, pathways: [], opportunities: [] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Pathway editor state
  const [showPathwayForm, setShowPathwayForm] = useState(false);
  const [editingPathwayId, setEditingPathwayId] = useState(null);
  const [pathway, setPathway] = useState(pathwayInitial);
  const [pathwaySearch, setPathwaySearch] = useState('');
  const [pathwayStatusFilter, setPathwayStatusFilter] = useState('ALL');
  const [pathwayCategoryFilter, setPathwayCategoryFilter] = useState('ALL');

  // Opportunity editor state
  const [showOpportunityForm, setShowOpportunityForm] = useState(false);
  const [editingOpportunityId, setEditingOpportunityId] = useState(null);
  const [editingOpportunityOriginalStatus, setEditingOpportunityOriginalStatus] = useState(null);
  const [opportunity, setOpportunity] = useState(opportunityInitial);
  const [oppSearch, setOppSearch] = useState('');
  const [oppStatusFilter, setOppStatusFilter] = useState('ALL');
  const [oppTypeFilter, setOppTypeFilter] = useState('ALL');

  // Verification desk state
  const [deskFilter, setDeskFilter] = useState('AWAITING');
  const [deskSearch, setDeskSearch] = useState('');
  const [extendDates, setExtendDates] = useState({});
  const [extendDeadlines, setExtendDeadlines] = useState({});

  // Competency editor state
  const [editingCompetencyKey, setEditingCompetencyKey] = useState(null);
  const [competency, setCompetency] = useState(competencyInitial);
  const [compSearch, setCompSearch] = useState('');
  const [compFilter, setCompFilter] = useState('ACTIVE');

  // Confirmation dialog state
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
      setError('The GUC Futures governance catalogue could not be loaded.');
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
      .catch(() => { if (mounted) setError('The GUC Futures governance catalogue could not be loaded.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [applyResponses]);

  const competencyLabelByKey = useMemo(
    () => new Map((catalog.competencies ?? []).map((item) => [item.key, item])),
    [catalog.competencies],
  );

  // KPI metrics
  const stats = useMemo(() => {
    const publishedPathways = catalog.pathways.filter((p) => p.status === 'PUBLISHED').length;
    const activeVerifiedOpps = catalog.opportunities.filter((o) => o.status === 'PUBLISHED' && !o.isExpired).length;
    const awaitingCount = catalog.opportunities.filter((o) => o.awaitingVerification).length;
    const expiredCount = catalog.opportunities.filter((o) => o.isExpired && o.status !== 'ARCHIVED').length;
    const activeCompetencies = catalog.competencies.filter((c) => !c.retiredAt).length;
    const retiredCompetencies = catalog.competencies.filter((c) => Boolean(c.retiredAt)).length;
    return {
      publishedPathways,
      totalPathways: catalog.pathways.length,
      activeVerifiedOpps,
      totalOpps: catalog.opportunities.length,
      awaitingCount,
      expiredCount,
      activeCompetencies,
      retiredCompetencies,
    };
  }, [catalog]);

  // Filtered lists
  const deskOpportunities = useMemo(() => {
    const q = deskSearch.trim().toLowerCase();
    return catalog.opportunities.filter((item) => {
      if (deskFilter === 'AWAITING' && !item.awaitingVerification) return false;
      if (deskFilter === 'EXPIRED' && !(item.isExpired && item.status !== 'ARCHIVED')) return false;
      if (deskFilter === 'DRAFT' && item.status !== 'DRAFT') return false;
      if (deskFilter === 'VERIFIED' && item.verificationStatus !== 'VERIFIED') return false;
      if (deskFilter === 'ARCHIVED' && item.status !== 'ARCHIVED') return false;
      if (q) {
        const hay = `${item.title} ${item.country} ${item.city ?? ''} ${item.lastVerifiedByName ?? ''} ${item.gucRelationship}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.opportunities, deskFilter, deskSearch]);

  const filteredPathways = useMemo(() => {
    const q = pathwaySearch.trim().toLowerCase();
    return catalog.pathways.filter((item) => {
      if (pathwayStatusFilter !== 'ALL' && item.status !== pathwayStatusFilter) return false;
      if (pathwayCategoryFilter !== 'ALL' && item.category !== pathwayCategoryFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${(item.competencyKeys ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.pathways, pathwaySearch, pathwayStatusFilter, pathwayCategoryFilter]);

  const filteredOpportunities = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return catalog.opportunities.filter((item) => {
      if (oppStatusFilter !== 'ALL' && item.status !== oppStatusFilter) return false;
      if (oppTypeFilter !== 'ALL' && item.type !== oppTypeFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.country} ${item.city ?? ''} ${item.gucRelationship} ${(item.eligibilityRules?.eligibleMajors ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.opportunities, oppSearch, oppStatusFilter, oppTypeFilter]);

  const filteredCompetencies = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return catalog.competencies.filter((item) => {
      if (compFilter === 'ACTIVE' && item.retiredAt) return false;
      if (compFilter === 'RETIRED' && !item.retiredAt) return false;
      if (q) {
        const hay = `${item.key} ${item.label} ${item.description} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.competencies, compSearch, compFilter]);

  // Defensive k-anonymity floor on insights
  const safePathwayInsights = useMemo(
    () => (insights.pathways ?? []).filter((item) => item.studentCount >= 5),
    [insights.pathways],
  );
  const safeOpportunityInsights = useMemo(
    () => (insights.opportunities ?? []).filter((item) => item.studentCount >= 5),
    [insights.opportunities],
  );
  const maxPathwayCount = Math.max(5, ...safePathwayInsights.map((i) => i.studentCount));
  const maxOppCount = Math.max(5, ...safeOpportunityInsights.map((i) => i.studentCount));

  // Pathway handlers (Req 199)
  function openNewPathway() {
    setEditingPathwayId(null);
    setPathway(pathwayInitial);
    setShowPathwayForm(true);
    setActiveTab('pathways');
    setError('');
    setNotice('');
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
    setShowPathwayForm(true);
    setActiveTab('pathways');
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      setEditingPathwayId(null);
      setPathway(pathwayInitial);
      setShowPathwayForm(false);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'This pathway could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  // Opportunity handlers (Req 200)
  function openNewOpportunity() {
    setEditingOpportunityId(null);
    setEditingOpportunityOriginalStatus(null);
    setOpportunity(opportunityInitial);
    setShowOpportunityForm(true);
    setActiveTab('opportunities');
    setError('');
    setNotice('');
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
    setShowOpportunityForm(true);
    setActiveTab('opportunities');
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  async function saveOpportunity(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (opportunity.applicationDeadline && opportunity.expiresAt && opportunity.expiresAt < opportunity.applicationDeadline) {
      setError('Expiry date must not be earlier than the application deadline.');
      return;
    }
    if (Boolean(opportunity.scheduleStartTime) !== Boolean(opportunity.scheduleEndTime)) {
      setError('Provide both schedule start time and end time together.');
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
        setNotice(`Updated opportunity “${opportunity.title}”.`);
      } else {
        await api.post('/guc-futures/opportunities', body);
        setNotice(`Created opportunity “${opportunity.title}”.`);
      }
      setEditingOpportunityId(null);
      setEditingOpportunityOriginalStatus(null);
      setOpportunity(opportunityInitial);
      setShowOpportunityForm(false);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'This opportunity could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  // Status & Verification handlers (Req 216)
  async function changeStatus(item, resourceKind, status) {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.patch(`/guc-futures/admin/${resourceKind === 'pathway' ? 'pathways' : 'opportunities'}/${item.id}/status`, { status });
      setNotice(`${resourceKind === 'pathway' ? 'Pathway' : 'Opportunity'} “${item.title}” status updated to ${formatEnum(status)}.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The catalogue status could not be updated.');
    } finally {
      setSubmitting(false);
    }
  }

  async function reverify(item) {
    setError('');
    setNotice('');
    const newExpiry = extendDates[item.id] || undefined;
    const newDeadline = extendDeadlines[item.id] || undefined;
    if (item.isExpired && !newExpiry) {
      setError(`“${item.title}” has expired. Enter a future expiry date before extending and re-verifying it.`);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {};
      if (newExpiry) payload.expiresAt = newExpiry;
      if (newDeadline) payload.applicationDeadline = newDeadline;
      await api.patch(`/guc-futures/admin/opportunities/${item.id}/reverify`, payload);
      setExtendDates((current) => ({ ...current, [item.id]: '' }));
      setExtendDeadlines((current) => ({ ...current, [item.id]: '' }));
      setNotice(`Verified “${item.title}”${newExpiry ? ` and extended expiry to ${formatDate(newExpiry)}` : ''}.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The opportunity could not be re-verified.');
    } finally {
      setSubmitting(false);
    }
  }

  function requestArchiveOpportunity(item) {
    setConfirmState({
      title: `Archive “${item.title}”?`,
      description: 'Archiving immediately removes this opportunity from student matching while preserving historical catalogue and demand records.',
      consequences: [
        'Students who saved this opportunity receive an in-app notification immediately.',
        'Interested / Preparing trackers are closed; Applied / Offered outcomes are preserved.',
      ],
      confirmLabel: 'Archive opportunity',
      tone: 'warning',
      action: async () => {
        await changeStatus(item, 'opportunity', 'ARCHIVED');
      },
    });
  }

  function requestRemoveOpportunity(item) {
    setConfirmState({
      title: `Permanently remove “${item.title}”?`,
      description: 'This permanently deletes the opportunity record from GUC Futures. Consider archiving instead if you wish to preserve history.',
      consequences: [
        'Affected students with active trackers are sent an in-app unavailability notice.',
        'All student opportunity trackers linked to this record are permanently removed.',
      ],
      confirmLabel: 'Remove permanently',
      tone: 'danger',
      action: async () => {
        setSubmitting(true);
        setError('');
        setNotice('');
        try {
          await api.delete(`/guc-futures/admin/opportunities/${item.id}`);
          if (editingOpportunityId === item.id) {
            setEditingOpportunityId(null);
            setShowOpportunityForm(false);
          }
          setNotice(`Removed opportunity “${item.title}”.`);
          await load();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message ?? 'The opportunity could not be removed.');
        } finally {
          setSubmitting(false);
        }
      },
    });
  }

  // Competency handlers (Req 214)
  async function saveCompetency(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (editingCompetencyKey) {
        const existing = competencyLabelByKey.get(editingCompetencyKey);
        await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(editingCompetencyKey)}`, {
          label: competency.label,
          description: competency.description,
          category: competency.category,
          retired: Boolean(existing?.retiredAt),
        });
        setNotice(`Updated controlled competency “${editingCompetencyKey}”.`);
      } else {
        await api.post('/guc-futures/admin/competencies', competency);
        setNotice(`Created controlled competency “${competency.key.trim().toUpperCase()}”.`);
      }
      setEditingCompetencyKey(null);
      setCompetency(competencyInitial);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The controlled competency could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  function requestRetireCompetency(item) {
    const u = item.usage ?? { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 };
    setConfirmState({
      title: `Retire competency ${item.key}?`,
      description: `Retiring “${item.label}” prevents it from being added to new pathways, opportunities, or course mappings.`,
      consequences: [
        `Preserves all historical links: ${u.pathwayCount} pathway(s), ${u.opportunityCount} opportunity rule(s), ${u.courseMappingCount} course mapping(s), and ${u.milestoneMappingCount} milestone mapping(s).`,
        'Student academic evidence and personal evidence referencing this competency are never deleted.',
        'You can reactivate this stable key at any time.',
      ],
      confirmLabel: 'Retire competency',
      tone: 'warning',
      action: async () => {
        setSubmitting(true);
        setError('');
        setNotice('');
        try {
          await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(item.key)}`, {
            label: item.label,
            description: item.description,
            category: item.category,
            retired: true,
          });
          setNotice(`Retired competency “${item.key}”. Historical mappings and evidence remain preserved.`);
          await load();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message ?? 'The competency could not be retired.');
        } finally {
          setSubmitting(false);
        }
      },
    });
  }

  async function reactivateCompetency(item) {
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/guc-futures/admin/competencies/${encodeURIComponent(item.key)}`, {
        label: item.label,
        description: item.description,
        category: item.category,
        retired: false,
      });
      setNotice(`Reactivated controlled competency “${item.key}”.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message ?? 'The competency could not be reactivated.');
    } finally {
      setSubmitting(false);
    }
  }

  async function executeConfirm() {
    if (!confirmState?.action) return;
    const action = confirmState.action;
    setConfirmState(null);
    await action();
  }

  const tabs = [
    { id: 'verification', label: 'Verification Desk', icon: ShieldCheck, badge: stats.awaitingCount, warn: stats.awaitingCount > 0 },
    { id: 'pathways', label: 'Pathways', icon: Compass, badge: stats.totalPathways },
    { id: 'opportunities', label: 'Opportunities & SCAD', icon: BriefcaseBusiness, badge: stats.totalOpps },
    { id: 'competencies', label: 'Competencies', icon: Layers, badge: stats.activeCompetencies },
    { id: 'insights', label: 'Demand Insights', icon: BarChart3 },
  ];

  return (
    <main data-guc-futures-staff className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Executive Header */}
      <header className="gfs-header px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="gfs-eyebrow flex items-center gap-1.5">
              <ShieldCheck size={14} /> Administrator Governance · GUC Futures
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#2c201b] sm:text-3xl">
              GUC Futures Administration
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#5a4336]">
              Maintain official GUC Futures pathways, verified opportunities, controlled competency definitions, lifecycle verification, and privacy-safe demand aggregates. Expired listings automatically stop appearing in student matching.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="gfs-kpi px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#786050]">Published Pathways</p>
            <p className="mt-1 text-2xl font-bold text-[#2c201b]">
              {stats.publishedPathways} <span className="text-sm font-medium text-[#786050]">/ {stats.totalPathways}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-[#5a4336]">Guidance directions (non-degree)</p>
          </div>
          <div className="gfs-kpi px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#786050]">Verified Live Listings</p>
            <p className="mt-1 text-2xl font-bold text-[#506047]">
              {stats.activeVerifiedOpps} <span className="text-sm font-medium text-[#786050]">/ {stats.totalOpps}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-[#5a4336]">Eligible for student matching</p>
          </div>
          <button
            type="button"
            onClick={() => { setActiveTab('verification'); setDeskFilter('AWAITING'); }}
            className={`gfs-kpi px-4 py-3 text-left transition ${
              stats.awaitingCount > 0 ? 'border-[#cfa04e] bg-[#fdf3d9]/60 hover:bg-[#fdf3d9]' : 'hover:border-[#6d4432]'
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8a5a14]">Awaiting Verification</p>
            <p className="mt-1 text-2xl font-bold text-[#8a5a14]">{stats.awaitingCount}</p>
            <p className="mt-0.5 text-[11px] text-[#5a4336]">
              {stats.expiredCount > 0 ? `${stats.expiredCount} expired · action required` : 'Drafts, stale (>30d), or expiring'}
            </p>
          </button>
          <div className="gfs-kpi px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#786050]">Controlled Competencies</p>
            <p className="mt-1 text-2xl font-bold text-[#2c201b]">{stats.activeCompetencies}</p>
            <p className="mt-0.5 text-[11px] text-[#5a4336]">
              {stats.retiredCompetencies} retired (historical mappings preserved)
            </p>
          </div>
        </div>
      </header>

      {/* Workspace Navigation Tabs */}
      <nav aria-label="GUC Futures Administrator Sections" className="flex flex-wrap gap-1.5 rounded-xl border border-[#d8c7ae] bg-[#f5ebd9] p-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                isActive
                  ? 'bg-[#506047] text-[#fffdf7] shadow-sm'
                  : 'text-[#5a4336] hover:bg-[#fffaf0] hover:text-[#2c201b]'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? 'bg-[#fffdf7]/20 text-[#fffdf7]'
                      : tab.warn
                        ? 'bg-[#cfa04e] text-[#2c201b]'
                        : 'bg-[#eadbc2] text-[#5b3d2e]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Feedback Alerts */}
      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-[#d59a97] bg-[#fae9e7] px-4 py-3 text-sm font-medium text-[#8f3532]">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="shrink-0 opacity-75 hover:opacity-100"><X size={16} /></button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-[#9cb394] bg-[#ebf3e8] px-4 py-3 text-sm font-medium text-[#2d4527]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice" className="shrink-0 opacity-75 hover:opacity-100"><X size={16} /></button>
        </div>
      )}

      {/* ===================================================================
          TAB 1: VERIFICATION & LIFECYCLE DESK (Req 216)
         =================================================================== */}
      {activeTab === 'verification' && (
        <section className="gfs-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eadbc2] pb-4">
            <div>
              <p className="gfs-eyebrow">Requirement 216 · Verification &amp; Expiry Control</p>
              <h2 className="mt-1 text-xl font-bold text-[#2c201b]">Opportunity Verification Desk</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5a4336]">
                Review opportunities awaiting initial verification, expiring within 14 days, stale beyond 30 days, or expired. Re-verifying an expired listing requires extending its expiry date into the future.
              </p>
            </div>
            <button type="button" onClick={openNewOpportunity} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs">
              <Plus size={14} /> New Opportunity
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                ['AWAITING', `Awaiting verification (${stats.awaitingCount})`],
                ['EXPIRED', `Expired (${stats.expiredCount})`],
                ['DRAFT', `Drafts (${catalog.opportunities.filter((o) => o.status === 'DRAFT').length})`],
                ['VERIFIED', `Verified (${catalog.opportunities.filter((o) => o.verificationStatus === 'VERIFIED').length})`],
                ['ARCHIVED', `Archived (${catalog.opportunities.filter((o) => o.status === 'ARCHIVED').length})`],
                ['ALL', `All (${catalog.opportunities.length})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDeskFilter(key)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    deskFilter === key
                      ? 'border-[#3f523a] bg-[#506047] text-[#fffdf7]'
                      : 'border-[#d8c7ae] bg-[#fff8ea] text-[#5a4336] hover:border-[#6d4432]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative min-w-[230px]">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#786050]" />
              <input
                type="search"
                value={deskSearch}
                onChange={(e) => setDeskSearch(e.target.value)}
                placeholder="Search title, country, admin…"
                className="w-full py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <div className="mt-4 h-36 animate-pulse rounded-lg border border-[#d8c7ae] bg-[#fff8ea]" />
          ) : deskOpportunities.length === 0 ? (
            <div className="mt-5 rounded-lg border border-dashed border-[#c9b496] bg-[#fff8ea] px-6 py-10 text-center text-sm text-[#5a4336]">
              No opportunities match this verification filter.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {deskOpportunities.map((item) => (
                <article key={`verify-${item.id}`} className="rounded-lg border border-[#d8c7ae] bg-[#fffaf0] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#2c201b]">{item.title}</h3>
                        <StatusBadge status={item.verificationStatus} />
                        <span className="rounded bg-[#f5ebd9] px-2 py-0.5 text-[11px] font-semibold text-[#5b3d2e]">
                          {formatEnum(item.gucRelationship)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5a4336]">
                        {formatEnum(item.type)} · {[item.city, item.country].filter(Boolean).join(', ')}
                        {item.sourceUrl && (
                          <>
                            {' · '}
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#6d4432] underline underline-offset-2 hover:text-[#2c201b]"
                            >
                              Official source <ExternalLink size={11} />
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditOpportunity(item)}
                      className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                    >
                      <Pencil size={12} /> Edit record
                    </button>
                  </div>

                  {/* Verification Audit Metadata */}
                  <div className="mt-3 grid gap-2 rounded-md border border-[#eadbc2] bg-[#fffdf7] px-3.5 py-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#786050]">Last Verified</span>
                      <span className="font-semibold text-[#2c201b]">
                        {item.lastVerifiedAt ? formatDate(item.lastVerifiedAt) : 'Not yet verified'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#786050]">Responsible Admin</span>
                      <span className="font-semibold text-[#2c201b]">
                        {item.lastVerifiedByName ?? (item.createdByName ? `Created by ${item.createdByName}` : 'Unassigned')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#786050]">Application Deadline</span>
                      <span className="font-semibold text-[#2c201b]">{formatDate(item.applicationDeadline)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#786050]">Expiry Date</span>
                      <span className={`font-semibold ${item.isExpired ? 'text-[#8f3532]' : 'text-[#2c201b]'}`}>
                        {formatDate(item.expiresAt)}
                      </span>
                    </div>
                  </div>

                  {/* Explicit Queue Reasons */}
                  {item.verificationReasons?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.verificationReasons.map((reason) => (
                        <span
                          key={reason}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                            reason === 'EXPIRED'
                              ? 'bg-[#fae9e7] text-[#8f3532]'
                              : 'bg-[#fdf3d9] text-[#8a5a14]'
                          }`}
                        >
                          {reason === 'EXPIRED' ? <ShieldAlert size={11} /> : <Clock size={11} />}
                          {VERIFICATION_REASON_LABELS[reason] ?? formatEnum(reason)}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Lifecycle Controls */}
                  <div className="mt-3.5 flex flex-wrap items-end justify-between gap-3 border-t border-[#eadbc2] pt-3">
                    {item.status !== 'ARCHIVED' ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="text-[11px] font-semibold text-[#5a4336]">
                          Extend expiry {item.isExpired && <span className="text-[#8f3532]">*</span>}
                          <input
                            type="date"
                            aria-label={`Extend expiry for ${item.title}`}
                            value={extendDates[item.id] ?? ''}
                            onChange={(e) => setExtendDates((c) => ({ ...c, [item.id]: e.target.value }))}
                            className="mt-1 block px-2.5 py-1 text-xs"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#5a4336]">
                          Update deadline (optional)
                          <input
                            type="date"
                            aria-label={`Update deadline for ${item.title}`}
                            value={extendDeadlines[item.id] ?? ''}
                            onChange={(e) => setExtendDeadlines((c) => ({ ...c, [item.id]: e.target.value }))}
                            className="mt-1 block px-2.5 py-1 text-xs"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={submitting || (item.isExpired && !extendDates[item.id])}
                          onClick={() => reverify(item)}
                          className="gfs-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} />
                          {extendDates[item.id] || extendDeadlines[item.id] ? 'Extend & Verify' : 'Re-verify Today'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => changeStatus(item, 'opportunity', 'DRAFT')}
                        className="gfs-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      >
                        <RotateCcw size={13} /> Restore to Draft for Re-verification
                      </button>
                    )}

                    <div className="flex items-center gap-2">
                      {item.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => requestArchiveOpportunity(item)}
                          className="gfs-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                        >
                          <Archive size={12} /> Archive
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => requestRemoveOpportunity(item)}
                        className="gfs-btn-danger inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================
          TAB 2: PATHWAYS CATALOGUE (Req 199)
         =================================================================== */}
      {activeTab === 'pathways' && (
        <div className="space-y-5">
          {/* Governance boundary strip */}
          <div className="flex items-start gap-3 rounded-lg border border-[#d8c7ae] bg-[#f5ebd9] px-4 py-3 text-xs text-[#5a4336]">
            <Compass size={16} className="mt-0.5 shrink-0 text-[#6d4432]" />
            <p>
              <strong className="text-[#2c201b]">Governance rule (Req 199):</strong> Pathways define competencies, suggested experiences, and future routes across career, postgraduate, research, entrepreneurship, and intellectual-exploration directions. They are exploratory guidance frameworks and never act as official degree plans.
            </p>
          </div>

          {showPathwayForm && (
            <section className="gfs-panel-warm p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-[#d8c7ae] pb-3">
                <div>
                  <p className="gfs-eyebrow">{editingPathwayId ? 'Edit Pathway Definition' : 'Create Pathway Definition'}</p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#2c201b]">
                    {editingPathwayId ? `Editing “${pathway.title || 'Pathway'}”` : 'New GUC Futures Pathway'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowPathwayForm(false); setEditingPathwayId(null); setPathway(pathwayInitial); }}
                  className="gfs-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <X size={13} /> Cancel
                </button>
              </div>

              <form onSubmit={savePathway} className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="gfs-field-label">
                  Pathway Title *
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={pathway.title}
                    onChange={(e) => setPathway((c) => ({ ...c, title: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                    placeholder="e.g. Applied AI & Data Systems"
                  />
                </label>

                <label className="gfs-field-label">
                  Direction Category *
                  <select
                    value={pathway.category}
                    onChange={(e) => setPathway((c) => ({ ...c, category: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  >
                    {PATHWAY_CATEGORIES.map((value) => (
                      <option key={value} value={value}>{formatEnum(value)}</option>
                    ))}
                  </select>
                </label>

                <label className="gfs-field-label sm:col-span-2">
                  Official Summary *
                  <textarea
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={3}
                    value={pathway.summary}
                    onChange={(e) => setPathway((c) => ({ ...c, summary: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                    placeholder="Describe the scope, academic alignment, and purpose of this direction…"
                  />
                </label>

                <div className="sm:col-span-2">
                  <CompetencyMultiSelect
                    label="Controlled Competencies"
                    hint="Select active controlled terms. Historically retired terms remain preserved unless removed."
                    competencies={catalog.competencies}
                    selectedKeys={pathway.competencyKeys}
                    onChange={(keys) => setPathway((c) => ({ ...c, competencyKeys: keys }))}
                  />
                </div>

                <label className="gfs-field-label">
                  Suggested Experiences <span className="font-normal text-[#786050]">(comma-separated)</span>
                  <input
                    type="text"
                    value={pathway.suggestedExperiences}
                    onChange={(e) => setPathway((c) => ({ ...c, suggestedExperiences: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                    placeholder="e.g. SCAD summer internship, Faculty research assistantship"
                  />
                </label>

                <label className="gfs-field-label">
                  Future Routes <span className="font-normal text-[#786050]">(comma-separated)</span>
                  <input
                    type="text"
                    value={pathway.futureRoutes}
                    onChange={(e) => setPathway((c) => ({ ...c, futureRoutes: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                    placeholder="e.g. Data Engineer, M.Sc. in Machine Learning"
                  />
                </label>

                <label className="gfs-field-label">
                  Publication Status
                  <select
                    value={pathway.status}
                    onChange={(e) => setPathway((c) => ({ ...c, status: e.target.value }))}
                    className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  >
                    <option value="DRAFT">DRAFT (internal review)</option>
                    <option value="PUBLISHED">PUBLISHED (visible to students)</option>
                    {editingPathwayId && <option value="RETIRED">RETIRED (archived from catalogue)</option>}
                  </select>
                </label>

                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="gfs-btn-primary inline-flex items-center gap-2 px-5 py-2 text-sm disabled:opacity-60"
                  >
                    {submitting ? <LoaderCircle size={15} className="animate-spin" /> : null}
                    {editingPathwayId ? 'Save Pathway Changes' : 'Create Pathway'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="gfs-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eadbc2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#2c201b]">Pathways Registry ({filteredPathways.length})</h2>
                <p className="mt-0.5 text-xs text-[#5a4336]">Publish, edit, or retire institutional pathway frameworks.</p>
              </div>
              <button type="button" onClick={openNewPathway} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs">
                <Plus size={14} /> New Pathway
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#786050]" />
                <input
                  type="search"
                  value={pathwaySearch}
                  onChange={(e) => setPathwaySearch(e.target.value)}
                  placeholder="Search pathway title, summary, or competency…"
                  className="w-full py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={pathwayCategoryFilter}
                onChange={(e) => setPathwayCategoryFilter(e.target.value)}
                aria-label="Filter pathways by category"
                className="px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">All categories</option>
                {PATHWAY_CATEGORIES.map((cat) => <option key={cat} value={cat}>{formatEnum(cat)}</option>)}
              </select>
              <select
                value={pathwayStatusFilter}
                onChange={(e) => setPathwayStatusFilter(e.target.value)}
                aria-label="Filter pathways by status"
                className="px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">All statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="RETIRED">Retired</option>
              </select>
            </div>

            {loading ? (
              <div className="mt-4 h-36 animate-pulse rounded-lg border border-[#d8c7ae] bg-[#fff8ea]" />
            ) : filteredPathways.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-[#c9b496] bg-[#fff8ea] px-5 py-8 text-center text-sm text-[#5a4336]">
                No GUC Futures pathways match the current filters.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-[#d8c7ae]">
                <table className="gfs-table w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-4 py-2.5">Pathway</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Competencies</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPathways.map((item) => (
                      <tr key={item.id}>
                        <td className="max-w-sm px-4 py-3">
                          <p className="font-bold text-[#2c201b]">{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[#5a4336]">{item.summary}</p>
                          <p className="mt-1 text-[11px] text-[#786050]">
                            {(item.suggestedExperiences ?? []).length} suggested experience(s) · {(item.futureRoutes ?? []).length} future route(s)
                          </p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#5b3d2e]">{formatEnum(item.category)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(item.competencyKeys ?? []).length ? item.competencyKeys.map((key) => {
                              const def = competencyLabelByKey.get(key);
                              return (
                                <span
                                  key={key}
                                  title={def?.label ?? key}
                                  className={`gfs-mono rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    def?.retiredAt
                                      ? 'bg-[#fdf3d9] text-[#8a5a14]'
                                      : 'bg-[#e7f1ef] text-[#355b56]'
                                  }`}
                                >
                                  {key}
                                </span>
                              );
                            }) : <span className="text-[#786050]">None</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={item.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button type="button" onClick={() => startEditPathway(item)} className="gfs-btn-secondary px-2.5 py-1 text-[11px]">
                              Edit
                            </button>
                            {item.status !== 'PUBLISHED' && (
                              <button type="button" disabled={submitting} onClick={() => changeStatus(item, 'pathway', 'PUBLISHED')} className="gfs-btn-primary px-2.5 py-1 text-[11px]">
                                Publish
                              </button>
                            )}
                            {item.status !== 'RETIRED' && (
                              <button type="button" disabled={submitting} onClick={() => changeStatus(item, 'pathway', 'RETIRED')} className="gfs-btn-secondary px-2.5 py-1 text-[11px]">
                                Retire
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================
          TAB 3: OPPORTUNITIES CATALOGUE & SCAD IMPORT (Req 200)
         =================================================================== */}
      {activeTab === 'opportunities' && (
        <div className="space-y-5">
          {showOpportunityForm && (
            <section className="gfs-panel-warm p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-[#d8c7ae] pb-3">
                <div>
                  <p className="gfs-eyebrow">Requirement 200 · {editingOpportunityId ? 'Edit Opportunity Record' : 'Register Verified Opportunity'}</p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#2c201b]">
                    {editingOpportunityId ? `Editing “${opportunity.title || 'Opportunity'}”` : 'New GUC Futures Opportunity'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowOpportunityForm(false); setEditingOpportunityId(null); setOpportunity(opportunityInitial); }}
                  className="gfs-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <X size={13} /> Cancel
                </button>
              </div>

              <form onSubmit={saveOpportunity} className="mt-4 space-y-5">
                {/* Group 1: Core Identification & Source */}
                <fieldset className="grid gap-3.5 rounded-lg border border-[#d8c7ae] bg-[#fffdf7] p-4 sm:grid-cols-2">
                  <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6d4432]">
                    1 · Identification &amp; Official Provenance
                  </legend>
                  <label className="gfs-field-label">
                    Opportunity Title *
                    <input type="text" required minLength={3} maxLength={160} value={opportunity.title} onChange={(e) => setOpportunity((c) => ({ ...c, title: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Opportunity Type *
                    <select value={opportunity.type} onChange={(e) => setOpportunity((c) => ({ ...c, type: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      {OPPORTUNITY_TYPES.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
                    </select>
                  </label>
                  <label className="gfs-field-label">
                    Official Source Link (http/https) *
                    <input type="url" required value={opportunity.sourceUrl} onChange={(e) => setOpportunity((c) => ({ ...c, sourceUrl: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="https://…" />
                  </label>
                  <label className="gfs-field-label">
                    GUC Relationship *
                    <select value={opportunity.gucRelationship} onChange={(e) => setOpportunity((c) => ({ ...c, gucRelationship: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      {GUC_RELATIONSHIPS.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
                    </select>
                  </label>
                  <label className="gfs-field-label sm:col-span-2">
                    Summary *
                    <textarea required minLength={10} maxLength={1200} rows={3} value={opportunity.summary} onChange={(e) => setOpportunity((c) => ({ ...c, summary: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Verification / Publication Status
                    <select value={opportunity.status} onChange={(e) => setOpportunity((c) => ({ ...c, status: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      <option value="DRAFT">DRAFT (awaiting verification)</option>
                      <option value="PUBLISHED">PUBLISHED (verified)</option>
                      {editingOpportunityId && <option value="ARCHIVED">ARCHIVED</option>}
                    </select>
                  </label>
                  <label className="gfs-field-label">
                    SCAD / Catalogue Source Reference <span className="font-normal text-[#786050]">(optional)</span>
                    <input type="text" value={opportunity.scadSource} onChange={(e) => setOpportunity((c) => ({ ...c, scadSource: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. SCAD Summer Booklet 2026" />
                  </label>
                </fieldset>

                {/* Group 2: Location, Stage, Funding & Commitment */}
                <fieldset className="grid gap-3.5 rounded-lg border border-[#d8c7ae] bg-[#fffdf7] p-4 sm:grid-cols-3">
                  <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6d4432]">
                    2 · Destination, Format &amp; Timeline
                  </legend>
                  <label className="gfs-field-label">
                    Country (Egypt, Germany, approved) *
                    <input
                      type="text"
                      required
                      list="gfs-approved-countries"
                      value={opportunity.country}
                      onChange={(e) => setOpportunity((c) => ({ ...c, country: e.target.value }))}
                      className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                    />
                    <datalist id="gfs-approved-countries">
                      {APPROVED_COUNTRIES.map((country) => <option key={country} value={country} />)}
                    </datalist>
                  </label>
                  <label className="gfs-field-label">
                    City <span className="font-normal text-[#786050]">(optional)</span>
                    <input type="text" value={opportunity.city} onChange={(e) => setOpportunity((c) => ({ ...c, city: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. Cairo / Berlin" />
                  </label>
                  <label className="gfs-field-label">
                    Work Mode
                    <select value={opportunity.workMode} onChange={(e) => setOpportunity((c) => ({ ...c, workMode: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      <option value="">Unspecified</option>
                      <option value="ON_SITE">On site</option>
                      <option value="HYBRID">Hybrid</option>
                      <option value="REMOTE">Remote</option>
                      <option value="FLEXIBLE">Flexible</option>
                    </select>
                  </label>
                  <label className="gfs-field-label">
                    Academic Stage Suitability
                    <select value={opportunity.stage} onChange={(e) => setOpportunity((c) => ({ ...c, stage: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      <option value="ANY">Any stage</option>
                      <option value="DURING_STUDY">During undergraduate study</option>
                      <option value="FINAL_YEAR">Final year</option>
                      <option value="AFTER_GRADUATION">After graduation</option>
                    </select>
                  </label>
                  <label className="gfs-field-label">
                    Funding / Compensation
                    <select value={opportunity.fundingType} onChange={(e) => setOpportunity((c) => ({ ...c, fundingType: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal">
                      {FUNDING_TYPES.map((value) => <option key={value} value={value}>{formatEnum(value)}</option>)}
                    </select>
                  </label>
                  <label className="gfs-field-label">
                    Industries <span className="font-normal text-[#786050]">(comma-separated)</span>
                    <input type="text" value={opportunity.industries} onChange={(e) => setOpportunity((c) => ({ ...c, industries: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. AI, Embedded, FinTech" />
                  </label>
                  <label className="gfs-field-label">
                    Estimated Hours / Week
                    <input type="number" min="0" max="80" value={opportunity.estimatedWeeklyHours} onChange={(e) => setOpportunity((c) => ({ ...c, estimatedWeeklyHours: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Duration (Weeks)
                    <input type="number" min="1" max="52" value={opportunity.durationWeeks} onChange={(e) => setOpportunity((c) => ({ ...c, durationWeeks: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <div className="hidden sm:block" />
                  <label className="gfs-field-label">
                    Application Deadline
                    <input type="date" value={opportunity.applicationDeadline} onChange={(e) => setOpportunity((c) => ({ ...c, applicationDeadline: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Expiry Date <span className="font-normal text-[#786050]">(≥ deadline)</span>
                    <input type="date" value={opportunity.expiresAt} onChange={(e) => setOpportunity((c) => ({ ...c, expiresAt: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <div className="sm:col-span-3 border-t border-[#eadbc2] pt-3">
                    <p className="gfs-field-label mb-1.5">
                      Work-Integrated Learning Schedule <span className="font-normal text-[#786050]">(optional — enables Req 209 timetable clash warnings)</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap gap-1.5">
                        {SCHEDULE_DAYS.map(([dayNum, dayLabel]) => {
                          const active = (opportunity.scheduleDays ?? []).includes(dayNum);
                          return (
                            <button
                              key={dayNum}
                              type="button"
                              onClick={() => toggleOppListValue('scheduleDays', dayNum)}
                              className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                                active
                                  ? 'border-[#3f523a] bg-[#506047] text-[#fffdf7]'
                                  : 'border-[#d8c7ae] bg-[#fff8ea] text-[#5a4336]'
                              }`}
                            >
                              {dayLabel}
                            </button>
                          );
                        })}
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5a4336]">
                        From
                        <input type="time" value={opportunity.scheduleStartTime} onChange={(e) => setOpportunity((c) => ({ ...c, scheduleStartTime: e.target.value }))} className="px-2 py-1 text-xs font-normal" />
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5a4336]">
                        To
                        <input type="time" value={opportunity.scheduleEndTime} onChange={(e) => setOpportunity((c) => ({ ...c, scheduleEndTime: e.target.value }))} className="px-2 py-1 text-xs font-normal" />
                      </label>
                    </div>
                  </div>
                </fieldset>

                {/* Group 3: Eligibility, Languages & Linked Pathways */}
                <fieldset className="grid gap-3.5 rounded-lg border border-[#d8c7ae] bg-[#fffdf7] p-4 sm:grid-cols-3">
                  <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#6d4432]">
                    3 · Eligibility Criteria, Languages &amp; Pathway Links
                  </legend>
                  <label className="gfs-field-label">
                    Minimum Semester
                    <input type="number" min="1" value={opportunity.minimumSemester} onChange={(e) => setOpportunity((c) => ({ ...c, minimumSemester: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Maximum Semester
                    <input type="number" min="1" value={opportunity.maximumSemester} onChange={(e) => setOpportunity((c) => ({ ...c, maximumSemester: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label">
                    Minimum GPA (0–4)
                    <input type="number" min="0" max="4" step="0.1" value={opportunity.minimumGpa} onChange={(e) => setOpportunity((c) => ({ ...c, minimumGpa: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="gfs-field-label sm:col-span-2">
                    Eligible Faculties / Majors <span className="font-normal text-[#786050]">(comma-separated)</span>
                    <input type="text" value={opportunity.eligibleMajors} onChange={(e) => setOpportunity((c) => ({ ...c, eligibleMajors: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. CS, MET, IET, BI" />
                  </label>
                  <label className="gfs-field-label">
                    Language Expectations
                    <input type="text" value={opportunity.languageRequirement} onChange={(e) => setOpportunity((c) => ({ ...c, languageRequirement: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. English B2 / German A2" />
                  </label>

                  <div className="sm:col-span-3">
                    <span className="gfs-field-label">Eligible Student Types</span>
                    <div className="mt-1.5 flex flex-wrap gap-4 text-xs font-semibold text-[#2c201b]">
                      {['NORMAL', 'ADVISING'].map((st) => (
                        <label key={st} className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={(opportunity.studentTypes ?? []).includes(st)}
                            onChange={() => toggleOppListValue('studentTypes', st)}
                          />
                          {st === 'NORMAL' ? 'Normal Student' : 'Advising Student'}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <CompetencyMultiSelect
                      label="Required Controlled Competencies"
                      hint="Used for transparent eligibility and match explanations."
                      competencies={catalog.competencies}
                      selectedKeys={opportunity.requiredCompetencyKeys}
                      onChange={(keys) => setOpportunity((c) => ({ ...c, requiredCompetencyKeys: keys }))}
                    />
                  </div>

                  <label className="gfs-field-label sm:col-span-3">
                    Entry Expectations <span className="font-normal text-[#786050]">(for Master’s, PhD, Scholarship, Exchange, Research)</span>
                    <input type="text" value={opportunity.entryExpectations} onChange={(e) => setOpportunity((c) => ({ ...c, entryExpectations: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. Research proposal, academic references, and official transcript" />
                  </label>

                  <label className="gfs-field-label sm:col-span-3">
                    External Application Instructions <span className="font-normal text-[#786050]">(optional — platform links outward only)</span>
                    <textarea rows={2} value={opportunity.applicationInstructions} onChange={(e) => setOpportunity((c) => ({ ...c, applicationInstructions: e.target.value }))} className="mt-1.5 w-full px-3 py-2 text-sm font-normal" placeholder="e.g. Submit CV and transcript directly through the partner portal before the deadline." />
                  </label>

                  {catalog.pathways.length > 0 && (
                    <div className="sm:col-span-3">
                      <span className="gfs-field-label">Linked GUC Futures Pathways</span>
                      <div className="mt-1.5 flex flex-wrap gap-2 text-xs">
                        {catalog.pathways.filter((p) => p.status !== 'RETIRED' || (opportunity.pathwayIds ?? []).includes(p.id)).map((p) => {
                          const checked = (opportunity.pathwayIds ?? []).includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition ${
                                checked
                                  ? 'border-[#3f523a] bg-[#ebf3e8] text-[#2d4527]'
                                  : 'border-[#d8c7ae] bg-[#fff8ea] text-[#5a4336]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleOppListValue('pathwayIds', p.id)}
                              />
                              {p.title}
                              {p.status === 'RETIRED' && <span className="text-[10px] text-[#8a5a14]">(Retired)</span>}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </fieldset>

                {editingOpportunityId && editingOpportunityOriginalStatus === 'PUBLISHED' && opportunity.status === 'PUBLISHED' && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-[#cfa04e] bg-[#fdf3d9] px-4 py-3 text-xs text-[#2c201b]">
                    <input
                      type="checkbox"
                      checked={opportunity.reverifyOnSave}
                      onChange={(e) => setOpportunity((c) => ({ ...c, reverifyOnSave: e.target.checked }))}
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Stamp as freshly verified today:</strong> Check this only if you actively re-verified the external link, deadline, and eligibility details. Leaving it unchecked preserves the original verification timestamp during routine edits.
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => { setShowOpportunityForm(false); setEditingOpportunityId(null); setOpportunity(opportunityInitial); }}
                    className="gfs-btn-secondary px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="gfs-btn-primary inline-flex items-center gap-2 px-5 py-2 text-xs disabled:opacity-60"
                  >
                    {submitting ? <LoaderCircle size={14} className="animate-spin" /> : null}
                    {editingOpportunityId ? 'Save Opportunity Changes' : 'Create Opportunity'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Opportunities Registry Table */}
          <section className="gfs-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eadbc2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#2c201b]">Opportunities Registry ({filteredOpportunities.length})</h2>
                <p className="mt-0.5 text-xs text-[#5a4336]">GUC-owned, faculty-sponsored, GUC-partner, and officially verified opportunities.</p>
              </div>
              <button type="button" onClick={openNewOpportunity} className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs">
                <Plus size={14} /> New Opportunity
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#786050]" />
                <input
                  type="search"
                  value={oppSearch}
                  onChange={(e) => setOppSearch(e.target.value)}
                  placeholder="Search title, destination, major, relationship…"
                  className="w-full py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <select value={oppTypeFilter} onChange={(e) => setOppTypeFilter(e.target.value)} aria-label="Filter opportunities by type" className="px-3 py-1.5 text-xs font-semibold">
                <option value="ALL">All types</option>
                {OPPORTUNITY_TYPES.map((t) => <option key={t} value={t}>{formatEnum(t)}</option>)}
              </select>
              <select value={oppStatusFilter} onChange={(e) => setOppStatusFilter(e.target.value)} aria-label="Filter opportunities by status" className="px-3 py-1.5 text-xs font-semibold">
                <option value="ALL">All statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            {loading ? (
              <div className="mt-4 h-36 animate-pulse rounded-lg border border-[#d8c7ae] bg-[#fff8ea]" />
            ) : filteredOpportunities.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-[#c9b496] bg-[#fff8ea] px-5 py-8 text-center text-sm text-[#5a4336]">
                No opportunities match the current filters.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-[#d8c7ae]">
                <table className="gfs-table w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-4 py-2.5">Opportunity</th>
                      <th className="px-4 py-2.5">Destination &amp; Stage</th>
                      <th className="px-4 py-2.5">Deadlines</th>
                      <th className="px-4 py-2.5">Verification</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOpportunities.map((item) => (
                      <tr key={item.id}>
                        <td className="max-w-xs px-4 py-3">
                          <p className="font-bold text-[#2c201b]">{item.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#5a4336]">
                            {formatEnum(item.type)} · {formatEnum(item.gucRelationship)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[#2c201b]">
                          <p className="font-semibold">{[item.city, item.country].filter(Boolean).join(', ')}</p>
                          <p className="text-[11px] text-[#786050]">{formatEnum(item.stage)}{item.estimatedWeeklyHours ? ` · ${item.estimatedWeeklyHours}h/wk` : ''}</p>
                        </td>
                        <td className="px-4 py-3 text-[#5a4336]">
                          <p>Due: <strong className="text-[#2c201b]">{formatDate(item.applicationDeadline)}</strong></p>
                          <p>Exp: <strong className={item.isExpired ? 'text-[#8f3532]' : 'text-[#2c201b]'}>{formatDate(item.expiresAt)}</strong></p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={item.verificationStatus} />
                          <p className="mt-1 text-[10px] text-[#786050]">
                            {item.lastVerifiedAt ? `${formatDate(item.lastVerifiedAt)}${item.lastVerifiedByName ? ` · ${item.lastVerifiedByName}` : ''}` : 'Not verified'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button type="button" onClick={() => startEditOpportunity(item)} className="gfs-btn-secondary px-2.5 py-1 text-[11px]">Edit</button>
                            {item.status !== 'ARCHIVED' && (
                              <button type="button" disabled={submitting} onClick={() => requestArchiveOpportunity(item)} className="gfs-btn-secondary px-2.5 py-1 text-[11px]">Archive</button>
                            )}
                            <button type="button" disabled={submitting} onClick={() => requestRemoveOpportunity(item)} className="gfs-btn-danger px-2.5 py-1 text-[11px]">Remove</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <AdminScadBookletImporter pathways={catalog.pathways} onImported={load} />
        </div>
      )}

      {/* ===================================================================
          TAB 4: CONTROLLED COMPETENCIES (Req 214)
         =================================================================== */}
      {activeTab === 'competencies' && (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-[#d8c7ae] bg-[#f5ebd9] px-4 py-3 text-xs text-[#5a4336]">
            <Layers size={16} className="mt-0.5 shrink-0 text-[#6d4432]" />
            <p>
              <strong className="text-[#2c201b]">Preservation rule (Req 214):</strong> Controlled competencies use immutable stable keys. Retiring a competency blocks new linkages while preserving all existing pathway references, course &amp; milestone mappings, and student evidence.
            </p>
          </div>

          <section className="gfs-panel-warm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-[#d8c7ae] pb-3">
              <div>
                <p className="gfs-eyebrow">{editingCompetencyKey ? 'Update Competency Definition' : 'Define Controlled Competency'}</p>
                <h2 className="mt-0.5 text-lg font-bold text-[#2c201b]">
                  {editingCompetencyKey ? `Editing ${editingCompetencyKey}` : 'Create Controlled Competency'}
                </h2>
              </div>
              {editingCompetencyKey && (
                <button
                  type="button"
                  onClick={() => { setEditingCompetencyKey(null); setCompetency(competencyInitial); }}
                  className="gfs-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <X size={13} /> Cancel edit
                </button>
              )}
            </div>

            <form onSubmit={saveCompetency} className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <label className="gfs-field-label">
                Stable Key * {editingCompetencyKey && <span className="font-normal text-[#786050]">(locked on edit)</span>}
                <input
                  type="text"
                  required
                  disabled={Boolean(editingCompetencyKey)}
                  value={competency.key}
                  onChange={(e) => setCompetency((c) => ({ ...c, key: e.target.value.toUpperCase() }))}
                  className="gfs-mono mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  placeholder="DATA_ANALYSIS"
                />
              </label>
              <label className="gfs-field-label">
                Display Label *
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={competency.label}
                  onChange={(e) => setCompetency((c) => ({ ...c, label: e.target.value }))}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  placeholder="Data Analysis"
                />
              </label>
              <label className="gfs-field-label">
                Category *
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={competency.category}
                  onChange={(e) => setCompetency((c) => ({ ...c, category: e.target.value }))}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  placeholder="Technical / Research / Career Readiness"
                />
              </label>
              <label className="gfs-field-label">
                Definition Description * <span className="font-normal text-[#786050]">(min 5 chars)</span>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={500}
                  value={competency.description}
                  onChange={(e) => setCompetency((c) => ({ ...c, description: e.target.value }))}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
                  placeholder="Ability to model, clean, and interpret quantitative datasets."
                />
              </label>
              <div className="flex justify-end sm:col-span-2">
                <button type="submit" disabled={submitting} className="gfs-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs disabled:opacity-60">
                  {submitting ? <LoaderCircle size={14} className="animate-spin" /> : null}
                  {editingCompetencyKey ? 'Update Definition' : 'Create Competency'}
                </button>
              </div>
            </form>
          </section>

          <section className="gfs-panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eadbc2] pb-4">
              <h2 className="text-lg font-bold text-[#2c201b]">Competency Dictionary ({filteredCompetencies.length})</h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px]">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#786050]" />
                  <input
                    type="search"
                    value={compSearch}
                    onChange={(e) => setCompSearch(e.target.value)}
                    placeholder="Search key, label, category…"
                    className="w-full py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
                {['ACTIVE', 'RETIRED', 'ALL'].map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setCompFilter(filter)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                      compFilter === filter
                        ? 'border-[#3f523a] bg-[#506047] text-[#fffdf7]'
                        : 'border-[#d8c7ae] bg-[#fff8ea] text-[#5a4336]'
                    }`}
                  >
                    {filter[0] + filter.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            {filteredCompetencies.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-[#c9b496] bg-[#fff8ea] px-5 py-8 text-center text-sm text-[#5a4336]">
                No controlled competencies match this filter.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-[#d8c7ae]">
                <table className="gfs-table w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-4 py-2.5">Stable Key</th>
                      <th className="px-4 py-2.5">Label &amp; Description</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Catalogue Usage</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCompetencies.map((item) => {
                      const u = item.usage ?? { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 };
                      return (
                        <tr key={item.key}>
                          <td className="gfs-mono px-4 py-3 font-bold text-[#355b56]">{item.key}</td>
                          <td className="max-w-sm px-4 py-3">
                            <p className="font-bold text-[#2c201b]">{item.label}</p>
                            <p className="mt-0.5 text-[#5a4336]">{item.description}</p>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#5b3d2e]">{item.category}</td>
                          <td className="px-4 py-3 text-[11px] text-[#5a4336]">
                            {u.pathwayCount}P · {u.opportunityCount}O · {u.courseMappingCount}C · {u.milestoneMappingCount}M
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={item.retiredAt ? 'RETIRED' : 'ACTIVE'} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCompetencyKey(item.key);
                                  setCompetency({
                                    key: item.key,
                                    label: item.label,
                                    description: item.description,
                                    category: item.category,
                                  });
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="gfs-btn-secondary px-2.5 py-1 text-[11px]"
                              >
                                Edit
                              </button>
                              {item.retiredAt ? (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => reactivateCompetency(item)}
                                  className="gfs-btn-primary px-2.5 py-1 text-[11px]"
                                >
                                  Reactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => requestRetireCompetency(item)}
                                  className="gfs-btn-danger px-2.5 py-1 text-[11px]"
                                >
                                  Retire
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================
          TAB 5: PRIVACY-SAFE ANONYMIZED DEMAND INSIGHTS (Req 213)
         =================================================================== */}
      {activeTab === 'insights' && (
        <section className="gfs-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eadbc2] pb-4">
            <div>
              <p className="gfs-eyebrow flex items-center gap-1.5">
                <Lock size={13} /> Requirement 213 · Privacy-Safe Demand Aggregation (k ≥ {insights.minimumDistinctStudents ?? 5})
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#2c201b]">Anonymized Pathway &amp; Opportunity Demand</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5a4336]">
                Only aggregates contributed by at least <strong>{insights.minimumDistinctStudents ?? 5} distinct students</strong> are disclosed. Below-threshold items are strictly suppressed on the server. No student drill-down, identities, grades, or private preference details are accessible.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {/* Pathway Demand */}
            <div className="rounded-lg border border-[#d8c7ae] bg-[#fffaf0] p-4">
              <div className="flex items-center justify-between border-b border-[#eadbc2] pb-2.5">
                <h3 className="text-sm font-bold text-[#2c201b]">Pathway Demand</h3>
                <span className="rounded bg-[#ebf3e8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2d4527]">
                  Threshold ≥ 5 students
                </span>
              </div>
              {safePathwayInsights.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#786050]">
                  No pathway currently meets the five-student privacy aggregation threshold.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {safePathwayInsights.map((item) => {
                    const widthPct = Math.max(12, Math.round((item.studentCount / maxPathwayCount) * 100));
                    return (
                      <li key={item.pathway} className="rounded-md border border-[#eadbc2] bg-[#fffdf7] px-3.5 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#2c201b]">{item.pathway}</p>
                            {item.category && <p className="text-[11px] font-semibold text-[#786050]">{formatEnum(item.category)}</p>}
                          </div>
                          <span className="text-sm font-bold text-[#506047]">{item.studentCount} students</span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#f5ebd9]">
                          <div className="h-full rounded-full bg-[#506047]" style={{ width: `${widthPct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Opportunity Demand */}
            <div className="rounded-lg border border-[#d8c7ae] bg-[#fffaf0] p-4">
              <div className="flex items-center justify-between border-b border-[#eadbc2] pb-2.5">
                <h3 className="text-sm font-bold text-[#2c201b]">Opportunity Demand</h3>
                <span className="rounded bg-[#ebf3e8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2d4527]">
                  Threshold ≥ 5 students
                </span>
              </div>
              {safeOpportunityInsights.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#786050]">
                  No opportunity currently meets the five-student privacy aggregation threshold.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {safeOpportunityInsights.map((item) => {
                    const widthPct = Math.max(12, Math.round((item.studentCount / maxOppCount) * 100));
                    return (
                      <li key={item.opportunity} className="rounded-md border border-[#eadbc2] bg-[#fffdf7] px-3.5 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#2c201b]">{item.opportunity}</p>
                            <p className="text-[11px] font-semibold text-[#786050]">
                              {[item.type ? formatEnum(item.type) : null, item.country].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-[#6d4432]">{item.studentCount} students</span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#f5ebd9]">
                          <div className="h-full rounded-full bg-[#6d4432]" style={{ width: `${widthPct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Destructive / Lifecycle Confirmation Modal */}
      <StaffConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        consequences={confirmState?.consequences ?? []}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        tone={confirmState?.tone ?? 'danger'}
        busy={submitting}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </main>
  );
}
