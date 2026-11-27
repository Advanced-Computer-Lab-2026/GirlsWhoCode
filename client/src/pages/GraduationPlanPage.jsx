import AcademicTermSelect from '@/components/ui/AcademicTermSelect.jsx';
import { StudentBreadcrumbs } from '@/features/advising-directory/StudentBreadcrumbs.jsx';
import CoordinatorDecisionForm from '@/features/student-management/CoordinatorDecisionForm.jsx';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import PaginatedRows from '@/components/advising/PaginatedRows.jsx';
import DirectorySearch from '@/components/advising/DirectorySearch.jsx';
import DirectoryFilters from '@/components/advising/DirectoryFilters.jsx';
import DirectorySort from '@/components/advising/DirectorySort.jsx';
import useViewportPageSize, { getEstimatedViewportPageSize } from '@/features/shared/useViewportPageSize.js';
import { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation, useOutletContext } from 'react-router-dom';
import {
    ArrowLeft,
    GraduationCap,
    Save,
    Trash2,
    CheckCircle2,
    AlertTriangle,
    RefreshCw,
    Lock,
    EyeOff,
    Check,
    Wand2,
    RotateCcw,
    Search,
    BookOpen,
    Calendar,
    LayoutList,
    Clock,
    FileCheck2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
    getGraduationPlan,
    decideSubmittedGraduationPlan,
    saveGraduationPlan,
    deleteGraduationPlan,
} from '../api/graduationPlan.js';
import { CreditUtilization } from '@/features/student-management/advisingWorkspacePresentation.jsx';
import { countWithNoun } from '@/features/advising-directory/presentation.js';
import { DirectoryResultsSkeleton } from '@/features/advising-directory/DirectorySkeletons.jsx';
import { requestExitExam } from '../api/exitExam.js';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

const GRADUATION_PLAN_STEPS = [
  {
    label: "Review Requirements",
    description: "Understand remaining courses",
  },
  {
    label: "Build Plan",
    description: "Assign courses to semesters",
  },
  {
    label: "Validate Plan",
    description: "Check academic rules",
  },
  {
    label: "Review & Submit",
    description: "Confirm graduation plan",
  },
  {
    label: "Track Status",
    description: "Follow Coordinator review",
  },
];

const EMPTY_LIST = [];
const graduationOverviewColumns = [
    { key: 'courseCode', label: 'Course Code' },
    { key: 'name', label: 'Course Name' },
    { key: 'creditHours', label: 'Credits' },
];

