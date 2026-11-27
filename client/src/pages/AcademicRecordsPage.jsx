import AcademicTermSelect from '@/components/ui/AcademicTermSelect.jsx';
import './student-academic-records-pagination.css';
import './coordinator-advising-details.css';
import { lazy, Suspense, useState } from 'react';
import { Navigate, useLocation, useMatch, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import {
    BookOpen,
    Calendar,
    CheckCircle2,
    FileText,
    GraduationCap,
    Layers,
    ListFilter,
    Mail,
} from 'lucide-react';

import {
    getAcademicHistory,
    getAdvisingStudent,
    getTranscript,
} from '../api/advisingStudents.js';

import {
    revalidatingIdentity,
    useDirectoryResource,
    useRevalidatingResource,
} from '../features/advising-directory/useDirectoryResource.js';
import { useAuth } from '../context/useAuth';
import { ResourceFreshnessNote } from '@/components/shared/ResourceFreshnessNote.jsx';
import { StudentBreadcrumbs } from '../features/advising-directory/StudentBreadcrumbs.jsx';
import { Button } from '@/components/ui/button';
import ScheduleStatusBadge from '@/components/advising/ScheduleStatusBadge.jsx';
import { SkeletonLine } from '../features/student-scheduling/SchedulingContentSkeleton.jsx';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import AdvisorPageHeader from '@/components/advising/AdvisorPageHeader.jsx';
import { Badge } from '@/components/ui/badge';
import { AcademicRecordsError, AcademicRecordsLoading, StudentCurrentCoursesLoading } from '../features/advising-directory/AcademicRecordsSection.jsx';
import { groupRemainingCourses } from '../features/advising-directory/courseGrouping.js';
import { resolveTranscriptYear } from '../features/academic-records/resolveTranscriptYear.js';
import { CompletedCoursesSection } from '../features/advising-directory/CompletedCoursesSection.jsx';
import { Transcript } from '../features/advising-directory/Transcript.jsx';
import StudentRegisteredCoursesPage from './StudentRegisteredCoursesPage.jsx';
import StudentRemainingCoursesSection from '../features/academic-records/StudentRemainingCoursesSection.jsx';

import {
    displayStatus,
    displayValue,
} from '../features/advising-directory/presentation.js';

const RegisteredCoursesSection = lazy(() =>
    import('../features/advising-directory/RegisteredCoursesSection.jsx').then((m) => ({
        default: m.RegisteredCoursesSection,
    }))
);

const RemainingRequirementsSection = lazy(() =>
    import('../features/advising-directory/RemainingRequirementsSection.jsx').then((m) => ({
        default: m.RemainingRequirementsSection,
    }))
);

const ElectiveChoicesSection = lazy(() =>
    import('../features/advising-directory/ElectiveChoicesSection.jsx').then((m) => ({
        default: m.ElectiveChoicesSection,
    }))
);

// Staff-only sections stay split; the sections every student tab renders are bundled with the page
// so opening Academic Records does not wait for a second chunk after its data arrives.
const MandatoryCourseCandidatesPage = lazy(() => import('./MandatoryCourseCandidatesPage.jsx'));
const CoordinatorAdvisingCurrentCoursesSection = lazy(() => import('../features/academic-records/CoordinatorAdvisingCurrentCoursesSection.jsx'));
const EligibleCoursesPanel = lazy(() =>
    import('../features/student-scheduling/EligibleCoursesPanel.jsx').then((m) => ({
        default: m.EligibleCoursesPanel,
    }))
);

const courseSections = {
    registration: RegisteredCoursesSection,
    completed: CompletedCoursesSection,
    audit: RemainingRequirementsSection,
    electives: ElectiveChoicesSection,
};

const loadHistory = (key, signal) => {
    const { studentId, termId, overview } = JSON.parse(key);

    return getAcademicHistory(studentId, {
        signal,
        termId,
        overview,
    });
};

const loadAdvisorProfile = (id, signal) => getAdvisingStudent(id, { signal });

const loadTranscript = (key, signal) => {
    const { studentId, year } = JSON.parse(key);

    return getTranscript(studentId, year, {
        signal,
    });
};

export function AcademicRecordsPage({ inStudentWorkspace = false, workspaceSection = 'academic-records' }) {
    const { studentId = 'me' } = useParams();
    const { user } = useAuth();
    const { pathname } = useLocation();
    const studentWorkspace = useOutletContext();
    const refined = studentWorkspace?.coordinatorAdvising;
    const sharedPresentation = refined || studentWorkspace?.coordinatorNormal;

    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);

    const requestedYear = params.get('year') || '';
    const termId = params.get('termId') || '';
    const transcriptWorkspace = inStudentWorkspace && workspaceSection === 'transcript';
    const isCoordinator = pathname.startsWith('/coordinator/');
    const advisorAcademicRecords = pathname.startsWith('/advisor/') && !inStudentWorkspace;
    const advisorProfile = useDirectoryResource(loadAdvisorProfile, advisorAcademicRecords ? studentId : null, retry);

    const defaultTab = requestedYear ? 'transcript' : 'registration';
    const requestedTab = params.get('tab');
    const mandatoryTab = 'mandatory-courses';
    const eligibleCoursesTab = 'eligible-courses';
    const coordinatorAcademicRecords = isCoordinator && inStudentWorkspace && !transcriptWorkspace;
    // Coordinator Academic Records contains its own Transcript sub-tab for BOTH student types.
    // The parent Student Details page redirects legacy /transcript bookmarks here.
    const isDegreeTab = (id) =>
        (Object.hasOwn(courseSections, id) && (!inStudentWorkspace || id !== 'electives'))
        || ((coordinatorAcademicRecords || advisorAcademicRecords) && [mandatoryTab, eligibleCoursesTab].includes(id));
    const requestedActiveTab = transcriptWorkspace ? 'transcript'
        : requestedTab === 'transcript' && inStudentWorkspace && !coordinatorAcademicRecords ? 'registration'
        : requestedTab === 'transcript' || isDegreeTab(requestedTab) ? requestedTab
        : inStudentWorkspace ? 'registration' : defaultTab;
    const previousDegreeTab = params.get('degreeTab');

    const studentRecordsRoute = useMatch('/student/academic-records');
    const ownAdvisingRecords = !inStudentWorkspace && Boolean(studentRecordsRoute);
    // Fetch only student identity and attended years on initial load. The full
    // curriculum/history query is needed only when viewing Remaining Courses.
    // A student's own records show saved data while revalidating; staff views are unchanged.
    const cacheIdentity = revalidatingIdentity(user);
    const historyKey = JSON.stringify({ studentId, ...(ownAdvisingRecords ? { overview: true } : {}) });
    const staffHistory = useDirectoryResource(loadHistory, ownAdvisingRecords ? null : historyKey, retry);
    const ownHistory = useRevalidatingResource(loadHistory, ownAdvisingRecords ? historyKey : null, retry,
        { identity: cacheIdentity, resource: 'academic-history' });
    const history = ownAdvisingRecords ? ownHistory : staffHistory;
    const auditHistory = useRevalidatingResource(
        loadHistory,
        ownAdvisingRecords && ['audit', 'completed'].includes(requestedActiveTab)
            ? JSON.stringify({ studentId }) : null,
        retry,
        { identity: cacheIdentity, resource: 'academic-history' }
    );

    const student = history.value?.data;
    // Consolidation is only for advising students in their own student portal.
    const consolidatedStudent = ownAdvisingRecords && student?.studentType === 'ADVISING';
    // Reuse the same layout and sections for Coordinator Normal and Advising students.
    // Parent workspace data resolves the type during the academic-history skeleton.
    const coordinatorStudentRecords = coordinatorAcademicRecords
        && ['NORMAL', 'ADVISING'].includes(student?.studentType ?? studentWorkspace?.student?.studentType);
    const staffRecords = coordinatorStudentRecords || advisorAcademicRecords;
    const consolidatedRecords = consolidatedStudent || staffRecords;
    const advisingTabs = ['registration', 'completed', 'audit', mandatoryTab, eligibleCoursesTab, 'transcript'];
    const activeTab = (coordinatorAcademicRecords || advisorAcademicRecords) && requestedActiveTab === 'completed'
        ? 'transcript'
        : advisorAcademicRecords && requestedActiveTab === 'electives'
            ? 'audit'
        : consolidatedRecords && !advisingTabs.includes(requestedActiveTab)
            ? 'registration' : requestedActiveTab;
    const availableYears = student?.availableYears ?? [];
    const year = resolveTranscriptYear(requestedYear, availableYears, inStudentWorkspace || consolidatedStudent || advisorAcademicRecords);
    const canSelectRegistrationTerm = isCoordinator && Boolean(student);
    const selectedTermRegistration = useDirectoryResource(
        loadHistory,
        !coordinatorStudentRecords && canSelectRegistrationTerm && activeTab === 'registration' && termId && termId !== student.selectedTermId
            ? JSON.stringify({ studentId, termId })
            : null,
        retry
    );
    const courseHistory = selectedTermRegistration.status === 'success'
        ? selectedTermRegistration.value.data
        : student;

    const transcriptKey = activeTab === 'transcript' && year && history.status === 'success'
        ? JSON.stringify({
              studentId,
              year,
          })
        : null;
    const staffTranscript = useDirectoryResource(loadTranscript, ownAdvisingRecords ? null : transcriptKey, retry);
    const ownTranscript = useRevalidatingResource(loadTranscript, ownAdvisingRecords ? transcriptKey : null, retry,
        { identity: cacheIdentity, resource: 'transcript' });
    const transcript = ownAdvisingRecords ? ownTranscript : staffTranscript;
    // The page-level refresh state the student sees: the least-fresh visible resource.
    const ownFreshness = [ownHistory, auditHistory, ownTranscript].map((item) => item.freshness);
    const pageFreshness = ['refresh-failed', 'stale', 'refreshing'].find((state) => ownFreshness.includes(state));
    const failedResource = [ownHistory, auditHistory, ownTranscript].find((item) => item.freshness === 'refresh-failed');

    const refresh = () =>
        setRetry((value) => value + 1);

    function select(key, value) {
        const next = new URLSearchParams(params);

        if (value) {
            next.set(key, value);
        } else {
            next.delete(key);
        }

        setParams(next);
    }

    function switchTab(tab) {
        const next = new URLSearchParams(params);
        next.set('tab', tab);
        setParams(next);
    }

    const error =
        history.error ||
        transcript.error;

    const accessDenied = [401, 403].includes(
        error?.response?.status
    );

    const remainingGroups = (ownAdvisingRecords ? auditHistory.value?.data : student)?.remainingCourses
        ? groupRemainingCourses((ownAdvisingRecords ? auditHistory.value?.data : student).remainingCourses)
        : { nonElectives: [], electives: [] };

    const registeredCount = selectedTermRegistration.status === 'idle' || selectedTermRegistration.status === 'success'
        ? (courseHistory?.plannedCourses ?? courseHistory?.currentCourses)?.length ?? 0 : null;
    const completedCount = (ownAdvisingRecords ? auditHistory.value?.data : student)?.completedCourses?.length ?? 0;
    const nonElectivesCount = remainingGroups.nonElectives.length;
    const electivesCount = remainingGroups.electives.length;
    const yearsCount = availableYears.length;

    const views = [
        { id: 'registration', label: 'Current Registration', icon: Calendar, count: registeredCount, countTone: 'primary' },
        { id: 'completed', label: 'Completed Courses', icon: CheckCircle2, count: completedCount, countTone: 'success' },
        { id: 'audit', label: 'Remaining Core Courses', icon: BookOpen, count: nonElectivesCount },
        ...(!inStudentWorkspace ? [{ id: 'electives', label: 'Elective Choices', icon: ListFilter, count: electivesCount }] : []),
        ...(advisorAcademicRecords ? [
            { id: mandatoryTab, label: 'Mandatory Courses', icon: GraduationCap },
            { id: eligibleCoursesTab, label: 'Eligible Courses', icon: ListFilter },
        ] : []),
        { id: 'transcript', label: 'Official Transcript', icon: FileText, count: yearsCount ? `${yearsCount} yrs` : null },
    ];
    const studentViews = [
        { id: 'registration', label: 'Current Courses', icon: Calendar },
        { id: 'completed', label: 'Completed Courses', icon: CheckCircle2, count: completedCount || null },
        { id: 'audit', label: 'Remaining Courses', icon: BookOpen, count: nonElectivesCount },
        { id: 'transcript', label: 'Transcript', icon: FileText, count: yearsCount ? `${yearsCount} yrs` : null },
    ];
    const CourseSection = !consolidatedRecords && Object.hasOwn(courseSections, activeTab)
        ? courseSections[activeTab]
        : null;

    const staffPortal = pathname.startsWith('/coordinator/')
        ? 'coordinator'
        : pathname.startsWith('/advisor/') ? 'advisor' : null;
    const backPath = staffPortal && studentId !== 'me'
        ? `/${staffPortal}/students/${encodeURIComponent(studentId)}`
        : null;
    const scheduleQuery = new URLSearchParams();
    if (courseHistory?.selectedTermId) scheduleQuery.set('termId', courseHistory.selectedTermId);
    if (params.has('returnTo')) scheduleQuery.set('returnTo', params.get('returnTo'));
    const scheduleReviewPath = backPath && courseHistory?.studentType === 'ADVISING' && courseHistory.selectedTermId
        ? `${backPath}/scheduling-review?${scheduleQuery}`
        : null;

    const recordContent = <>
        {activeTab === 'registration' && !coordinatorStudentRecords && canSelectRegistrationTerm && student.availableTerms?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <AcademicTermSelect
                    id="academic-records-term"
                    terms={[
                        { _id: '', label: 'Current term' },
                        ...student.availableTerms.map(term => ({ ...term, _id: String(term.id) })),
                    ]}
                    value={termId || student.selectedTermId || ''}
                    onChange={id => select('termId', id)}
                />
            </div>
        )}

        <Suspense fallback={<AcademicRecordsLoading studentSection={consolidatedRecords ? activeTab : null} refined={refined} mandatoryTable={staffRecords} />}>
            {activeTab === mandatoryTab && <MandatoryCourseCandidatesPage key={studentId} inStudentWorkspace inDegreeProgress />}
            {activeTab === eligibleCoursesTab && (
                <div className="space-y-3">
                    <section className="acl-mandatory-controls rounded-xl border border-border bg-card">
                        <header className="acl-mandatory-summary-line">
                            <div>
                                <h3><BookOpen aria-hidden="true" size={22} /> Eligible courses</h3>
                                <p>Other courses the student can take in the selected term. Required courses are shown separately.</p>
                            </div>
                        </header>
                        <div className="acl-mandatory-term">
                            <AcademicTermSelect
                                id="eligible-courses-term"
                                terms={(student?.availableTerms ?? []).map(term => ({ ...term, _id: String(term.id) }))}
                                value={termId || student?.selectedTermId || ''}
                                onChange={(id) => select('termId', id)}
                            />
                        </div>
                    </section>
                    <EligibleCoursesPanel
                        key={`${studentId}-${termId || student?.selectedTermId || ''}`}
                        studentId={studentId}
                        termId={termId || student?.selectedTermId || ''}
                        readOnly
                        showReadOnlyHeader={false}
                    />
                </div>
            )}
            {consolidatedStudent && activeTab === 'registration' && (
                <StudentRegisteredCoursesPage embedded scheduleState={student?.scheduleState} embeddedStudentId={student?.studentId} />
            )}
            {staffRecords && activeTab === 'registration' && (
                <CoordinatorAdvisingCurrentCoursesSection key={`${studentId}-${termId}`}
                    studentId={studentId} history={student} selectedTermId={termId}
                    onSelectTerm={(id) => select('termId', id)}
                    advisorReviewBase={advisorAcademicRecords ? backPath : null} />
            )}
            {consolidatedRecords && activeTab === 'completed' && (
                <CompletedCoursesSection
                    key={studentId}
                    history={consolidatedStudent ? auditHistory.value?.data : student}
                    loading={consolidatedStudent ? auditHistory.status === 'loading' : history.status === 'loading'}
                    error={consolidatedStudent ? auditHistory.status === 'error' : history.status === 'error'}
                    onRetry={refresh} showCount={false} refined={sharedPresentation || advisorAcademicRecords}
                    viewportPagination={consolidatedStudent} />
            )}
            {consolidatedRecords && activeTab === 'audit' && (
                <StudentRemainingCoursesSection
                    history={consolidatedStudent ? auditHistory.value?.data : student}
                    loading={consolidatedStudent ? auditHistory.status === 'loading' : history.status === 'loading'}
                    error={consolidatedStudent ? auditHistory.status === 'error' : history.status === 'error'}
                    onRetry={refresh} refined={sharedPresentation || advisorAcademicRecords} />
            )}
            {CourseSection && (
                <CourseSection
                    key={studentId}
                    history={courseHistory}
                    loading={history.status === 'loading' || selectedTermRegistration.status === 'loading'}
                    error={history.status === 'error' || selectedTermRegistration.status === 'error'}
                    onRetry={refresh}
                    showCount={false}
                    embedded={inStudentWorkspace}
                    scheduleReviewPath={activeTab === 'registration' ? scheduleReviewPath : null}
                />
            )}
            {activeTab === 'transcript' && history.status === 'loading' && <AcademicRecordsLoading studentSection={consolidatedRecords ? 'transcript' : null} />}
            {activeTab === 'transcript' && history.status === 'error' && (
                <AcademicRecordsError onRetry={refresh}>
                    Unable to load academic records.
                </AcademicRecordsError>
            )}
            {activeTab === 'transcript' && history.status === 'success' && (
                <Transcript
                    key={`${studentId}-${year}`}
                    studentId={studentId}
                    availableYears={availableYears}
                    pageSize={inStudentWorkspace || advisorAcademicRecords ? 10 : undefined}
                    selectedYear={year}
                    studentConsolidated={consolidatedRecords}
                    refined={sharedPresentation || advisorAcademicRecords}
                    onSelectYear={(value) => select('year', value)}
                    transcript={transcript.value?.data}
                    loading={transcript.status === 'loading'}
                    error={transcript.status === 'error'}
                    onRetry={refresh}
                />
            )}
        </Suspense>
    </>;

    // Preserve the same Advising Student tab structure during initial loading.
    if (ownAdvisingRecords && history.status === 'loading') {
        return <div className="academic-records-page academic-records-page--advising-student space-y-3 px-4 pb-4 text-foreground sm:px-8">
            <AdvisingStudentRecordsHeading student={student} loading />
            <div className="academic-records-layout">
                <DirectoryTabs views={studentViews} selectedId={activeTab} onSelect={switchTab}
                    label="Academic records sections" variant="academic" />
                {/* Same column wrapper as the loaded layout. */}
                <div className="min-w-0 space-y-3">
                    {activeTab === 'registration'
                        ? <StudentCurrentCoursesLoading />
                        : <AcademicRecordsLoading studentSection={activeTab} />}
                </div>
            </div>
        </div>;
    }

    if (coordinatorStudentRecords) {
        const coordinatorTabs = [
            ...studentViews.filter(view => !['completed', 'transcript'].includes(view.id)),
            { id: mandatoryTab, label: 'Mandatory Courses', icon: GraduationCap },
            { id: eligibleCoursesTab, label: 'Eligible Courses', icon: ListFilter },
            studentViews.find(view => view.id === 'transcript'),
        ];
        const heading = <AdvisingStudentRecordsHeading inlineMetrics student={student ?? (sharedPresentation ? studentWorkspace.student : undefined)} />;
        const tabs = <DirectoryTabs views={coordinatorTabs} selectedId={activeTab} onSelect={switchTab}
            label="Academic records sections" variant="academic" />;
        return <div className="academic-records-page academic-records-page--advising-student academic-records-page--coordinator-advising space-y-3">
            {sharedPresentation ? <div className="coordinator-advising-records-header">
                {heading}
                {!accessDenied && tabs}
            </div> : heading}
            {accessDenied ? <AcademicRecordsError onRetry={refresh}>
                {error?.response?.data?.error?.message || 'Access denied.'}
            </AcademicRecordsError> : <div className="academic-records-layout">
                {!sharedPresentation && tabs}
                <div className="min-w-0 space-y-3">
                    {history.status === 'loading'
                        ? <AcademicRecordsLoading studentSection={activeTab} refined={refined} mandatoryTable={staffRecords} />
                        : recordContent}
                </div>
            </div>}
        </div>;
    }

    // Match the Coordinator presentation, keeping Advisor-only information reachable.
    if (advisorAcademicRecords) {
        const mainTabs = [
            ...studentViews.filter(view => !['completed', 'transcript'].includes(view.id)),
            { id: mandatoryTab, label: 'Mandatory Courses', icon: GraduationCap },
            { id: eligibleCoursesTab, label: 'Eligible Courses', icon: ListFilter },
            studentViews.find(view => view.id === 'transcript'),
        ];
        const profile = advisorProfile.value?.data;
        const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
        return <div className="coordinator-profile-workspace coordinator-profile-redesign coordinator-advising-details">
            <section className="student-workspace-header coordinator-profile-identity-card print:hidden">
                <div className="student-workspace-identity">
                    <StudentBreadcrumbs directoryPath="/advisor/students"
                        studentName={student?.studentNumber} studentPath={backPath} />
                    {!accessDenied && (student ? <>
                        <div className="student-workspace-person">
                            <span className="student-workspace-avatar" aria-hidden="true">{initials}</span>
                            <div><h1>{student.fullName}</h1>
                                <p>{[student.studentNumber, student.gucEmail].filter(Boolean).join(' · ')}</p></div>
                            <div className="student-workspace-status">
                                {profile?.scheduleStatus && <ScheduleStatusBadge status={profile.scheduleStatus} />}
                                <p>Advising student</p>
                            </div>
                        </div>
                        <details className="mt-3 text-sm">
                            <summary className="cursor-pointer text-muted-foreground">Student academic details</summary>
                            <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                                {[
                                    ['Current Semester', student.currentSemester == null ? '—' : `Sem ${student.currentSemester}`],
                                    ['Academic Standing', displayStatus(student.academicStanding)],
                                    ['Academic Advisor', student.advisor?.fullName || 'Unassigned'],
                                    ['Faculty', displayValue(student.faculty)],
                                    ['Major', displayValue(student.major)],
                                ].map(([label, value]) => <div key={label} className="min-w-0">
                                    <dt className="text-muted-foreground">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd>
                                </div>)}
                            </dl>
                        </details>
                    </> : history.status === 'loading' ? <div className="student-workspace-person" aria-hidden="true">
                        <SkeletonLine width="3rem" height={48} /><div className="space-y-2"><SkeletonLine width="min(20rem, 80%)" height={24} /><SkeletonLine width="min(24rem, 90%)" /></div>
                    </div> : null)}
                </div>
            </section>
            <section className="coordinator-profile-content">
                <div className="academic-records-page academic-records-page--advising-student academic-records-page--coordinator-advising space-y-3">
                    <div className="coordinator-advising-records-header">
                        <AdvisingStudentRecordsHeading inlineMetrics student={student} />
                        {!accessDenied && <DirectoryTabs views={mainTabs} selectedId={activeTab}
                            onSelect={switchTab} label="Academic records sections" variant="academic" />}
                    </div>
                    {accessDenied || history.status === 'error' ? <AcademicRecordsError onRetry={refresh}>
                        {error?.response?.data?.error?.message || 'Unable to load academic records.'}
                    </AcademicRecordsError> : <div className="academic-records-layout">
                        <div className="min-w-0 space-y-3">
                            {history.status === 'loading'
                                ? <AcademicRecordsLoading studentSection={activeTab} refined mandatoryTable />
                                : recordContent}
                        </div>
                    </div>}
                </div>
            </section>
        </div>;
    }

    if (inStudentWorkspace) {
        // Preserve legacy separate transcripts for other workspace contexts only.
        if (!coordinatorAcademicRecords && !transcriptWorkspace &&
            (requestedTab === 'transcript' || (requestedYear && !requestedTab))) {
            const next = new URLSearchParams(params);
            next.delete('tab');
            next.delete('degreeTab');
            const query = next.toString();
            const to = `${pathname.replace(/\/academic-records\/?$/, '/transcript')}${query ? `?${query}` : ''}`;
            return <Navigate to={to} replace />;
        }

        const progressLabels = {
            registration: 'Current courses',
            completed: 'Completed courses',
            audit: 'Remaining courses',
        };
        const progressTabs = views.filter(view => view.id !== 'transcript').map(({ id, count }) => ({
            id, label: progressLabels[id], count: count || null,
        }));

        progressTabs.push({ id: mandatoryTab, label: 'Mandatory courses', count: null });
        if (coordinatorAcademicRecords) {
            progressTabs.push({ id: eligibleCoursesTab, label: 'Eligible courses', count: null });
        }

        if (transcriptWorkspace) {
            return <div className="workspace-academic-records">
                <header className="student-workspace-heading workspace-records-heading">
                    <h2>Yearly transcript</h2>
                </header>
                {accessDenied ? <AcademicRecordsError onRetry={refresh}>
                    {error.response.data?.error?.message || 'Access denied.'}
                </AcademicRecordsError> : recordContent}
            </div>;
        }

        return <div className="workspace-academic-records">
            <header className="student-workspace-heading workspace-records-heading">
                <h2>Academic records</h2>
            </header>
            {accessDenied ? <AcademicRecordsError onRetry={refresh}>
                {error.response.data?.error?.message || 'Access denied.'}
            </AcademicRecordsError> : <section className="workspace-records-panel">
                <h3>Academic progress</h3>
                <DirectoryTabs views={progressTabs} selectedId={activeTab}
                    onSelect={switchTab} label="Academic progress sections" variant="workspace" />
                {recordContent}
            </section>}
        </div>;
    }

    return (
        <div className={`academic-records-page space-y-3 px-4 pb-4 text-foreground sm:px-8 ${consolidatedStudent ? 'academic-records-page--advising-student' : 'mx-auto max-w-7xl'}${ownAdvisingRecords ? ' student-own-academic-records' : ''}`}>
            {ownAdvisingRecords && <ResourceFreshnessNote freshness={pageFreshness} savedAt={failedResource?.savedAt} onRetry={refresh} />}
            {backPath && !isCoordinator && !inStudentWorkspace && (
                <StudentBreadcrumbs
                    directoryPath={`/${staffPortal}/students`}
                    studentName={student?.fullName}
                    studentPath={backPath}
                />
            )}
            {ownAdvisingRecords ? (
                <AdvisingStudentRecordsHeading student={student} />
            ) : (
                <AdvisorPageHeader eyebrow="" title="Academic Records" description="" />
            )}

            {accessDenied ? (
                <div
                    role="alert"
                    className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-6"
                >
                    <h2 className="text-lg font-semibold text-destructive">
                        Access Restricted
                    </h2>

                    <p className="text-sm">
                        {error.response.data?.error?.message ||
                            'Access denied.'}
                    </p>

                    <Button onClick={refresh}>
                        Check access again
                    </Button>
                </div>
            ) : (
                <>
                    {student && !inStudentWorkspace && !consolidatedStudent && (
                        <AcademicRecordSummary student={student} />
                    )}

                    <div className="academic-records-layout">
                        <DirectoryTabs
                            views={consolidatedStudent ? studentViews : views}
                            selectedId={activeTab}
                            onSelect={switchTab}
                            label="Academic records sections"
                            variant="academic"
                        />
                        <div className="min-w-0 space-y-3">
                            {recordContent}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}

function AdvisingStudentRecordsHeading({ student, inlineMetrics = false, loading = false }) {
    return (
        <header className="academic-records-student-heading">
            <h1>Academic Records</h1>
            {!student && loading && (
                // Reserves the metrics row so the heading keeps its loaded height.
                <dl className="academic-records-student-metrics" aria-hidden="true">
                    <div>
                        <dt>Cumulative GPA</dt>
                        <dd><span className="acl-skeleton-line acl-matched-cell" style={{ width: '3ch' }} /></dd>
                    </div>
                    <div>
                        <dt>Completed Hours</dt>
                        <dd><span className="acl-skeleton-line acl-matched-cell" style={{ width: '5ch' }} /></dd>
                    </div>
                </dl>
            )}
            {student && (
                <dl className="academic-records-student-metrics" aria-label="Academic progress summary">
                    <div>
                        {inlineMetrics && <GraduationCap size={20} aria-hidden="true" />}
                        <dt>Cumulative GPA</dt>
                        <dd>{displayValue(student.gpa)}</dd>
                    </div>
                    <div>
                        {inlineMetrics && <Layers size={20} aria-hidden="true" />}
                        <dt>Completed Hours</dt>
                        <dd>{student.completedHours == null
                            ? displayValue(student.completedHours)
                            : `${student.completedHours} Cr`}</dd>
                    </div>
                </dl>
            )}
        </header>
    );
}

function AcademicRecordSummary({ student, hideProgressMetrics = false, advisorPresentation = false }) {
    const initials = student.fullName?.trim().split(/\s+/).slice(0, 2)
        .map((part) => part[0]).join('').toUpperCase();
    const fields = [
        ...(!hideProgressMetrics ? [
            ['Cumulative GPA', displayValue(student.gpa)],
            ['Completed Hours', student.completedHours == null
                ? displayValue(student.completedHours) : `${student.completedHours} Cr`],
        ] : []),
        ['Current Semester', student.currentSemester == null
            ? displayValue(student.currentSemester) : `Sem ${student.currentSemester}`],
        ['Academic Standing', displayStatus(student.academicStanding)],
        ...(student.studentType === 'NORMAL' ? [] : [
            ['Academic Advisor', student.advisor?.fullName || 'Unassigned'],
        ]),
        ['Faculty', displayValue(student.faculty)],
        ['Major', displayValue(student.major)],
    ];

    return (
        <header className={advisorPresentation ? "mai-records-student-summary space-y-3" : "space-y-3"}>
            <div className="flex min-w-0 items-center gap-3">
                <div aria-hidden="true" className={advisorPresentation ? "mai-records-avatar" : "grid size-11 shrink-0 place-items-center rounded-xl border border-[#f5d7bd] bg-[#ffecd9] font-semibold text-[#9a4615] dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"}>
                    {initials || <GraduationCap className="size-5" />}
                </div>
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold tracking-tight">
                            {displayValue(student.fullName)}
                        </h2>
                        {student.studentNumber && (
                            <Badge variant="outline" className="academic-records-student-id">
                                <span className="sr-only">Student ID: </span>
                                {student.studentNumber}
                            </Badge>
                        )}
                        {student.enrollmentStatus && (
                            <Badge variant="outline">{displayStatus(student.enrollmentStatus)}</Badge>
                        )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="wrap-anywhere">{displayValue(student.gucEmail)}</span>
                    </div>
                </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-sm sm:grid-cols-4 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.65fr)_minmax(0,1.45fr)_repeat(2,minmax(0,0.65fr))]">
                {fields.map(([label, value]) => (
                    <div key={label} className="min-w-0 xl:border-s xl:border-border xl:ps-3 xl:first:border-s-0 xl:first:ps-0">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="mt-0.5 font-semibold wrap-anywhere">{value}</dd>
                    </div>
                ))}
            </dl>
        </header>
    );
}