export function GraduationPlanPage({ inStudentWorkspace = false }) {
    const { studentId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const isCoordinator = location.pathname.startsWith('/coordinator/');
    const workspace = useOutletContext();
    const refined = inStudentWorkspace && Boolean(workspace?.coordinatorAdvising);

    const handleBack = () => {
        if (location.state?.from) {
            navigate(location.state.from);
        } else if (window.history.length > 1) {
            navigate(-1);
        } else if (location.pathname.startsWith('/coordinator')) {
            navigate('/coordinator/graduation-plans');
        } else {
            navigate(`/advisor/students/${encodeURIComponent(studentId)}`);
        }
    };

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState(null);
    const [context, setContext] = useState(null);
    const [retry, setRetry] = useState(0);
    const [extraTerms, setExtraTerms] = useState(0);

    // Local draft assignments: array of { courseId, targetAcademicTermId, fulfillmentType, exitExamRequestId }
    const [assignments, setAssignments] = useState([]);
    const [activePlanningStep, setActivePlanningStep] = useState(0);
    const [searchTerm, setSearchTerm] = useState('');
    const [courseFilter, setCourseFilter] = useState('ALL');
const [semesterFilter, setSemesterFilter] = useState('ALL');
const [courseSort, setCourseSort] = useState('DEFAULT');
    const [selectedAcademicTerm, setSelectedAcademicTerm] = useState('');
    const [showAcademicIssues, setShowAcademicIssues] = useState(false);
    const [showFullPlan, setShowFullPlan] = useState(false);
    const [showApprovalDetails, setShowApprovalDetails] = useState(false);
    const [expandedOverviewTerms, setExpandedOverviewTerms] = useState([]);
    const [showEmptyOverviewTerms, setShowEmptyOverviewTerms] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

    useEffect(() => {
        if (!studentId) return;
        const controller = new AbortController();
        setLoading(true);
        setError(null);

        getGraduationPlan(studentId, { signal: controller.signal })
            .then((res) => {
                if (controller.signal.aborted) return;
                const data = res?.data ?? res;
                setContext(data);
                setExtraTerms(0);

                if (data?.plan && Array.isArray(data.plan.courseAssignments)) {
                    setAssignments(
                        data.plan.courseAssignments.map((a) => ({
                            courseId: String(a.courseId?._id || a.courseId),
                            targetAcademicTermId: a.targetAcademicTermId
                                ? String(a.targetAcademicTermId?._id || a.targetAcademicTermId)
                                : null,
                            fulfillmentType: a.fulfillmentType || 'COURSE',
                            exitExamRequestId: a.exitExamRequestId
                                ? String(a.exitExamRequestId?._id || a.exitExamRequestId)
                                : null,
                        }))
                    );
                } else {
                    setAssignments([]);
                }
                setLoading(false);
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setError(err.response?.data?.error?.message || 'Failed to load graduation plan details.');
                setLoading(false);
            });

        return () => controller.abort();
    }, [studentId, retry]);

    // Student & Context
    const student = context?.student;
    const defaultAllowance = context?.allowance || 24;
    const remainingCourses = context?.remainingCourses || EMPTY_LIST;
    const allTerms = context?.upcomingTerms || EMPTY_LIST;
    const currentSemesterRecord = context?.currentSemesterRecord;
    const currentScheduleIsProcessed = currentSemesterRecord?.scheduleState === 'PROCESSED';
    const currentScheduleCredits = useMemo(
        () => (currentSemesterRecord?.courses || []).reduce(
            (total, course) => total + (Number(course?.creditHours) || 0),
            0
        ),
        [currentSemesterRecord]
    );
    const { upcomingTerms, hasMoreTerms } = useMemo(() => {
        const savedIds = new Set((context?.plan?.courseAssignments || []).map((a) => String(a.targetAcademicTermId?._id || a.targetAcademicTermId)));
        const baseSemester = Math.max(10, Number(student?.currentSemester) || 10);
        const baseEnd = allTerms.reduce((last, term, index) =>
            (term.planningSemester != null && term.planningSemester <= baseSemester) || savedIds.has(String(term._id)) ? index : last, -1);
        return {
            upcomingTerms: allTerms.slice(0, baseEnd + 1 + extraTerms).filter((term) => !term.isPast || savedIds.has(String(term._id))),
            hasMoreTerms: baseEnd + 1 + extraTerms < allTerms.length,
        };
    }, [allTerms, context?.plan?.courseAssignments, student?.currentSemester, extraTerms]);
    const editableTerms = useMemo(() => upcomingTerms.filter((term) => !term.isLocked), [upcomingTerms]);
    const approvedExitExams = context?.approvedExitExams || EMPTY_LIST;
    const completedCourseKeys = useMemo(
    () => new Set(context?.completedCourseKeys || []),
    [context]
);

const advisorWorkspace =
    !inStudentWorkspace &&
    location.pathname.startsWith('/advisor/');
    const remainingCountLabel = refined ? countWithNoun(remainingCourses.length, 'course') : `${remainingCourses.length} courses`;
    const existingPlan = context?.plan;
   const isPlanAccepted =
  existingPlan?.coordinatorDecision === 'ACCEPTED';

const isPlanSubmitted =
  existingPlan?.status === 'SUBMITTED' ||
  isPlanAccepted;

const graduationCurrentStep = isPlanSubmitted ? 4 : 0;

const graduationCompletedSteps = isPlanAccepted
  ? [0, 1, 2, 3, 4]
  : isPlanSubmitted
    ? [0, 1, 2, 3]
    : [];

    const remainingById = useMemo(
        () => new Map(remainingCourses.map((c) => [String(c._id), c])),
        [remainingCourses]
    );

    const termsById = useMemo(
        () => new Map(allTerms.map((t) => [String(t._id), t])),
        [allTerms]
    );

    const lockedAssignments = useMemo(() => assignments.filter((a) => a.fulfillmentType !== 'APPROVED_EXIT_EXAM'
        && (!termsById.has(String(a.targetAcademicTermId)) || termsById.get(String(a.targetAcademicTermId)).isLocked)), [assignments, termsById]);
    const lockedCourseIds = useMemo(() => new Set(lockedAssignments.filter((a) => !termsById.get(String(a.targetAcademicTermId))?.isPast)
        .map((a) => String(a.courseId))), [lockedAssignments, termsById]);

    const approvedExitExamCourseMap = useMemo(() => {
        const map = new Map();
        for (const e of approvedExitExams) {
            const rawId = e.courseId?._id || e.courseId;
            const code = e.courseCode || e.courseId?.courseCode;
            if (rawId) map.set(String(rawId), e);
            if (code) map.set(String(code), e);
        }
        return map;
    }, [approvedExitExams]);

    const exitExamRequests = context?.exitExamRequests || EMPTY_LIST;
    const exitExamRequestByCourseId = useMemo(() => {
        const map = new Map();
        for (const r of exitExamRequests) {
            const rawId = r.courseId?._id || r.courseId;
            const code = r.courseCode || r.courseId?.courseCode;
            if (rawId) map.set(String(rawId), r);
            if (code) map.set(String(code), r);
        }
        return map;
    }, [exitExamRequests]);

    const exitExamEligibility = context?.exitExamEligibility;
    const canRequestExitExam = (course) => exitExamEligibility?.canRequest === true
        && String(exitExamEligibility.eligibleCourseId) === String(course?._id);

    const [exitExamModalCourse, setExitExamModalCourse] = useState(null);
    const [exitExamReason, setExitExamReason] = useState('');
    const [exitExamSubmitting, setExitExamSubmitting] = useState(false);
    const [exitExamError, setExitExamError] = useState(null);

    const handleOpenExitExamModal = (course) => {
        if (!canRequestExitExam(course)) return;
        setExitExamModalCourse(course);
        setExitExamReason('');
        setExitExamError(null);
    };

    const handleSubmitExitExam = async () => {
        if (!exitExamModalCourse) return;
        if (!canRequestExitExam(exitExamModalCourse)) {
            setExitExamError(exitExamEligibility?.reason || 'Refresh the page to check exit-exam eligibility.');
            return;
        }
        if (!exitExamReason.trim()) {
            setExitExamError('A justification reason is required.');
            return;
        }

        try {
            setExitExamSubmitting(true);
            setExitExamError(null);
            const res = await requestExitExam(studentId, {
                courseId: exitExamModalCourse._id,
                reason: exitExamReason.trim(),
            });

            const newReq = res.data || res;
            const normalizedReq = {
                ...newReq,
                courseId: String(newReq.courseId?._id || newReq.courseId || exitExamModalCourse._id),
                courseCode: newReq.courseCode || newReq.courseId?.courseCode || exitExamModalCourse.courseCode,
                status: newReq.status || 'PENDING',
            };

            setContext((prev) => ({
                ...prev,
                exitExamRequests: [
                    normalizedReq,
                    ...(prev?.exitExamRequests || []).filter(
                        (existing) =>
                            String(existing.courseId?._id || existing.courseId) !== String(exitExamModalCourse._id) &&
                            existing.courseCode !== exitExamModalCourse.courseCode
                    ),
                ],
            }));

            setFeedback({
                type: 'success',
                message: `Exit-exam request for ${exitExamModalCourse.courseCode} submitted and is awaiting Coordinator review.`,
            });
            setExitExamModalCourse(null);
        } catch (err) {
            setExitExamError(err.response?.data?.error?.message || 'Failed to submit exit-exam request.');
        } finally {
            setExitExamSubmitting(false);
        }
    };

    const isSubmitted = existingPlan?.status && existingPlan.status !== 'DRAFT';
    const displayTerms = isSubmitted ? upcomingTerms : editableTerms;
    const activeDisplayTermId = displayTerms.some((term) => String(term._id) === selectedAcademicTerm)
        ? selectedAcademicTerm : String(displayTerms[0]?._id || '');
    const [coursePageSize, setCoursePageSize] = useState(() => getEstimatedViewportPageSize(68));
    const resetCoursePage = useCallback(() => {}, []);
    useViewportPageSize({ enabled: advisorWorkspace, pageSize: coursePageSize,
        setPageSize: setCoursePageSize, setPage: resetCoursePage, estimatedRowHeight: advisorWorkspace ? 68 : undefined });
    const directoryState = { searchInput: searchTerm, criteria: {
        courseFilter: courseFilter === 'ALL' ? '' : courseFilter,
        semesterFilter: semesterFilter === 'ALL' ? '' : semesterFilter,
    }};
    const dispatchCourseDirectory = (action) => {
        if (action.type === 'searchEdited') setSearchTerm(action.value);
        if (action.type === 'filtersApplied') {
            setCourseFilter(action.filters.courseFilter || 'ALL');
            setSemesterFilter(action.filters.semesterFilter || 'ALL');
        }
        if (action.type === 'criteriaCleared') {
            setCourseFilter('ALL');
            setSemesterFilter('ALL');
        }
    };

    // Assignments map: courseId -> assignment
    const assignmentByCourseId = useMemo(() => {
        const map = new Map();
        for (const a of assignments) {
            if ((advisorWorkspace && isSubmitted) || !termsById.get(String(a.targetAcademicTermId))?.isPast) map.set(String(a.courseId), a);
        }
        return map;
    }, [assignments, termsById, advisorWorkspace, isSubmitted]);

    // Live statistics per upcoming term
    const termStats = useMemo(() => {
        const stats = new Map();
        for (const term of upcomingTerms) {
            const isSummer = term.season === 'SUMMER';
            const limit = isSummer ? 10 : (term.allowance || defaultAllowance);
            stats.set(String(term._id), {
                totalCredits: 0,
                courseCount: 0,
                limit,
                exceedsLimit: false,
                isSummer,
            });
        }

        for (const a of assignments) {
            if (a.fulfillmentType === 'COURSE' && a.targetAcademicTermId) {
                const termStat = stats.get(String(a.targetAcademicTermId));
                const course = remainingById.get(String(a.courseId));
                if (termStat && course) {
                    termStat.totalCredits += course.creditHours || 0;
                    termStat.courseCount += 1;
                    if (termStat.totalCredits > termStat.limit) {
                        termStat.exceedsLimit = true;
                    }
                }
            }
        }

        return stats;
    }, [upcomingTerms, assignments, remainingById, defaultAllowance]);

    // Live validation warnings
    const validationWarnings = useMemo(() => {
        const warnings = [];
        const courseTermChrono = new Map();

        for (const a of assignments) {
            if (a.fulfillmentType === 'COURSE' && a.targetAcademicTermId) {
                const term = termsById.get(String(a.targetAcademicTermId));
                const course = remainingById.get(String(a.courseId));
                if (term && course) {
                    courseTermChrono.set(String(course._id), term.chronoKey);
                    courseTermChrono.set(course.courseCode, term.chronoKey);

                    // Season mismatch check
                    if (course.offeringSeasons?.length && !course.offeringSeasons.includes(term.season)) {
                        warnings.push(
                            `${course.courseCode} is offered in [${course.offeringSeasons.join(', ')}], but placed in ${term.academicYear} ${term.season}.`
                        );
                    }
                }
            }
        }

        // Prerequisite ordering check
        for (const a of assignments) {
            if (a.fulfillmentType !== 'COURSE') continue;
            const course = remainingById.get(String(a.courseId));
            if (!course) continue;

            const courseChrono = courseTermChrono.get(String(course._id));
            if (courseChrono === undefined) continue;

            for (const p of course.prerequisites || []) {
                const prereqChrono = courseTermChrono.get(String(p._id)) ?? courseTermChrono.get(p.courseCode);
                if (prereqChrono !== undefined && prereqChrono >= courseChrono) {
                    warnings.push(
                        `${course.courseCode} is placed in the same term or before its prerequisite ${p.courseCode}.`
                    );
                }
            }
        }

        // Credit limit check
        for (const term of upcomingTerms) {
            const stat = termStats.get(String(term._id));
            if (stat?.exceedsLimit) {
                warnings.push(
                    `${term.academicYear} · ${term.season} has ${stat.totalCredits} Cr., exceeding its limit of ${stat.limit} Cr.`
                );
            }
        }

        return warnings;
    }, [assignments, remainingById, termsById, upcomingTerms, termStats]);

    // Assigned vs Unassigned lists
    const unassignedCourses = useMemo(() => {
        return remainingCourses.filter((c) => {
            const a = assignmentByCourseId.get(String(c._id));
            return !a || (!a.targetAcademicTermId && a.fulfillmentType !== 'APPROVED_EXIT_EXAM');
        });
    }, [remainingCourses, assignmentByCourseId]);

    // Handle course assignment change
    const handleSelectTerm = (courseId, value) => {
        if (value === 'ADD_TERM') {
            if (hasMoreTerms && unassignedCourses.length > 0) setExtraTerms((count) => count + 1);
            return;
        }
        if (lockedCourseIds.has(String(courseId)) || termsById.get(String(value))?.isLocked) return;
        if (
    location.pathname.startsWith('/advisor/') &&
    !inStudentWorkspace &&
    value &&
    value !== 'UNASSIGNED' &&
    value !== 'APPROVED_EXIT_EXAM'
) {
    const course = remainingById.get(String(courseId));
    const term = termsById.get(String(value));
    const stat = termStats.get(String(value));
    const existing = assignmentByCourseId.get(String(courseId));

    const alreadyIncluded =
        String(existing?.targetAcademicTermId) === String(value);

    if (course && term && stat && !alreadyIncluded) {
        for (const prereq of course.prerequisites || []) {
    const prereqId = String(prereq._id);

    if (
        approvedExitExamCourseMap.has(prereqId) ||
        approvedExitExamCourseMap.has(prereq.courseCode)
    ) {
        continue;
    }

    const remainingPrereq =
        remainingById.get(prereqId) ||
        remainingCourses.find(
            (c) => c.courseCode === prereq.courseCode
        );

    if (!remainingPrereq) continue;

    const prereqAssignment = assignmentByCourseId.get(
        String(remainingPrereq._id)
    );

    const prereqTerm = termsById.get(
        String(prereqAssignment?.targetAcademicTermId)
    );

    if (
        !prereqTerm ||
        prereqTerm.isPast ||
        prereqTerm.chronoKey >= term.chronoKey
    ) {
        toast.error(
            `Assign ${prereq.courseCode} to an earlier term before selecting ${course.courseCode}.`, { className: "advisor-graduation-error-toast" }
        );
        return;
    }
}
        if (
            stat.totalCredits + (course.creditHours || 0)
            > stat.limit
        ) {
            toast.error(
                `Credit hour limit exceeded. Maximum: ${stat.limit} hours.`, { className: "advisor-graduation-error-toast" }
            );
            return;
        }

        if (
            course.offeringSeasons?.length &&
            !course.offeringSeasons.includes(term.season)
        ) {
            toast.error(
                `${course.courseCode} is not offered in ${term.season}.`, { className: "advisor-graduation-error-toast" }
            );
            return;
        }
    }
}
if (
    !inStudentWorkspace &&
    location.pathname.startsWith('/advisor/')
) {
    const changedCourse = remainingById.get(String(courseId));

    const newTerm = termsById.get(String(value));

    const isRemoving =
        !value || value === 'UNASSIGNED';

    const currentAssignment =
        assignmentByCourseId.get(String(courseId));

    const currentTerm = termsById.get(
        String(currentAssignment?.targetAcademicTermId)
    );

    if (changedCourse) {
        for (const dependent of remainingCourses) {
            const requiresCourse = dependent.prerequisites?.some(
                (p) =>
                    String(p._id) === String(courseId) ||
                    p.courseCode === changedCourse.courseCode
            );

            if (!requiresCourse) continue;

            const dependentAssignment =
                assignmentByCourseId.get(String(dependent._id));

            const dependentTerm = termsById.get(
                String(dependentAssignment?.targetAcademicTermId)
            );

            if (!dependentTerm || !currentTerm) continue;

            const wasValid =
                currentTerm.chronoKey < dependentTerm.chronoKey;

            const becomesInvalid =
                isRemoving ||
                (newTerm &&
                    newTerm.chronoKey >= dependentTerm.chronoKey);

            if (wasValid && becomesInvalid) {
                toast.error(
                    `${changedCourse.courseCode} must remain before ${dependent.courseCode}. Remove or reschedule ${dependent.courseCode} first.`, { className: "advisor-graduation-error-toast" }
                );
                return;
            }
        }
    }
}
        setAssignments((prev) => {
            const filtered = prev.filter((a) => String(a.courseId) !== String(courseId) || termsById.get(String(a.targetAcademicTermId))?.isPast);
            if (!value || value === 'UNASSIGNED') {
                return filtered;
            }
            if (value === 'APPROVED_EXIT_EXAM') {
                const exitExam = approvedExitExamCourseMap.get(String(courseId));
                return [
                    ...filtered,
                    {
                        courseId: String(courseId),
                        targetAcademicTermId: null,
                        fulfillmentType: 'APPROVED_EXIT_EXAM',
                        exitExamRequestId: exitExam?._id || null,
                    },
                ];
            }
            return [
                ...filtered,
                {
                    courseId: String(courseId),
                    targetAcademicTermId: String(value),
                    fulfillmentType: 'COURSE',
                    exitExamRequestId: null,
                },
            ];
        });
        setFeedback(null);
    };

    // 1-Click "Populate Recommended Plan" with Smart Prerequisite & Credit Load Balancing
    // 1-Click "Populate Recommended Plan" with Smart Constraint Solving & Balanced Fallback
    const handlePopulateRecommended = useCallback(() => {
        if (upcomingTerms.length === 0 || remainingCourses.length === 0) return;

        const termsSorted = [...editableTerms].sort((a, b) => a.chronoKey - b.chronoKey);
        if (!termsSorted.length) return;
        const approvedExitExamSet = new Set(
            approvedExitExams.flatMap((e) => [
                String(e.courseId?._id || e.courseId),
                e.courseId?.courseCode,
            ]).filter(Boolean)
        );

        const newAssignments = [...lockedAssignments];
        const toSchedule = [];
        for (const c of remainingCourses) {
            if (lockedCourseIds.has(String(c._id))) continue;
            const isApprovedExitExam =
                approvedExitExamSet.has(String(c._id)) ||
                approvedExitExamSet.has(c.courseCode);

            if (isApprovedExitExam) {
                newAssignments.push({
                    courseId: String(c._id),
                    targetAcademicTermId: null,
                    fulfillmentType: 'APPROVED_EXIT_EXAM',
                    exitExamRequestId:
                        approvedExitExams.find(
                            (e) =>
                                String(e.courseId?._id || e.courseId) === String(c._id) ||
                                e.courseId?.courseCode === c.courseCode
                        )?._id || null,
                });
            } else {
                toSchedule.push(c);
            }
        }
if (advisorWorkspace) {
    const satisfied = new Set([
        ...completedCourseKeys,
        ...approvedExitExamSet
    ]);

    const chronology = new Map();

    const loads = new Map(
        termsSorted.map((term) => [String(term._id), 0])
    );

    for (const assignment of lockedAssignments) {
        const term = termsById.get(
            String(assignment.targetAcademicTermId)
        );

        const course = remainingById.get(
            String(assignment.courseId)
        );

        if (!term || term.isPast || !course) continue;

        chronology.set(String(course._id), term.chronoKey);
        chronology.set(course.courseCode, term.chronoKey);

        const key = String(term._id);

        if (loads.has(key)) {
            loads.set(
                key,
                loads.get(key) + Number(course.creditHours || 0)
            );
        }
    }

    let pending = [...toSchedule].sort(
        (a, b) =>
            (a.recommendedSemester ?? 99) -
            (b.recommendedSemester ?? 99)
    );

    let progress = true;

    while (pending.length && progress) {
        progress = false;

        pending = pending.filter((course) => {
            const credits = Number(course.creditHours || 0);

            const chosen = termsSorted.find((term) => {
                if (term.isPast || term.isLocked) return false;

                if (
                    course.offeringSeasons?.length &&
                    !course.offeringSeasons.includes(term.season)
                ) return false;

                const limit = term.season === 'SUMMER'
                    ? 10
                    : (term.allowance ?? defaultAllowance);

                if (
                    loads.get(String(term._id)) + credits > limit
                ) return false;

                return (course.prerequisites || []).every((p) => {
                    const id = String(p._id);

                    if (
                        satisfied.has(id) ||
                        satisfied.has(p.courseCode)
                    ) return true;

                    const earlier =
                        chronology.get(id) ??
                        chronology.get(p.courseCode);

                    return earlier !== undefined &&
                        earlier < term.chronoKey;
                });
            });

            if (!chosen) return true;

            const key = String(chosen._id);

            loads.set(key, loads.get(key) + credits);

            chronology.set(String(course._id), chosen.chronoKey);
            chronology.set(course.courseCode, chosen.chronoKey);

            newAssignments.push({
                courseId: String(course._id),
                targetAcademicTermId: key,
                fulfillmentType: 'COURSE',
                exitExamRequestId: null,
            });

            progress = true;

            return false;
        });
    }

    setAssignments(newAssignments);
    setFeedback(null);

    if (pending.length) {
        toast.warning(
            `${pending.length} courses remain unassigned because no valid academic term was found.`
        );
    } else {
        toast.success('Recommended plan generated successfully.');
    }

    return;
}
        // Sort toSchedule:
        // 1. Courses that are prerequisites to other courses come first
        // 2. Courses with tightly restricted seasons (e.g. Winter-only) come before flexible multi-season courses
        // 3. Earlier recommended semesters come first
        // 4. Higher credit hours come first
        toSchedule.sort((a, b) => {
            const aIsPrereq = toSchedule.some((other) =>
                (other.prerequisites || []).some(
                    (p) => p.courseCode === a.courseCode || String(p._id) === String(a._id)
                )
            );
            const bIsPrereq = toSchedule.some((other) =>
                (other.prerequisites || []).some(
                    (p) => p.courseCode === b.courseCode || String(p._id) === String(b._id)
                )
            );
            if (aIsPrereq && !bIsPrereq) return -1;
            if (!aIsPrereq && bIsPrereq) return 1;

            const aSeasonsCount = (a.offeringSeasons || []).length || 99;
            const bSeasonsCount = (b.offeringSeasons || []).length || 99;
            if (aSeasonsCount !== bSeasonsCount) return aSeasonsCount - bSeasonsCount;

            const semA = a.recommendedSemester ?? 0;
            const semB = b.recommendedSemester ?? 0;
            if (semA !== semB) return semA - semB;

            return (b.creditHours || 0) - (a.creditHours || 0);
        });

        const termLimits = termsSorted.map((t) =>
            t.season === 'SUMMER' ? 10 : (t.allowance || defaultAllowance || 24)
        );
        const termCredits = termsSorted.map(() => 0);
        const courseTermIdx = new Map();

        function getEligibleTermIndices(course) {
            let minIdx = 0;
            for (const prereq of course.prerequisites || []) {
                const pIdx =
                    courseTermIdx.get(prereq.courseCode) ??
                    courseTermIdx.get(String(prereq._id));
                if (pIdx !== undefined && pIdx >= minIdx) {
                    minIdx = pIdx + 1;
                }
            }
            const seasons = course.offeringSeasons || [];
            const indices = [];
            for (let i = minIdx; i < termsSorted.length; i++) {
                const t = termsSorted[i];
                if (seasons.length === 0 || seasons.includes(t.season)) {
                    indices.push(i);
                }
            }
            const recSem = course.recommendedSemester ?? termsSorted[0]?.semesterNumber;
            indices.sort((i1, i2) => {
                const t1 = termsSorted[i1];
                const t2 = termsSorted[i2];
                const exact1 = t1.semesterNumber === recSem ? 0 : 1;
                const exact2 = t2.semesterNumber === recSem ? 0 : 1;
                if (exact1 !== exact2) return exact1 - exact2;

                const remaining1 = termLimits[i1] - termCredits[i1];
                const remaining2 = termLimits[i2] - termCredits[i2];
                if (remaining1 !== remaining2) return remaining2 - remaining1;

                const dist1 = Math.abs((t1.semesterNumber ?? 8) - recSem);
                const dist2 = Math.abs((t2.semesterNumber ?? 8) - recSem);
                if (dist1 !== dist2) return dist1 - dist2;
                return i1 - i2;
            });
            return indices;
        }

        let solution = null;
        let stepCount = 0;
        const MAX_STEPS = 50000;

        function backtrack(courseIdx) {
            if (++stepCount > MAX_STEPS) return false;
            if (courseIdx === toSchedule.length) {
                solution = new Map(courseTermIdx);
                return true;
            }
            const course = toSchedule[courseIdx];
            const credits = course.creditHours || 0;
            const eligible = getEligibleTermIndices(course);

            for (const tIdx of eligible) {
                if (termCredits[tIdx] + credits <= termLimits[tIdx]) {
                    termCredits[tIdx] += credits;
                    courseTermIdx.set(course.courseCode, tIdx);
                    courseTermIdx.set(String(course._id), tIdx);

                    if (backtrack(courseIdx + 1)) return true;

                    termCredits[tIdx] -= credits;
                    courseTermIdx.delete(course.courseCode);
                    courseTermIdx.delete(String(course._id));
                }
            }
            return false;
        }

        const found = backtrack(0);
        const finalTermLoads = new Map(termsSorted.map((t) => [String(t._id), 0]));

        if (found && solution) {
            for (const course of toSchedule) {
                const tIdx = solution.get(String(course._id));
                const termIdStr = String(termsSorted[tIdx]._id);
                newAssignments.push({
                    courseId: String(course._id),
                    targetAcademicTermId: termIdStr,
                    fulfillmentType: 'COURSE',
                    exitExamRequestId: null,
                });
                finalTermLoads.set(termIdStr, (finalTermLoads.get(termIdStr) || 0) + (course.creditHours || 0));
            }
        } else {
            // Balanced greedy fallback with load balancing across all eligible terms
            const courseAssignedTermChrono = new Map();
            const termLoads = new Map(
                termsSorted.map((t, idx) => [
                    String(t._id),
                    { credits: 0, limit: termLimits[idx], term: t },
                ])
            );

            for (const course of toSchedule) {
                const credits = course.creditHours || 0;
                let minChronoKey = 0;
                for (const prereq of course.prerequisites || []) {
                    const prereqChrono =
                        courseAssignedTermChrono.get(prereq.courseCode) ??
                        courseAssignedTermChrono.get(String(prereq._id));
                    if (prereqChrono !== undefined && prereqChrono >= minChronoKey) {
                        minChronoKey = prereqChrono + 1;
                    }
                }
                const seasons = course.offeringSeasons || [];
                const eligible = termsSorted.filter((t) => {
                    if (t.chronoKey < minChronoKey) return false;
                    if (seasons.length > 0 && !seasons.includes(t.season)) return false;
                    return true;
                });

                const candidatesWithRoom = eligible.filter((t) => {
                    const load = termLoads.get(String(t._id));
                    return load && load.credits + credits <= load.limit;
                });

                let chosen = null;
                const recSem = course.recommendedSemester ?? termsSorted[0]?.semesterNumber;

                if (candidatesWithRoom.length > 0) {
                    candidatesWithRoom.sort((a, b) => {
                        const exactA = a.semesterNumber === recSem ? 0 : 1;
                        const exactB = b.semesterNumber === recSem ? 0 : 1;
                        if (exactA !== exactB) return exactA - exactB;
                        const roomA = termLoads.get(String(a._id)).limit - termLoads.get(String(a._id)).credits;
                        const roomB = termLoads.get(String(b._id)).limit - termLoads.get(String(b._id)).credits;
                        if (roomA !== roomB) return roomB - roomA;
                        return a.chronoKey - b.chronoKey;
                    });
                    chosen = candidatesWithRoom[0];
                } else if (eligible.length > 0) {
                    const sortedByRelativeLoad = [...eligible].sort((a, b) => {
                        const loadA = termLoads.get(String(a._id));
                        const loadB = termLoads.get(String(b._id));
                        const ratioA = (loadA.credits + credits) / Math.max(loadA.limit, 1);
                        const ratioB = (loadB.credits + credits) / Math.max(loadB.limit, 1);
                        return ratioA - ratioB;
                    });
                    chosen = sortedByRelativeLoad[0];
                } else {
                    chosen = termsSorted[0];
                }

                newAssignments.push({
                    courseId: String(course._id),
                    targetAcademicTermId: String(chosen._id),
                    fulfillmentType: 'COURSE',
                    exitExamRequestId: null,
                });
                courseAssignedTermChrono.set(course.courseCode, chosen.chronoKey);
                courseAssignedTermChrono.set(String(course._id), chosen.chronoKey);
                const load = termLoads.get(String(chosen._id));
                if (load) {
                    load.credits += credits;
                    finalTermLoads.set(String(chosen._id), load.credits);
                }
            }
        }

        const hasOverload = termsSorted.some((t, idx) => {
            const used = finalTermLoads.get(String(t._id)) || 0;
            return used > termLimits[idx];
        });

        setAssignments(newAssignments);

        if (hasOverload) {
            setFeedback({
                type: 'warning',
                message: `Auto-filled ${newAssignments.length} course(s). Note: Limited seasonal term offerings caused some terms to exceed credit limits. Please adjust term placements or save as private draft.`,
            });
        } else {
            setFeedback({
                type: 'info',
                message: `Populated ${newAssignments.length} course(s) respecting prerequisite order, offering seasons, and credit limits.`,
            });
        }
    }, [
    upcomingTerms,
    editableTerms,
    lockedAssignments,
    lockedCourseIds,
    remainingCourses,
    approvedExitExams,
    defaultAllowance,
    advisorWorkspace,
    completedCourseKeys,
    termsById,
    remainingById
]);

    // Save action: draft vs finalized
    const handleSave = async (isDraft) => {
        try {
            setSaving(true);
            setFeedback(null);
            const response = await saveGraduationPlan(studentId, {
                courseAssignments: assignments,
                isDraft,
            });

            setFeedback({
                type: 'success',
                message:
                    response.message ||
                    (isDraft ? 'Private draft saved successfully.' : 'Graduation plan finalized and submitted successfully!'),
                warnings: response.validation?.warnings || [],
            });

            setContext((prev) => ({
                ...prev,
                plan: response.data?.data ?? response.data,
            }));
        } catch (err) {
            const data = err.response?.data;
            const errData = data?.error;
            const errList =
                errData?.errors ||
                data?.validation?.errors ||
                (Array.isArray(data?.errors) ? data.errors : []) ||
                [];
            const message =
                (typeof errData === 'string' ? errData : errData?.message) ||
                data?.message ||
                err.message ||
                'Graduation plan cannot be finalized yet.';
            setFeedback({
                type: 'error',
                message,
                errors: errList,
            });
        } finally {
            setSaving(false);
        }
    };

    // Delete action
    const handleDelete = async () => {
        try {
            setDeleting(true);
            setShowDeleteConfirm(false);
            setFeedback(null);
            await deleteGraduationPlan(studentId);
            setAssignments([]);
            setContext((prev) => ({
                ...prev,
                plan: null,
            }));
            setFeedback({
                type: 'info',
                message: 'Graduation plan draft was deleted.',
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: err.response?.data?.error?.message || 'Failed to delete graduation plan.',
            });
        } finally {
            setDeleting(false);
        }
    };
const exceedsOneYear = useMemo(() => {
    const deadline = new Date();
    deadline.setUTCFullYear(deadline.getUTCFullYear() + 1);

    return assignments.some((assignment) => {
        if (assignment.fulfillmentType === 'APPROVED_EXIT_EXAM') {
            return false;
        }

        const term = termsById.get(
            String(assignment.targetAcademicTermId)
        );

        const end = term?.termEndDate
            ? new Date(term.termEndDate).getTime()
            : NaN;

        return !Number.isFinite(end) ||
            end > deadline.getTime();
    });
}, [assignments, termsById]);
    const renderCourseStatus = (course) => {
        return course.isFailed ? (
                                                <div className={refined ? "coordinator-advising-course-status-items" : "mt-1 flex items-center gap-1.5 flex-wrap"}>
                                                    <Badge variant="outline" className="text-[10px] text-destructive border-destructive/30 bg-destructive/5 py-0 px-1">
                                                        Failed Course
                                                    </Badge>
                                                    {(exitExamRequestByCourseId.has(String(course._id)) || (course.courseCode && exitExamRequestByCourseId.has(course.courseCode))) ? (
                                                        (() => {
                                                            const req = exitExamRequestByCourseId.get(String(course._id)) || (course.courseCode && exitExamRequestByCourseId.get(course.courseCode));
                                                            if (req.status === 'APPROVED') {
                                                                return (
                                                                    <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] py-0 px-1 gap-1">
                                                                        <CheckCircle2 className="size-2.5" />
                                                                        Exit Exam Approved
                                                                    </Badge>
                                                                );
                                                            }
                                                            if (req.status === 'REJECTED') {
                                                                return (
                                                                    <Badge
                                                                        className="bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 text-[10px] py-0 px-1 gap-1 cursor-help"
                                                                        title={req.responseNote ? `Coordinator Note: ${req.responseNote}` : 'Rejected by Coordinator'}
                                                                    >
                                                                        <AlertTriangle className="size-2.5" />
                                                                        Exit Exam Rejected
                                                                    </Badge>
                                                                );
                                                            }
                                                            return (
                                                                <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px] py-0 px-1 gap-1">
                                                                    <Clock className="size-2.5" />
                                                                    Exit Exam Requested (Pending)
                                                                </Badge>
                                                            );
                                                        })()
                                                    ) : (
                                                        !isSubmitted && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="xs"
                                                                onClick={() => handleOpenExitExamModal(course)}
                                                                disabled={!canRequestExitExam(course)}
                                                                title={!canRequestExitExam(course) ? exitExamEligibility?.reason || 'Refresh to check eligibility.' : undefined}
                                                                className="h-5 text-[10px] px-1.5 gap-1 border-primary/30 text-primary hover:bg-primary/5"
                                                            >
                                                                <FileCheck2 className="size-2.5" />
                                                                Request Exit Exam
                                                            </Button>
                                                        )
                                                    )}
                                                </div>
                                            ) : null;
    };

    // Filter courses by search
   // Filter courses by eligibility, search and sorting
const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    let result = remainingCourses.filter((course) =>
        course.courseCode.toLowerCase().includes(q) ||
        course.name.toLowerCase().includes(q)
    );

    if (
        inStudentWorkspace ||
        !location.pathname.startsWith('/advisor/')
    ) {
        return result;
    }

    const activeTermId = activeDisplayTermId;

    const activeTerm = termsById.get(activeTermId);

    // Display only eligible courses for the selected term
    if (activeTerm && !isSubmitted) {
        result = result.filter((course) => {
            const courseId = String(course._id);

            const existing =
                assignmentByCourseId.get(courseId);

            const isIncluded =
                String(existing?.targetAcademicTermId) ===
                activeTermId;

            // Keep included courses visible for removal
            if (isIncluded) return true;

            // Hide locked courses and approved exit exams
            if (lockedCourseIds.has(courseId)) return false;

            if (
                existing?.fulfillmentType === 'APPROVED_EXIT_EXAM'
            ) {
                return false;
            }

            // Check offering season
            if (
                course.offeringSeasons?.length &&
                !course.offeringSeasons.includes(activeTerm.season)
            ) {
                return false;
            }

            // Check prerequisite eligibility
            for (const prereq of course.prerequisites || []) {
                const prereqId = String(prereq._id);

                if (
                    completedCourseKeys.has(prereqId) ||
                    completedCourseKeys.has(prereq.courseCode) ||
                    approvedExitExamCourseMap.has(prereqId) ||
                    approvedExitExamCourseMap.has(prereq.courseCode)
                ) {
                    continue;
                }

                const prereqAssignment =
                    assignmentByCourseId.get(prereqId);

                const prereqTerm = termsById.get(
                    String(prereqAssignment?.targetAcademicTermId)
                );

                if (
                    !prereqTerm ||
                    prereqTerm.chronoKey >= activeTerm.chronoKey
                ) {
                    return false;
                }
            }

            // Prevent invalid prerequisite reassignment
            for (const dependent of remainingCourses) {
                const requiresCourse =
                    dependent.prerequisites?.some(
                        (p) =>
                            String(p._id) === courseId ||
                            p.courseCode === course.courseCode
                    );

                if (!requiresCourse) continue;

                const dependentAssignment =
                    assignmentByCourseId.get(
                        String(dependent._id)
                    );

                const dependentTerm = termsById.get(
                    String(dependentAssignment?.targetAcademicTermId)
                );

                if (
                    dependentTerm &&
                    activeTerm.chronoKey >= dependentTerm.chronoKey
                ) {
                    return false;
                }
            }

            return true;
        });
    }

    // Existing course view filter
    if (courseFilter === 'SELECTED') {
        result = result.filter((course) =>
            String(
                assignmentByCourseId.get(
                    String(course._id)
                )?.targetAcademicTermId
            ) === activeTermId
        );
    }

    if (courseFilter === 'UNASSIGNED') {
        result = result.filter((course) =>
            !assignmentByCourseId.has(String(course._id))
        );
    }

    // Existing semester filter
    if (semesterFilter !== 'ALL') {
        result = result.filter((course) =>
            String(course.recommendedSemester) === semesterFilter
        );
    }

    // Existing sorting
    if (courseSort === 'CODE') {
        result.sort((a, b) =>
            a.courseCode.localeCompare(b.courseCode)
        );
    }

    if (courseSort === 'SEMESTER') {
        result.sort((a, b) =>
            (a.recommendedSemester ?? 99) -
            (b.recommendedSemester ?? 99)
        );
    }

    return result;
}, [
    remainingCourses,
    searchTerm,
    courseFilter,
    semesterFilter,
    courseSort,
    activeDisplayTermId,
    assignmentByCourseId,
    inStudentWorkspace,
    location.pathname,
    isSubmitted,
    termsById,
    lockedCourseIds,
    completedCourseKeys,
    approvedExitExamCourseMap
]);

    if (loading && refined) {
        return <div className="coordinator-advising-plan-loading space-y-4" aria-busy="true">
            <div className="coordinator-advising-plan-heading"><span className="acl-skeleton-line" aria-hidden="true" /></div>
            <div className="coordinator-advising-term-grid" aria-hidden="true">
                {Array.from({ length: 5 }, (_, index) => <Card key={index} className="coordinator-advising-term-card p-3">
                    <span className="acl-skeleton-line" /><span className="acl-skeleton-line" /><span className="acl-skeleton-line" />
                </Card>)}
            </div>
            <DirectoryResultsSkeleton loadingLabel="Loading graduation plan" columns={['Code', 'Course Name', 'Academic Flags', 'Cr.', 'Rec. Sem', 'Offering Seasons', 'Prerequisites', 'Target Academic Term']} />
        </div>;
    }

    if (loading) {
        return (
            <div className="p-8">
                <DirectoryResultsSkeleton loadingLabel="Loading graduation plan" columns={['Code', 'Course Name', 'Academic Flags', 'Cr.', 'Rec. Sem', 'Offering Seasons', 'Prerequisites', 'Target Academic Term']} />
            </div>
        );
    }

    if (error) {
        return (
            <main className="mx-auto max-w-7xl p-6 space-y-4">
                {!inStudentWorkspace && <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleBack}
                    className="gap-1.5"
                >
                    <ArrowLeft className="size-4" />
                    Back to student profile
                </Button>}
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <h2 className="text-lg font-semibold text-destructive">Unable to load graduation plan</h2>
                    <p className="text-sm text-muted-foreground">{error}</p>
                    <Button type="button" onClick={() => setRetry((r) => r + 1)}>
                        <RefreshCw className="mr-2 size-4" /> Try Again
                    </Button>
                </div>
            </main>
        );
    }

    return (
        <main className={`mx-auto max-w-7xl space-y-6 text-foreground p-4 sm:p-6 ${advisorWorkspace && !isSubmitted ? "advisor-graduation-editable" : ""}`}>
            {advisorWorkspace && (
                <StudentBreadcrumbs
                    directoryPath="/advisor/students"
                    studentName={student?.fullName}
                    studentPath={`/advisor/students/${encodeURIComponent(studentId)}`}
                    currentPage="Graduation Plan"
                />
            )}







            {/* ── Top Header & Actions Card ── */}
            <div className={`coordinator-advising-plan-heading rounded-xl border border-border bg-card p-5 shadow-xs space-y-4 ${advisorWorkspace ? "advisor-graduation-header" : ""}`}>
                {/* Row 1: Back Navigation, Title, Status & Student Meta */}
                <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${advisorWorkspace ? "" : "border-b border-border/60 pb-4"}`}>
                    <div className="flex items-center gap-3">
                        {!inStudentWorkspace && !advisorWorkspace && <><Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleBack}
                            className="h-8 gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground -ml-2"
                        >
                            <ArrowLeft className="size-3.5" />
                            Back
                        </Button>
                        <div className="h-4 w-px bg-border" /></>}
                        <div className="flex items-center gap-2 flex-wrap">
                            {!advisorWorkspace && <GraduationCap className="size-5 text-primary" />}
                            <h1 className={advisorWorkspace ? "text-xl sm:text-2xl font-bold tracking-tight text-foreground" : "text-xl font-bold tracking-tight text-foreground"}>{advisorWorkspace ? (student?.fullName || "Graduation Plan") : "Graduation Plan"}</h1>
                            {existingPlan?.status === 'DRAFT' ? (
                                <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold text-xs">
                                    <EyeOff className="size-3" />
                                    Private Draft
                                </Badge>
                            ) : isSubmitted ? (
                                <Badge variant="outline" className={advisorWorkspace ? "advisor-graduation-status gap-1 font-semibold text-xs" : "gap-1 border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400 font-semibold text-xs"} data-accepted={advisorWorkspace && isPlanAccepted ? true : undefined}>
                                    <Lock className="size-3" />
                                    {advisorWorkspace ? (isPlanAccepted ? 'Accepted' : existingPlan?.coordinatorDecision === 'REJECTED' ? 'Returned for correction' : 'Pending review') : `Submitted (${existingPlan?.coordinatorDecision || 'Pending Review'})`}
                                </Badge>
                            ) : (
                                <Badge variant="outline" className="border-border bg-muted/60 text-muted-foreground font-medium text-xs">
                                    No Plan Created Yet
                                </Badge>
                            )}
                            {advisorWorkspace && (
                                <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <Badge variant="outline" className="font-semibold">{student?.major}</Badge>
                                    <span>·</span><span>Semester {student?.currentSemester}</span>

                                </div>
                            )}
                        </div>
                    </div>
                    {advisorWorkspace && isSubmitted && <div className="advisor-graduation-approval-actions flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1 text-sm text-muted-foreground"><Lock className="size-4" /> Read-only plan</span>
                        <Button type="button" variant="outline" onClick={() => setShowApprovalDetails(true)}>View Approval Details</Button>
                    </div>}
                    {!advisorWorkspace && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">{student?.fullName}</span>
                            <span>·</span>
                            <Badge variant="outline" className="font-mono text-[11px] font-semibold">{student?.major}</Badge>
                            <span>·</span>
                            <span>Semester {student?.currentSemester}</span>
                        </div>
                    )}
                </div>

                {advisorWorkspace && existingPlan?.coordinatorDecision === 'REJECTED' && existingPlan?.responseNote && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                        <p className="font-semibold text-destructive">Coordinator feedback</p>
                        <p className="mt-1 text-foreground">{existingPlan.responseNote}</p>
                    </div>
                )}
                {/* Row 2: Action Toolbar */}
                {!isSubmitted && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        {/* Left: Plan Construction Helpers */}
                        {!advisorWorkspace && (
                        <div className="flex items-center gap-2">
                            
{(
  inStudentWorkspace ||
  !location.pathname.startsWith('/advisor/') ||
  true
) && (
  <Button
    type="button"
    variant="outline"
    size="sm"
    onClick={handlePopulateRecommended}
    disabled={saving || deleting}
    className="text-xs font-semibold gap-1.5 border-primary/40 bg-primary/5 text-primary hover:bg-primary/10"
    title="Auto-assign courses to their curriculum recommended semesters"
  >
    <Wand2 className="size-3.5" />
    Auto-Fill Recommended
  </Button>
)}

                            {assignments.length > 0 &&
  (inStudentWorkspace ||
    !location.pathname.startsWith('/advisor/') ||
    true) && (
                                

  
  <Button
    type="button"
    variant="ghost"
    size="sm"
    onClick={() => setAssignments(lockedAssignments)}
    disabled={saving || deleting}
    className="text-xs font-medium gap-1.5 text-muted-foreground hover:text-foreground"
    title="Clear all course assignments"
  >
    <RotateCcw className="size-3.5" />
    Clear
  </Button>


                            )}
                        </div>

                        )}
                        {/* Right: Save, Finalize & Delete Actions */}
                        <div className={`flex flex-wrap items-center gap-2 ${advisorWorkspace ? "sm:ml-auto" : ""}`}>
                            {existingPlan && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowDeleteConfirm(true)}
                                    disabled={saving || deleting}
                                    className="text-destructive hover:bg-destructive/10 text-xs font-medium gap-1.5"
                                >
                                    <Trash2 className="size-3.5" />
                                    Delete Draft
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleSave(true)}
                                disabled={saving || deleting}
                                className="text-xs font-semibold gap-1.5"
                            >
                                <Save className="size-3.5 text-primary" />
                                {saving ? 'Saving…' : 'Save Private Draft'}
                            </Button>
                           
{(
    inStudentWorkspace ||
    !location.pathname.startsWith('/advisor/')
) && (
    <Button
        type="button"
        size="sm"
        onClick={() => setShowFinalizeConfirm(true)}
        disabled={saving || deleting}
        className="text-xs font-semibold gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
    >
        <CheckCircle2 className="size-3.5" />
        {saving ? 'Validating…' : 'Finalize Plan'}
    </Button>
)}
        </div>
    </div>
)}
  {advisorWorkspace && (
    <div className="advisor-graduation-overview">
    <section className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm" aria-label="Current semester schedule">
        <div className="flex flex-wrap items-center gap-2">
            <Lock className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="font-semibold">Current semester</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Locked</span>
            {currentSemesterRecord?.term && <span className="text-muted-foreground">{currentSemesterRecord.term.academicYear} · {currentSemesterRecord.term.season}</span>}
        </div>
        <p className="mt-1 text-muted-foreground">
            {currentScheduleIsProcessed
                ? `${currentScheduleCredits} Cr. from the processed schedule${currentSemesterRecord.courses?.length ? ` · ${currentSemesterRecord.courses.length} course${currentSemesterRecord.courses.length === 1 ? '' : 's'}` : ''}`
                : 'No processed schedule is available for this semester, so it is not counted in this graduation plan.'}
        </p>
    </section>
    <div className="advisor-graduation-overview-grid">

    <div className="min-w-0 flex flex-col gap-2 justify-center">
    <AcademicTermSelect
        terms={displayTerms.map((term) => ({
            ...term,
            _id: String(term._id),
        }))}
        value={activeDisplayTermId}
        onChange={setSelectedAcademicTerm}
        label="Academic term"
        placeholder="Select academic term"
        disabled={saving || deleting}
    />

    {!isSubmitted && hasMoreTerms && unassignedCourses.length > 0 && (
        <button
            type="button"
            onClick={() => setExtraTerms((count) => count + 1)}
            className="text-xs font-medium text-primary hover:underline"
        >
            + Add academic term
        </button>
    )}
</div>
      <div className="advisor-graduation-metric flex flex-col gap-2 justify-center">
  <label className="text-xs font-semibold text-muted-foreground">
    Credit Hours
  </label>

  {(() => {
    const stat = termStats.get(activeDisplayTermId);

    const assigned = stat?.totalCredits ?? 0;
    const limit = stat?.limit ?? 0;

    return (
      <>
        <div className={`text-lg font-bold ${
          assigned > limit
            ? 'text-destructive'
            : 'text-foreground'
        }`}>
          {assigned} / {limit} hours
        </div>

        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              assigned > limit
                ? 'bg-destructive'
                : 'bg-primary'
            }`}
            style={{
              width: `${limit ? Math.min(100, assigned / limit * 100) : 0}%`
            }}
          />
        </div>
      </>
    );
  })()}
</div>
<div className="advisor-graduation-metric flex flex-col gap-2 justify-center">
    <span className="text-xs font-semibold text-muted-foreground">Overall plan progress</span>
    <div className="text-lg font-bold text-foreground">{remainingCourses.length - unassignedCourses.length} / {remainingCourses.length} <span className="text-xs font-medium text-muted-foreground">courses</span></div>
    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="advisor-graduation-progress-fill h-full rounded-full transition-all" style={{ width: `${remainingCourses.length ? (remainingCourses.length - unassignedCourses.length) / remainingCourses.length * 100 : 0}%` }} />
    </div>
</div>
</div>
<div className="advisor-graduation-overview-actions flex flex-wrap items-center justify-between gap-2">
<Button
    type="button"
    variant="outline"
    onClick={() => setShowAcademicIssues((prev) => !prev)}
    className={`self-center gap-2 ${
        validationWarnings.length > 0
            ? 'text-destructive'
            : 'text-guc-success'
    }`}
>
    {validationWarnings.length > 0
        ? `⚠ ${validationWarnings.length} Issues`
        : '✓ No Issues'}

       {showAcademicIssues ? '⌃' : '⌄'}
</Button>

<Button
    type="button"
    variant="outline"
    className="advisor-graduation-full-button ml-auto self-center"
    onClick={() => { setExpandedOverviewTerms([]); setShowEmptyOverviewTerms(false); setShowFullPlan(true); }}
>
    View Full Plan ↗
</Button>

</div>
<Dialog open={showFullPlan} onOpenChange={setShowFullPlan}>
    <DialogContent className="advisor-graduation-dialog">
        <DialogHeader className="advisor-graduation-dialog-header">
            <div className="flex items-center gap-3 pr-7">
                <span className="advisor-graduation-dialog-icon"><GraduationCap className="size-6" /></span>
                <div className="min-w-0">
                    <DialogTitle className="text-xl font-bold">Full Graduation Plan</DialogTitle>
                    <DialogDescription>{student?.fullName} · {student?.major} · Semester {student?.currentSemester}</DialogDescription>
                </div>
            </div>
        </DialogHeader>
        <div className="advisor-graduation-dialog-body space-y-4">
            <div className="advisor-graduation-dialog-stats grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div><span>Assigned courses</span><strong>{remainingCourses.length - unassignedCourses.length} / {remainingCourses.length}</strong></div>
                <div><span>Unassigned</span><strong>{unassignedCourses.length}</strong></div>
                <div><span>Plan status</span><strong className="advisor-graduation-dialog-status">{isPlanAccepted ? 'Accepted' : existingPlan?.coordinatorDecision === 'REJECTED' ? 'Returned for correction' : isSubmitted ? 'Pending review' : existingPlan?.status === 'DRAFT' ? 'Private draft' : 'Not saved'}</strong></div>
            </div>
            {(() => {
                const groups = upcomingTerms.map((term) => ({ term, stat: termStats.get(String(term._id)), courses: remainingCourses.filter((course) => String(assignmentByCourseId.get(String(course._id))?.targetAcademicTermId) === String(term._id)) }));
                const visible = groups.filter(({ courses }) => showEmptyOverviewTerms || courses.length > 0);
                const keys = visible.map(({ term }) => String(term._id));
                const allExpanded = keys.length > 0 && keys.every((id) => expandedOverviewTerms.includes(id));
                return <section className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wide">Academic terms</h3>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button type="button" variant="ghost" size="sm" onClick={() => setShowEmptyOverviewTerms((value) => !value)}>{showEmptyOverviewTerms ? 'Hide empty terms' : 'Show empty terms'}</Button>
                            <Button type="button" variant="ghost" size="sm" disabled={!keys.length} onClick={() => setExpandedOverviewTerms(allExpanded ? [] : keys)}>{allExpanded ? 'Collapse all' : 'Expand all'}</Button>
                        </div>
                    </div>
                    {!visible.length && <p className="text-sm advisor-graduation-dialog-muted">No academic term assignments yet.</p>}
                    {visible.map(({ term, stat, courses }) => {
                        const id = String(term._id);
                        const open = expandedOverviewTerms.includes(id);
                        const credits = stat?.totalCredits ?? 0;
                        const limit = stat?.limit ?? 0;
                        return <div key={id} className="advisor-graduation-term-panel">
                            <button type="button" aria-expanded={open} className="advisor-graduation-term-toggle" onClick={() => setExpandedOverviewTerms((previous) => previous.includes(id) ? previous.filter((key) => key !== id) : [...previous, id])}>
                                <span className="advisor-graduation-dialog-icon"><Calendar className="size-5" /></span>
                                <span className="min-w-0 flex-1 text-left">
                                    <strong className="block capitalize">{String(term.season).toLowerCase()} {term.academicYear}</strong>
                                    <span className="advisor-graduation-dialog-muted text-xs">{term.season === 'SUMMER' ? 'Summer session' : `Semester ${term.semesterNumber ?? '—'}`} · {courses.length} {courses.length === 1 ? 'course' : 'courses'}</span>
                                </span>
                                <span className="advisor-graduation-term-credit" data-over-limit={credits > limit}>
                                    <span>{credits} / {limit} Cr.</span>
                                    <span className="advisor-graduation-term-track"><span style={{ width: `${limit ? Math.min(100, credits / limit * 100) : 0}%` }} /></span>
                                </span>
                                <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
                            </button>
                            {open && <div className="advisor-graduation-term-courses">
                                {courses.length ? <TableWithoutCheckboxes columns={graduationOverviewColumns} rows={courses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" /> : <p className="p-3 text-sm advisor-graduation-dialog-muted">No courses assigned.</p>}
                            </div>}
                        </div>;
                    })}
                </section>;
            })()}
            {(() => {
                const exitCourses = remainingCourses.filter((course) => assignmentByCourseId.get(String(course._id))?.fulfillmentType === 'APPROVED_EXIT_EXAM');
                const knownTerms = new Set(upcomingTerms.map((term) => String(term._id)));
                const otherCourses = remainingCourses.filter((course) => { const assignment = assignmentByCourseId.get(String(course._id)); return assignment?.targetAcademicTermId && !knownTerms.has(String(assignment.targetAcademicTermId)) && assignment.fulfillmentType !== 'APPROVED_EXIT_EXAM'; });
                return <>
                    {exitCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2">
                        <h3 className="flex items-center gap-2 font-semibold"><FileCheck2 className="size-4" /> Approved exit exam assignments</h3>
                        {<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={exitCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}
                        <p className="text-xs advisor-graduation-dialog-muted">Approval is not confirmation of passing the exam or earning credits.</p>
                    </section>}
                    {otherCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2"><h3 className="font-semibold">Assignments with unavailable academic terms</h3>{<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={otherCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}</section>}
                    {unassignedCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2"><h3 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" /> {unassignedCourses.length} unassigned {unassignedCourses.length === 1 ? 'course' : 'courses'}</h3>{<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={unassignedCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}</section>}
                </>;
            })()}
        </div>
        <div className="advisor-graduation-dialog-footer flex flex-wrap items-center justify-between gap-2">
            <span className="advisor-graduation-dialog-muted text-xs">{isSubmitted ? 'This graduation plan is read-only.' : 'Overview of current course assignments.'}</span>
            <Button type="button" className="advisor-graduation-dialog-close" onClick={() => setShowFullPlan(false)}>Close Overview</Button>
        </div>
    </DialogContent>
</Dialog>

</div>
)}

</div>

           {advisorWorkspace && <Dialog open={showApprovalDetails} onOpenChange={setShowApprovalDetails}>
                <DialogContent className="advisor-graduation-dialog">
                    <DialogHeader className="advisor-graduation-dialog-header">
                        <DialogTitle>Graduation Plan Approval Details</DialogTitle>
                        <DialogDescription>{student?.fullName} · {student?.major} · Semester {student?.currentSemester}</DialogDescription>
                    </DialogHeader>
                    <div className="advisor-graduation-dialog-body space-y-3">
                        <div className="advisor-graduation-term-panel p-3 space-y-2">
                            <p className="text-xs advisor-graduation-dialog-muted">Coordinator decision</p>
                            <p className="font-semibold">{isPlanAccepted ? 'Accepted by Coordinator' : existingPlan?.coordinatorDecision === 'REJECTED' ? 'Returned for correction' : 'Awaiting Coordinator review'}</p>
                            {existingPlan?.submittedAt && <p className="text-sm">Submitted: {new Date(existingPlan.submittedAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} (Cairo)</p>}
                            {existingPlan?.respondedAt && <p className="text-sm">Decision recorded: {new Date(existingPlan.respondedAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} (Cairo)</p>}
                            {existingPlan?.responseNote && <><p className="text-xs advisor-graduation-dialog-muted">Coordinator note</p><p className="whitespace-pre-wrap text-sm">{existingPlan.responseNote}</p></>}
                        </div>
                    </div>
                    <div className="advisor-graduation-dialog-footer flex justify-end"><Button type="button" className="advisor-graduation-dialog-close" onClick={() => setShowApprovalDetails(false)}>Close</Button></div>
                </DialogContent>
           </Dialog>}
           {/* ── Advisor: Review & Submit Dialog ── */}
{!inStudentWorkspace &&
location.pathname.startsWith('/advisor/') ? (
    <Dialog
        open={showFinalizeConfirm}
        onOpenChange={setShowFinalizeConfirm}
    >
        <DialogContent className="advisor-graduation-dialog">

            <DialogHeader className="advisor-graduation-dialog-header">
                <div className="flex items-center gap-3 pr-7">
                    <span className="advisor-graduation-dialog-icon"><GraduationCap className="size-6" /></span>
                    <div className="min-w-0">
                        <DialogTitle className="text-xl font-bold">Review Graduation Plan</DialogTitle>
                        <DialogDescription>{student?.fullName} · {student?.major} · Semester {student?.currentSemester}</DialogDescription>
                    </div>
                </div>
            </DialogHeader>
            <div className="advisor-graduation-dialog-body space-y-4">
                <div className="advisor-graduation-dialog-stats grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div><span>Assigned courses</span><strong>{remainingCourses.length - unassignedCourses.length} / {remainingCourses.length}</strong></div>
                    <div><span>Unassigned</span><strong>{unassignedCourses.length}</strong></div>
                    <div><span>Submission status</span><strong className="advisor-graduation-dialog-status">{validationWarnings.length || unassignedCourses.length || exceedsOneYear ? 'Not ready' : 'Ready for review'}</strong></div>
                </div>
            {/* Validation Summary */}
            <div className={`rounded-lg border p-4 text-sm font-medium ${
                validationWarnings.length > 0 ||
                unassignedCourses.length > 0
                    ? 'border-destructive/30 bg-destructive/5 text-destructive'
                    : 'border-border bg-[var(--graduation-mint-bg)] text-guc-success'
            }`}>
                {validationWarnings.length > 0 ||
                unassignedCourses.length > 0 ? (
                    <>
                        <p>Resolve the following issues before submitting:</p>
                        <p>{validationWarnings.length} academic warnings</p>
                        <p>{unassignedCourses.length} unassigned courses</p>
                    </>
                ) : (
                    exceedsOneYear
    ? 'Course assignments are valid for saving as a private draft.'
    : 'All validation checks passed.'
                )}
            </div>
{exceedsOneYear && (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        This graduation plan exceeds the one-year
        completion limit. You can save it as a private
        draft, but it cannot be submitted for approval.
    </div>
)}
            {(() => {
                const groups = upcomingTerms.map((term) => ({ term, stat: termStats.get(String(term._id)), courses: remainingCourses.filter((course) => String(assignmentByCourseId.get(String(course._id))?.targetAcademicTermId) === String(term._id)) }));
                const visible = groups.filter(({ courses }) => showEmptyOverviewTerms || courses.length > 0);
                const keys = visible.map(({ term }) => String(term._id));
                const allExpanded = keys.length > 0 && keys.every((id) => expandedOverviewTerms.includes(id));
                return <section className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wide">Academic terms</h3>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button type="button" variant="ghost" size="sm" onClick={() => setShowEmptyOverviewTerms((value) => !value)}>{showEmptyOverviewTerms ? 'Hide empty terms' : 'Show empty terms'}</Button>
                            <Button type="button" variant="ghost" size="sm" disabled={!keys.length} onClick={() => setExpandedOverviewTerms(allExpanded ? [] : keys)}>{allExpanded ? 'Collapse all' : 'Expand all'}</Button>
                        </div>
                    </div>
                    {!visible.length && <p className="text-sm advisor-graduation-dialog-muted">No academic term assignments yet.</p>}
                    {visible.map(({ term, stat, courses }) => {
                        const id = String(term._id);
                        const open = expandedOverviewTerms.includes(id);
                        const credits = stat?.totalCredits ?? 0;
                        const limit = stat?.limit ?? 0;
                        return <div key={id} className="advisor-graduation-term-panel">
                            <button type="button" aria-expanded={open} className="advisor-graduation-term-toggle" onClick={() => setExpandedOverviewTerms((previous) => previous.includes(id) ? previous.filter((key) => key !== id) : [...previous, id])}>
                                <span className="advisor-graduation-dialog-icon"><Calendar className="size-5" /></span>
                                <span className="min-w-0 flex-1 text-left">
                                    <strong className="block capitalize">{String(term.season).toLowerCase()} {term.academicYear}</strong>
                                    <span className="advisor-graduation-dialog-muted text-xs">{term.season === 'SUMMER' ? 'Summer session' : `Semester ${term.semesterNumber ?? '—'}`} · {courses.length} {courses.length === 1 ? 'course' : 'courses'}</span>
                                </span>
                                <span className="advisor-graduation-term-credit" data-over-limit={credits > limit}>
                                    <span>{credits} / {limit} Cr.</span>
                                    <span className="advisor-graduation-term-track"><span style={{ width: `${limit ? Math.min(100, credits / limit * 100) : 0}%` }} /></span>
                                </span>
                                <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
                            </button>
                            {open && <div className="advisor-graduation-term-courses">
                                {courses.length ? <TableWithoutCheckboxes columns={graduationOverviewColumns} rows={courses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" /> : <p className="p-3 text-sm advisor-graduation-dialog-muted">No courses assigned.</p>}
                            </div>}
                        </div>;
                    })}
                </section>;
            })()}
            {(() => {
                const exitCourses = remainingCourses.filter((course) => assignmentByCourseId.get(String(course._id))?.fulfillmentType === 'APPROVED_EXIT_EXAM');
                const knownTerms = new Set(upcomingTerms.map((term) => String(term._id)));
                const otherCourses = remainingCourses.filter((course) => { const assignment = assignmentByCourseId.get(String(course._id)); return assignment?.targetAcademicTermId && !knownTerms.has(String(assignment.targetAcademicTermId)) && assignment.fulfillmentType !== 'APPROVED_EXIT_EXAM'; });
                return <>
                    {exitCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2">
                        <h3 className="flex items-center gap-2 font-semibold"><FileCheck2 className="size-4" /> Approved exit exam assignments</h3>
                        {<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={exitCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}
                        <p className="text-xs advisor-graduation-dialog-muted">Approval is not confirmation of passing the exam or earning credits.</p>
                    </section>}
                    {otherCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2"><h3 className="font-semibold">Assignments with unavailable academic terms</h3>{<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={otherCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}</section>}
                    {unassignedCourses.length > 0 && <section className="advisor-graduation-term-panel p-3 space-y-2"><h3 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" /> {unassignedCourses.length} unassigned {unassignedCourses.length === 1 ? 'course' : 'courses'}</h3>{<TableWithoutCheckboxes columns={graduationOverviewColumns} rows={unassignedCourses} getRowId={(course) => String(course._id)} scrollLabel="Graduation plan courses" />}</section>}
                </>;
            })()}
            </div>

            {/* Footer */}
            <div className="advisor-graduation-dialog-footer flex flex-wrap items-center justify-between gap-3">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowFinalizeConfirm(false)}
                    disabled={saving}
                >
                    Back to Editing
                </Button>

                <Button
                    type="button"
                   disabled={
    saving ||
    deleting ||
    validationWarnings.length > 0 ||
    unassignedCourses.length > 0 ||
    exceedsOneYear
}
                    className="advisor-graduation-dialog-close"
                    onClick={() => {
                        setShowFinalizeConfirm(false);
                        handleSave(false);
                    }}
                >
                    {saving ? 'Submitting…' : 'Submit Plan'}
                </Button>
            </div>

        </DialogContent>
    </Dialog>
) : (
    showFinalizeConfirm && (
        <div role="alertdialog" className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-3">
            <div className="flex items-start gap-3">
                <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                        Finalize & Submit Graduation Plan?
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        Once finalized, this graduation plan will be submitted
                        for coordinator review and becomes read-only.
                        Please ensure all prerequisite sequencing, term offering
                        seasons, and credit hour caps are satisfied.
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
                <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                        setShowFinalizeConfirm(false);
                        handleSave(false);
                    }}
                    disabled={saving || validationWarnings.length > 0}
                    className="text-xs font-semibold gap-1.5"
                >
                    <CheckCircle2 className="size-3.5" />
                    {saving ? 'Submitting…' : 'Yes, Finalize & Submit'}
                </Button>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowFinalizeConfirm(false)}
                    disabled={saving}
                    className="text-xs font-semibold"
                >
                    Cancel
                </Button>
            </div>
        </div>
    )
)}

            {/* ── Confirmation Modal: Delete Draft ── */}
            {showDeleteConfirm && (
                <div role="alertdialog" className="rounded-xl border border-destructive/30 bg-destructive/10 p-5 space-y-3">
                    <div className="flex items-start gap-3">
                        <Trash2 className="size-5 text-destructive shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-destructive">Delete this draft graduation plan?</h3>
                            <p className="text-xs text-muted-foreground">
                                This will remove your saved draft and reset all assigned terms. This action cannot be undone.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                        <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={handleDelete}
                            disabled={deleting}
                            className="text-xs font-semibold"
                        >
                            {deleting ? 'Deleting…' : 'Yes, Delete Draft'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowDeleteConfirm(false)}
                            disabled={deleting}
                            className="text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                    </div>
                </div>
            )}

            {/* ── Coordinator Rejection / Correction Callout ── */}
            {inStudentWorkspace && existingPlan?.status === 'SUBMITTED' && (
                <section className="student-overview-card space-y-3">
                    <h2>Review graduation plan</h2>
                    <p>Confirm the planned terms cover the remaining graduation requirements within one year.</p>
                    <CoordinatorDecisionForm approveValue="ACCEPTED" approveLabel="Accept plan" rejectLabel="Reject plan"
                        onDecide={async (decision, responseNote) => {
                            await decideSubmittedGraduationPlan(existingPlan._id, { decision, responseNote });
                            setRetry(value => value + 1);
                        }} />
                </section>
            )}

            {existingPlan?.coordinatorDecision === 'REJECTED' && existingPlan?.responseNote && (
                <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3 shadow-xs">
                    <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <div className="font-bold text-sm text-amber-800 dark:text-amber-300">
                            Plan Returned for Correction by Coordinator
                        </div>
                        <p className="italic font-medium">"{existingPlan.responseNote}"</p>
                        <p className="text-[11px] text-muted-foreground pt-0.5">
                            This plan was returned to you as an editable private draft. You can adjust the course term assignments and re-finalize once ready.
                        </p>
                    </div>
                </div>
            )}

            {/* ── Feedback Message ── */}
            {feedback && (
                <div
                    role={feedback.type === 'error' ? 'alert' : 'status'}
                    className={`rounded-lg border p-4 text-xs space-y-1.5 ${
                        feedback.type === 'error'
                            ? 'border-destructive/40 bg-destructive/10 text-destructive'
                            : feedback.type === 'success'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'border-border bg-muted/50 text-foreground'
                    }`}
                >
                    <p className="font-semibold">{feedback.message}</p>
                    {feedback.errors?.length > 0 && (
                        <ul className="list-disc pl-5 space-y-0.5">
                            {feedback.errors.map((e, idx) => (
                                <li key={idx}>{e}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}



{/* ── Advisor: Validate Plan ── */}
{!inStudentWorkspace &&
  location.pathname.startsWith('/advisor/') &&
  !isPlanSubmitted &&
  false && (
    <Card className="p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">
          Validate Graduation Plan
        </h2>
        <p className="text-sm text-muted-foreground">
          Review academic planning issues before submitting
          the graduation plan for Coordinator approval.
        </p>
      </div>

      <div className="rounded-lg border border-border p-4">
        <p className="text-sm text-muted-foreground">
          Graduation Plan Validation Summary
        </p>
   <div className="space-y-2">
  <p className="text-sm text-foreground">
    <strong>{unassignedCourses.length}</strong> courses unassigned
  </p>
  <p className="text-sm text-foreground">
    <strong>{validationWarnings.length}</strong> academic warnings
  </p>
</div>
      </div>

      {validationWarnings.length > 0 && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setActivePlanningStep(1)}
        >
          <ArrowLeft className="mr-2 size-4" />
          Back to Build Plan to Fix Issues
        </Button>
      )}
    </Card>
  )}


            {/* ── Live Advising & Prerequisite Validation Alerts ── */}
           {(
    inStudentWorkspace ||
    !location.pathname.startsWith('/advisor/') ||
    showAcademicIssues
) && validationWarnings.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>Advising Guidance & Prerequisite Alerts:</span>
                    </div>
                   
{[
  {
    title: 'Prerequisite Conflicts',
    warnings: validationWarnings.filter((w) =>
      /prerequisite/i.test(w)
    ),
  },
  {
    title: 'Credit-Limit Violations',
    warnings: validationWarnings.filter((w) =>
      /exceeding its limit|credit.hour.*limit/i.test(w)
    ),
  },
  {
    title: 'Other Academic Warnings',
    warnings: validationWarnings.filter(
      (w) =>
        !/prerequisite/i.test(w) &&
        !/exceeding its limit|credit.hour.*limit/i.test(w)
    ),
  },
]
  .filter((group) => group.warnings.length > 0)
  .map((group) => (
    <div key={group.title} className="mt-3 space-y-2">
      <h4 className="text-sm font-semibold">
        {group.title} ({group.warnings.length})
      </h4>

      <ul className="list-disc space-y-1 pl-5">
        {group.warnings.map((warning, index) => (
          <li key={index}>{warning}</li>
        ))}
      </ul>
    </div>
  ))}

                </div>
            )}

{/* ── Advisor: Track Status ── */}
{!advisorWorkspace && !inStudentWorkspace &&
  location.pathname.startsWith('/advisor/') &&
  (isPlanSubmitted
    ? graduationCurrentStep === 4
    : activePlanningStep === 4) && (
    <Card className="p-5 space-y-3">
      <h2 className="text-lg font-semibold text-foreground">
        Track Graduation Plan Status
      </h2>

      <p className="text-sm text-muted-foreground">
        Follow the Coordinator's review of this graduation plan.
      </p>

      <div className="rounded-lg border border-border p-4 space-y-1">
        <p className="text-xs text-muted-foreground">
          Current status
        </p>

        <p className="text-base font-semibold text-foreground">
          {!existingPlan
            ? 'Not created yet'
            : isPlanAccepted
              ? 'Accepted by Coordinator'
              : existingPlan.coordinatorDecision === 'REJECTED'
                ? 'Returned for correction'
                : isPlanSubmitted
                  ? 'Pending Coordinator review'
                  : 'Private draft — not submitted'}
        </p>

{existingPlan?.coordinatorDecision === 'REJECTED' &&
  existingPlan?.responseNote && (
    <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
      <p className="text-sm font-semibold text-destructive">
        Coordinator Feedback
      </p>
      <p className="mt-1 text-sm text-foreground">
        {existingPlan.responseNote}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Return to Build Plan to correct the course assignments,
        then validate and resubmit the plan.
      </p>
    </div>
  )}

      </div>
    </Card>
  )}


{/* ── Advisor: Review & Submit ── */}
{!inStudentWorkspace &&
  location.pathname.startsWith('/advisor/') &&
  !isPlanSubmitted &&
  false && (
    <Card className="p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">
          Review Graduation Plan
        </h2>
        <p className="text-sm text-muted-foreground">
          Review the planned academic terms and course assignments
          before submitting the plan for Coordinator approval.
        </p>
      </div>

      <div className="rounded-lg border border-border p-4">
        <p className="text-sm text-muted-foreground">
          Course assignments
        </p>
        <p className="text-base font-semibold text-foreground">
          {remainingCourses.length - unassignedCourses.length} of{' '}
          {remainingCourses.length} courses assigned
        </p>
      </div>

<div className="space-y-3">
  <h3 className="text-sm font-semibold text-foreground">
    Planned Academic Terms
  </h3>

  {upcomingTerms.map((term) => {
    const termCourses = remainingCourses.filter((course) => {
      const assignment = assignmentByCourseId.get(String(course._id));

      return (
        String(assignment?.targetAcademicTermId) === String(term._id) &&
        assignment?.fulfillmentType !== 'APPROVED_EXIT_EXAM'
      );
    });

    const totalCredits = termCourses.reduce(
      (total, course) => total + Number(course.creditHours || 0),
      0
    );

    const limit = termStats.get(String(term._id))?.limit;

    return (
      <details
  key={term._id}
  className="group rounded-lg border border-border bg-card p-4 space-y-3"
>
       
<summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
  <div>
    <h4 className="text-sm font-semibold text-foreground">
      {term.academicYear} · {term.season}
    </h4>
    <p className="text-xs text-muted-foreground">
      {termCourses.length} courses
    </p>
  </div>

  <div className="flex items-center gap-3">
    <Badge
      variant="outline"
      className={
        limit != null && totalCredits > limit
          ? 'border-destructive text-destructive'
          : ''
      }
    >
      {totalCredits}
      {limit != null ? ` / ${limit}` : ''} Cr.
    </Badge>

    <span className="text-xs font-medium text-muted-foreground group-open:hidden">
      Expand
    </span>
    <span className="hidden text-xs font-medium text-muted-foreground group-open:inline">
      Collapse
    </span>
  </div>
</summary>


        {termCourses.length > 0 ? (
          <div className="divide-y divide-border">
            {termCourses.map((course) => (
              <div
                key={course._id}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-primary">
                    {course.courseCode}
                  </span>
                  <span className="ml-2 text-foreground">
                    {course.name}
                  </span>
                </div>

                <span className="shrink-0 text-muted-foreground">
                  {course.creditHours} Cr.
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No courses assigned to this term.
          </p>
        )}
            </details>
    );
  })}
</div>

{/* Approved exit exams included in this plan */}
{remainingCourses.some((course) => {
  const assignment = assignmentByCourseId.get(String(course._id));
  return assignment?.fulfillmentType === 'APPROVED_EXIT_EXAM';
}) && (
  <div className="rounded-lg border border-border bg-card p-4 space-y-3">
    <h3 className="text-sm font-semibold text-foreground">
      Approved Exit Exams
    </h3>

    <p className="text-xs text-muted-foreground">
      These courses are planned through approved exit exams rather
      than regular academic terms.
    </p>

    <div className="divide-y divide-border">
      {remainingCourses
        .filter((course) => {
          const assignment = assignmentByCourseId.get(String(course._id));
          return assignment?.fulfillmentType === 'APPROVED_EXIT_EXAM';
        })
        .map((course) => {
          const approval =
            approvedExitExamCourseMap.get(String(course._id)) ||
            approvedExitExamCourseMap.get(String(course.courseCode));

          return (
            <div
              key={course._id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="text-sm font-medium text-foreground">
                  {course.courseCode} — {course.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {course.creditHours} Cr. · Exit exam fulfillment
                </p>
              </div>

              <Badge
                variant="outline"
                className={
                  approval
                    ? 'border-primary/40 text-primary'
                    : 'border-destructive text-destructive'
                }
              >
                {approval ? 'Approved' : 'Approval unavailable'}
              </Badge>
            </div>
          );
        })}
    </div>

    <p className="text-xs text-muted-foreground">
      Exit-exam approval does not mean the exam has been passed
      or that academic credits have been earned.
    </p>
  </div>
)}


      {validationWarnings.length > 0 && (
  <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
    <p className="text-sm font-semibold text-destructive">
      This plan is not ready for submission.
    </p>
    <p className="mt-1 text-sm text-muted-foreground">
      {validationWarnings.length} validation issue(s) need attention.
      Return to Step 3 — Validate Plan to review and correct them.
    </p>
  </div>
)}
    </Card>
  )}

            {/* ── Advisor: Review Requirements ── */}

{!inStudentWorkspace &&
  location.pathname.startsWith('/advisor/') &&
  !isPlanSubmitted &&
  false && (
    <Card className="p-5 space-y-3">
      <h2 className="text-lg font-semibold text-foreground">
        Review Degree Requirements
      </h2>
      <p className="text-sm text-muted-foreground">
        Review the student's remaining courses and prerequisites before
        building the graduation plan.
      </p>
      <p className="text-sm text-foreground">
        <strong>{remainingCourses.length}</strong> remaining courses
      </p>
<PaginatedRows
  rows={filteredCourses}
  itemLabel="courses"
  ariaLabel="Remaining degree requirements pagination"
>
  {(pageCourses) => (
<div className="overflow-x-auto rounded-lg border border-border">
  <table className="w-full text-left text-sm">
    <thead className="bg-muted/50 text-muted-foreground">
      <tr>
        <th className="p-3">Course Code</th>
        <th className="p-3">Course Name</th>
        <th className="p-3">Credits</th>
        <th className="p-3">Recommended Semester</th>
        <th className="p-3">Prerequisites</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-border">
      {pageCourses.map((course) => (
        <tr key={course._id}>
          <td className="p-3 font-medium">{course.courseCode}</td>
          <td className="p-3">{course.name}</td>
          <td className="p-3">{course.creditHours}</td>
          <td className="p-3">
            {course.recommendedSemester
              ? `Semester ${course.recommendedSemester}`
              : '—'}
          </td>
          <td className="p-3">
            {course.prerequisites?.length
              ? course.prerequisites
                  .map((prerequisite) => prerequisite.courseCode)
                  .join(', ')
              : 'None'}
          </td>
        </tr>
      ))}
    </tbody>
 </table>
</div>
)}
</PaginatedRows>
</Card>
)}
            {/* ── Curriculum Progress and Course Matrix ── */}
{(
  inStudentWorkspace ||
  !location.pathname.startsWith('/advisor/') ||
  true
) && (
  <div className="space-y-5">
                    {/* Fixed Upcoming Terms Summary Header */}
                    <div
  className={
    advisorWorkspace
    ? 'hidden'
    : 'space-y-2'
  }
>
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <GraduationCap className="size-3.5 text-primary" />
                                Graduation planning timeline
                            </span>
                            <span className="text-xs font-semibold">
                                {unassignedCourses.length === 0 ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-bold">
                                        <Check className="size-3.5" /> {refined && remainingCourses.length === 0 ? "No courses to assign" : `${refined && remainingCourses.length === 1 ? "" : "All "}${remainingCountLabel} assigned`}
                                    </span>
                                ) : (
                                    <span className="text-amber-600 dark:text-amber-400 font-bold">
                                        {unassignedCourses.length} of {remainingCountLabel} unassigned
                                    </span>
                                )}
                            </span>
                        </div>

                        <div className={refined ? "coordinator-advising-term-grid" : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"}>
                            {upcomingTerms.map((term) => {
                                const stat = termStats.get(String(term._id)) || { totalCredits: 0, courseCount: 0, limit: 24, exceedsLimit: false };
                                return (
                                    <Card
                                        key={term._id}
                                        data-over-limit={refined && stat.exceedsLimit || undefined}
                                        className={`coordinator-advising-term-card p-3 space-y-2 transition-all ${
                                            stat.exceedsLimit
                                                ? 'border-destructive/60 bg-destructive/5'
                                                : stat.totalCredits > 0
                                                ? 'border-primary/40 bg-primary/5'
                                                : 'border-border bg-card'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-1">
                                            <div>
                                                <h4 className="font-bold text-xs text-foreground leading-tight">
                                                    {term.academicYear} · {term.season}
                                                </h4>
                                                <span className="text-[10px] text-muted-foreground">
                                                    {term.season === 'SUMMER' ? (
                                                        <span className="text-amber-600 dark:text-amber-400 font-semibold">Summer Session</span>
                                                    ) : term.semesterNumber === 10 ? (
                                                        <span className={refined ? "coordinator-advising-final-term font-bold" : "text-blue-600 dark:text-blue-400 font-bold"}>Semester 10 (Final)</span>
                                                    ) : (
                                                        `Semester ${term.semesterNumber}`
                                                    )}
                                                </span>
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className={`font-mono text-[10px] px-1.5 py-0 ${
                                                    stat.exceedsLimit
                                                        ? 'border-destructive text-destructive font-bold'
                                                        : stat.totalCredits > 0
                                                        ? refined ? 'coordinator-advising-credit-badge font-semibold' : 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-semibold'
                                                : 'text-muted-foreground'
                                                }`}
                                            >
                                                {stat.totalCredits} / {stat.limit} Cr.
                                            </Badge>
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                            <span>{refined ? `${countWithNoun(stat.courseCount, 'course')} placed` : `${stat.courseCount} course(s) placed`}</span>
                                        </div>
                                        {refined && <CreditUtilization assigned={stat.totalCredits} limit={stat.limit} exceeded={stat.exceedsLimit} />}
                                    </Card>
                                );
                            })}
                        </div>
                    </div>

                    {/* Table Matrix */}
                    <Card className={advisorWorkspace ? "advisor-graduation-course-card advisor-graduation-unified-table" : "p-5 space-y-4"}>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
                            <div className="space-y-0.5">
                                <h2 className="text-base font-bold flex items-center gap-2 text-foreground">
                                    {!advisorWorkspace && <BookOpen className="size-4 text-primary" />}
                                    Remaining Degree Requirements ({remainingCourses.length} {advisorWorkspace ? "courses" : "Total"})
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    {advisorWorkspace && isSubmitted
                                        ? 'Review saved course assignments. This plan is read-only.'
                                        : refined && (isSubmitted || isCoordinator)
                                        ? 'Review the target academic terms for courses required by Semester 10.'
                                        : 'Select courses to include in the chosen academic term.'}
                                </p>
                            </div>

                            {!advisorWorkspace && (
                                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                    {/* Search */}
    <div className="relative flex-1 min-w-[220px]">
        <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />

        <input
            type="search"
            placeholder="Search courses by code or name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-md border border-border bg-background pl-8 pr-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
    </div>
                                </div>
                            )}
                        </div>
                        {advisorWorkspace && (
                            <div className="guc-directory-controls acl-directory-controls">
                                <section className="guc-directory-filter-panel" aria-label="Search and filter graduation courses">
                                    <div className="guc-directory-toolbar">
                                        <DirectorySearch id="graduation-courses" state={directoryState}
                                            dispatch={dispatchCourseDirectory} placeholder="Search courses by code or name..."
                                            ariaLabel="Search graduation courses" />
                                        <DirectoryFilters id="graduation-courses" state={directoryState}
                                            dispatch={dispatchCourseDirectory}
                                            fields={[
                                                ['courseFilter', 'Course view', 'All courses'],
                                                ['semesterFilter', 'Recommended semester', 'All semesters'],
                                            ]}
                                            options={{
                                                courseFilter: [
                                                    { value: 'SELECTED', label: isSubmitted ? 'Assigned to this term' : 'Selected this term' },
                                                    { value: 'UNASSIGNED', label: 'Unassigned courses' },
                                                ],
                                                semesterFilter: Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` })),
                                            }} />
                                        <DirectorySort value={courseSort} onChange={setCourseSort} options={[
                                            { value: 'DEFAULT', label: 'Original order' },
                                            { value: 'CODE', label: 'Course code' },
                                            { value: 'SEMESTER', label: 'Recommended semester' },
                                        ]} />
                                    </div>
                                </section>
                            </div>
                        )}

                        <div className={advisorWorkspace ? "guc-directory-results acl-directory-sheet advisor-graduation-results" : "contents"}>
                        <PaginatedRows integrated={refined} pageSize={advisorWorkspace ? coursePageSize : 20} key={advisorWorkspace ? JSON.stringify([studentId, searchTerm, courseFilter, semesterFilter, courseSort, activeDisplayTermId, coursePageSize]) : `${studentId}:${searchTerm}`} rows={filteredCourses} itemLabel={refined && filteredCourses.length === 1 ? "course" : "courses"} ariaLabel="Graduation plan course pagination">
                          {pageCourses => advisorWorkspace && isSubmitted ? (
                            <TableWithoutCheckboxes
                                columns={[
                                    { key: 'courseCode', label: 'Course Code' },
                                    { key: 'name', label: 'Course Name', render: (course) => <div className="advisor-graduation-course-name"><div>{course.name}</div>{renderCourseStatus(course)}</div> },
                                    { key: 'creditHours', label: 'Credits' },
                                    { key: 'recommendedSemester', label: 'Recommended Semester', render: (course) => course.recommendedSemester ? `Sem ${course.recommendedSemester}` : '—' },
                                    { key: 'offeringSeasons', label: 'Offering Seasons', render: (course) => course.offeringSeasons?.join(', ') || 'Any' },
                                    { key: 'prerequisites', label: 'Prerequisites', render: (course) => course.prerequisites?.map((p) => p.courseCode).join(', ') || 'None' },
                                    { key: 'targetTerm', label: 'Target Academic Term', render: (course) => {
                                        const assignment = assignmentByCourseId.get(String(course._id));
                                        const term = termsById.get(String(assignment?.targetAcademicTermId));
                                        return <Badge variant="outline">{assignment?.fulfillmentType === 'APPROVED_EXIT_EXAM' ? 'Approved Exit Exam' : term ? `${term.academicYear} · ${term.season}` : 'Unassigned'}</Badge>;
                                    } },
                                ]}
                                rows={pageCourses}
                                getRowId={(course) => String(course._id)}
                                emptyMessage="No remaining courses match your search."
                                scrollLabel="Remaining degree requirements table"
                            />
                          ) : <div className={refined
  ? "coordinator-advising-plan-table overflow-x-auto"
  : advisorWorkspace ? "advisor-graduation-table-scroll overflow-x-auto" : "overflow-x-auto rounded-lg border border-border"
}
                            role={refined ? "region" : undefined} aria-label={refined ? "Remaining degree requirements table" : undefined}
                            tabIndex={refined ? 0 : undefined}>
                            <table className="w-full text-left text-xs">
                               <thead
  className={
    advisorWorkspace
      ? "[&>tr>th]:!bg-[var(--color-table-header)] [&>tr>th]:!text-[var(--color-on-dark)]"
      : refined
        ? undefined
        : "bg-muted/50 text-foreground"
  }
>
  <tr className={refined
    ? "border-b border-border text-[11px] text-muted-foreground uppercase font-semibold"
    : "text-sm font-semibold"
  }>
  {!inStudentWorkspace &&
  location.pathname.startsWith('/advisor/') &&
  !isSubmitted && (
    <th className="p-3 text-center">Include</th>
)}
    <th className={refined ? "pb-3 pr-3" : "p-3 text-center"}>
      {refined ? "Code" : "Course Code"}
    </th>
    <th className={refined ? "pb-3 pr-4" : "p-3 text-center"}>
      Course Name
    </th>
    {refined && (
      <th scope="col" className="coordinator-advising-course-status">
        Academic Flags
      </th>
    )}
    <th className={refined ? "pb-3 pr-3 text-center" : "p-3 text-center"}>
      {refined ? "Cr." : "Credits"}
    </th>
    <th className={refined ? "pb-3 pr-3 text-center" : "p-3 text-center"}>
      {refined ? "Rec. Sem" : "Recommended Semester"}
    </th>
    <th className={refined ? "pb-3 pr-3" : "p-3 text-center"}>
      Offering Seasons
    </th>
    <th className={refined ? "pb-3 pr-4" : "p-3 text-center"}>
      Prerequisites
    </th>
    <th className={refined ? "coordinator-advising-target-term" : "p-3 text-center min-w-[220px]"}>
      {!inStudentWorkspace &&
location.pathname.startsWith('/advisor/') &&
!isSubmitted
    ? 'Assignment Status'
    : 'Target Academic Term'}
    </th>
  </tr>
</thead>
                                <tbody className="divide-y divide-border/60">
                                    {filteredCourses.length === 0 ? (
                                        <tr>
                                            <td colSpan={refined || (advisorWorkspace && !isSubmitted) ? 8 : 7} className="py-8 text-center text-muted-foreground">
                                                No remaining courses match your search.
                                            </td>
                                        </tr>
                                    ) : (
                                        pageCourses.map((course) => {
                                            const currentAssignment = assignmentByCourseId.get(String(course._id));
                                            const selectedTermId = currentAssignment?.targetAcademicTermId;
                                            const isExitExam = currentAssignment?.fulfillmentType === 'APPROVED_EXIT_EXAM';
                                            const hasApprovedExitExam = approvedExitExamCourseMap.has(String(course._id));

                                            const currentValue = isExitExam ? 'APPROVED_EXIT_EXAM' : (selectedTermId || 'UNASSIGNED');
                                            const isAdvisorWorkspace =
    !inStudentWorkspace &&
    location.pathname.startsWith('/advisor/') &&
    !isSubmitted;

const activeTermId = activeDisplayTermId;

const isIncluded =
    String(selectedTermId) === activeTermId &&
    !!activeTermId &&
    !isExitExam;

                                            const courseStatus = renderCourseStatus(course);

                                            return (
                                              <tr
  key={course._id}
  className={
    refined
        ? `transition-colors hover:bg-muted/30 ${
            currentValue !== 'UNASSIGNED' ? 'bg-primary/[0.02]' : ''
          }`
        : 'border-b border-border even:bg-muted/30 transition-colors hover:bg-muted/50'
  }
>{isAdvisorWorkspace && (
    <td className="p-3 text-center">
        <input
            type="checkbox"
            checked={isIncluded}
            disabled={
                !activeTermId ||
                lockedCourseIds.has(String(course._id)) ||
                isExitExam
            }
            onChange={(e) =>
                handleSelectTerm(
                    course._id,
                    e.target.checked
                        ? activeTermId
                        : 'UNASSIGNED'
                )
            }
            aria-label={`Include ${course.name}`}
            className="advisor-graduation-include-checkbox"
        />
    </td>
)}
                                                    <td className="py-2.5 pr-3 font-mono font-bold text-primary">
                                                        {course.courseCode}
                                                    </td>
                                                    <td className="py-2.5 pr-4">
                                                        <div className="font-medium text-foreground">{course.name}</div>
                                                        {!refined && courseStatus}
                                                    </td>
                                                    {refined && <td className="coordinator-advising-course-status">
                                                        {courseStatus ?? <span className="text-muted-foreground">No flags</span>}
                                                    </td>}
                                                    <td className="py-2.5 pr-3 text-center font-mono text-muted-foreground font-semibold">
                                                        {course.creditHours}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-center font-mono text-muted-foreground">
                                                        {course.recommendedSemester ? `Sem ${course.recommendedSemester}` : '—'}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-muted-foreground font-mono">
                                                        {course.offeringSeasons?.join(', ') || 'Any'}
                                                    </td>
                                                    <td className="py-2.5 pr-4 text-muted-foreground font-mono">
                                                        {course.prerequisites?.length ? (
                                                            course.prerequisites.map((p) => p.courseCode).join(', ')
                                                        ) : (
                                                            <span className="text-muted-foreground/60">None</span>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5">
                                                      {isAdvisorWorkspace ? (
   <span className={`text-xs font-medium ${
    isIncluded
        ? 'advisor-graduation-included-pill'
        : !selectedTermId && !isExitExam
            ? 'advisor-graduation-unassigned-pill'
            : 'text-muted-foreground'
}`}>
        {isExitExam
            ? 'Approved Exit Exam'
            : isIncluded
                ? '✓ Included'
                : selectedTermId
                    ? `${termsById.get(String(selectedTermId))?.academicYear} · ${termsById.get(String(selectedTermId))?.season}`
                    : 'Unassigned'}
    </span>
) : isSubmitted ? (
                                                            <Badge variant="outline" className="font-medium text-xs">
                                                                {isExitExam
                                                                    ? 'Approved Exit Exam'
                                                                    : termsById.get(String(selectedTermId))
                                                                    ? `${termsById.get(String(selectedTermId)).academicYear} · ${termsById.get(String(selectedTermId)).season}`
                                                                    : 'Unassigned'}
                                                            </Badge>
                                                        ) : isCoordinator ? (
                                                            <AcademicTermSelect
                                                                disabled={lockedCourseIds.has(String(course._id))}
                                                                terms={[
                                                                    { _id: 'UNASSIGNED', label: '— Not Assigned —' },
                                                                    ...(lockedCourseIds.has(String(course._id)) ? upcomingTerms : editableTerms).map(term => ({
                                                                        ...term,
                                                                        _id: String(term._id),
                                                                        suffix: term.season === 'SUMMER'
                                                                            ? '(Summer - 10 Cr)'
                                                                            : term.semesterNumber === 10
                                                                                ? '(Sem 10)'
                                                                                : `(Sem ${term.semesterNumber})`,
                                                                    })),
                                                                    ...(hasMoreTerms && unassignedCourses.length > 0 ? [{ _id: 'ADD_TERM', label: 'Add another academic term…' }] : []),
                                                                    ...(hasApprovedExitExam
                                                                        ? [{ _id: 'APPROVED_EXIT_EXAM', label: 'Fulfill via Approved Exit Exam' }]
                                                                        : []),
                                                                ]}
                                                                value={currentValue}
                                                                onChange={value => handleSelectTerm(course._id, value)}
                                                            />
                                                        ) : (
                                                            <select
                                                                disabled={lockedCourseIds.has(String(course._id))}
                                                                title={lockedCourseIds.has(String(course._id)) ? 'Current semester is locked' : undefined}
                                                                value={currentValue}
                                                                onChange={(e) => handleSelectTerm(course._id, e.target.value)}
                                                                className={`w-full rounded-md border text-xs px-2.5 py-1.5 shadow-xs focus-visible:outline-none focus-visible:ring-1 transition-all ${
                                                                    currentValue === 'UNASSIGNED'
                                                                        ? 'border-border bg-background text-muted-foreground'
                                                                        : 'border-primary/50 bg-primary/5 text-primary font-semibold'
                                                                }`}
                                                            >
                                                                <option value="UNASSIGNED">— Not Assigned —</option>
                                                                {(lockedCourseIds.has(String(course._id)) ? upcomingTerms : editableTerms).map((term) => (
                                                                    <option key={term._id} value={term._id}>
                                                                        {term.academicYear} · {term.season}
                                                                        {term.season === 'SUMMER'
                                                                            ? ' (Summer - 10 Cr)'
                                                                            : term.semesterNumber === 10
                                                                            ? ' (Sem 10)'
                                                                            : ` (Sem ${term.semesterNumber})`}
                                                                    </option>
                                                                ))}
                                                                {hasMoreTerms && unassignedCourses.length > 0 && <option value="ADD_TERM">Add another academic term…</option>}
                                                                {hasApprovedExitExam && (
                                                                    <option value="APPROVED_EXIT_EXAM">
                                                                        Fulfill via Approved Exit Exam
                                                                    </option>
                                                                )}
                                                            </select>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                               </tbody>
</table>
</div>}
</PaginatedRows>
                        </div>
</Card>

{!inStudentWorkspace &&
    location.pathname.startsWith('/advisor/') &&
    !isSubmitted && (
        <Card className="advisor-graduation-submit-bar flex flex-row flex-wrap items-center justify-between gap-3 p-3">
            <div className="advisor-graduation-submit-status" role="status">
                {validationWarnings.length > 0 || unassignedCourses.length > 0 || exceedsOneYear ? (
                    <AlertTriangle aria-hidden="true" className="advisor-graduation-submit-warning size-5 shrink-0" />
                ) : (
                    <CheckCircle2 aria-hidden="true" className="text-guc-success size-5 shrink-0" />
                )}
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                        {validationWarnings.length > 0 || unassignedCourses.length > 0 || exceedsOneYear
                            ? 'Not ready for submission'
                            : 'Ready for submission'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {validationWarnings.length > 0
                            ? 'Resolve academic issues before submitting.'
                            : unassignedCourses.length > 0
                                ? 'Assign all remaining courses before submitting.'
                                : exceedsOneYear
                                    ? 'Plan exceeds one year. Save as a private draft only.'
                                    : 'Review your assignments before submitting for approval.'}
                    </p>
                </div>
            </div>
            <Button
                type="button"
                disabled={saving || deleting}
                onClick={() => { setExpandedOverviewTerms([]); setShowEmptyOverviewTerms(false); setShowFinalizeConfirm(true); }}
                className="gap-2"
            >
                {saving ? 'Validating…' : 'Review & Submit →'}
            </Button>

        </Card>
)}
</div>
)}
                {/* Exit Exam Request Dialog Modal (Req 108) */}
                {exitExamModalCourse && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                        <Card className="w-full max-w-lg p-6 space-y-4 shadow-xl animate-in fade-in zoom-in-95 duration-150">
                            <div className="space-y-1 border-b pb-3">
                                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                                    <FileCheck2 className="size-5 text-primary" />
                                    Request Exit Exam
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    For failed course: <strong className="text-foreground">{exitExamModalCourse.courseCode} — {exitExamModalCourse.name}</strong> ({exitExamModalCourse.creditHours} Cr.)
                                </p>
                            </div>

                            {exitExamError && (
                                <div className="rounded-md bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
                                    {exitExamError}
                                </div>
                            )}

                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                                    <span>Explanatory Reason / Justification (Required)</span>
                                    <span className="text-[11px] text-muted-foreground font-normal">Why it cannot be placed before graduation</span>
                                </label>
                                <textarea
                                    rows={4}
                                    value={exitExamReason}
                                    onChange={(e) => setExitExamReason(e.target.value)}
                                    placeholder="Explain why this failed course cannot be placed in the next Winter, Spring or Summer term (e.g., course not offered in upcoming sessions or no valid term placement remaining)..."
                                    className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setExitExamModalCourse(null)}
                                    disabled={exitExamSubmitting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={exitExamSubmitting || !exitExamReason.trim()}
                                    onClick={handleSubmitExitExam}
                                    className="gap-1.5"
                                >
                                    {exitExamSubmitting && <RefreshCw className="size-3.5 animate-spin" />}
                                    Submit Request to Coordinator
                                </Button>
                            </div>
                        </Card>
                    </div>
                )}
        </main>
    );
}

export default GraduationPlanPage;
