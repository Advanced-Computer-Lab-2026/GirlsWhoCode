import { lazy, Suspense, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
    BookOpen,
    Calendar,
    CheckCircle2,
    FileText,
    GraduationCap,
    ListFilter,
    Mail,
} from 'lucide-react';

import {
    getAcademicHistory,
    getTranscript,
} from '../api/advisingStudents.js';

import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { StudentBreadcrumbs } from '../features/advising-directory/StudentBreadcrumbs.jsx';
import { Button } from '@/components/ui/button';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import AdvisorPageHeader from '@/components/advising/AdvisorPageHeader.jsx';
import { Badge } from '@/components/ui/badge';
import { AcademicRecordsError, AcademicRecordsLoading } from '../features/advising-directory/AcademicRecordsSection.jsx';
import { groupRemainingCourses } from '../features/advising-directory/courseGrouping.js';

import {
    displayStatus,
    displayValue,
} from '../features/advising-directory/presentation.js';

const RegisteredCoursesSection = lazy(() =>
    import('../features/advising-directory/RegisteredCoursesSection.jsx').then((m) => ({
        default: m.RegisteredCoursesSection,
    }))
);

const CompletedCoursesSection = lazy(() =>
    import('../features/advising-directory/CompletedCoursesSection.jsx').then((m) => ({
        default: m.CompletedCoursesSection,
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

const MandatoryCourseCandidatesPage = lazy(() => import('./MandatoryCourseCandidatesPage.jsx'));

const Transcript = lazy(() =>
    import('../features/advising-directory/Transcript.jsx').then((m) => ({
        default: m.Transcript,
    }))
);

const courseSections = {
    registration: RegisteredCoursesSection,
    completed: CompletedCoursesSection,
    audit: RemainingRequirementsSection,
    electives: ElectiveChoicesSection,
};

const loadHistory = (key, signal) => {
    const { studentId, termId } = JSON.parse(key);

    return getAcademicHistory(studentId, {
        signal,
        termId,
    });
};

const loadTranscript = (key, signal) => {
    const { studentId, year } = JSON.parse(key);

    return getTranscript(studentId, year, {
        signal,
    });
};

export function AcademicRecordsPage({ inStudentWorkspace = false }) {
    const { studentId = 'me' } = useParams();
    const { pathname } = useLocation();

    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);

    const requestedYear = params.get('year') || '';
    const termId = params.get('termId') || '';

    const defaultTab = requestedYear ? 'transcript' : 'registration';
    const requestedTab = params.get('tab');
    const mandatoryTab = 'mandatory-courses';
    const isDegreeTab = (id) => Object.hasOwn(courseSections, id) || (inStudentWorkspace && id === mandatoryTab);
    const activeTab = requestedTab === 'transcript' || isDegreeTab(requestedTab)
        ? requestedTab : defaultTab;
    const previousDegreeTab = params.get('degreeTab');

    const history = useDirectoryResource(
        loadHistory,
        JSON.stringify({
            studentId,
        }),
        retry
    );

    const student = history.value?.data;
    const availableYears = student?.availableYears ?? [];
    const year = requestedYear || (inStudentWorkspace ? availableYears.at(-1) ?? '' : '');
    const isCoordinator = pathname.startsWith('/coordinator/');
    const canSelectRegistrationTerm = isCoordinator && Boolean(student);
    const selectedTermRegistration = useDirectoryResource(
        loadHistory,
        canSelectRegistrationTerm && activeTab === 'registration' && termId && termId !== student.selectedTermId
            ? JSON.stringify({ studentId, termId })
            : null,
        retry
    );
    const courseHistory = selectedTermRegistration.status === 'success'
        ? selectedTermRegistration.value.data
        : student;

    const transcript = useDirectoryResource(
        loadTranscript,
        activeTab === 'transcript' && year && history.status === 'success'
            ? JSON.stringify({
                  studentId,
                  year,
              })
            : null,
        retry
    );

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

    const remainingGroups = student?.remainingCourses
        ? groupRemainingCourses(student.remainingCourses)
        : { nonElectives: [], electives: [] };

    const registeredCount = selectedTermRegistration.status === 'idle' || selectedTermRegistration.status === 'success'
        ? (courseHistory?.plannedCourses ?? courseHistory?.currentCourses)?.length ?? 0 : null;
    const completedCount = student?.completedCourses?.length ?? 0;
    const nonElectivesCount = remainingGroups.nonElectives.length;
    const electivesCount = remainingGroups.electives.length;
    const yearsCount = availableYears.length;

    const views = [
        { id: 'registration', label: 'Current Registration', icon: Calendar, count: registeredCount, countTone: 'primary' },
        { id: 'completed', label: 'Completed Courses', icon: CheckCircle2, count: completedCount, countTone: 'success' },
        { id: 'audit', label: 'Remaining Core Courses', icon: BookOpen, count: nonElectivesCount },
        { id: 'electives', label: 'Elective Choices', icon: ListFilter, count: electivesCount },
        { id: 'transcript', label: 'Official Transcript', icon: FileText, count: yearsCount ? `${yearsCount} yrs` : null },
    ];
    const CourseSection = Object.hasOwn(courseSections, activeTab)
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
        {activeTab === 'registration' && canSelectRegistrationTerm && student.availableTerms?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor="academic-records-term" className="font-medium">Academic term</label>
                <select
                    id="academic-records-term"
                    className="rounded-md border border-input bg-background px-3 py-2"
                    value={termId || student.selectedTermId || ''}
                    onChange={(event) => select('termId', event.target.value)}
                >
                    <option value="">Current term</option>
                    {student.availableTerms.map((term) => (
                        <option key={term.id} value={term.id}>
                            {term.academicYear} · {displayStatus(term.season)}
                        </option>
                    ))}
                </select>
            </div>
        )}

        <Suspense fallback={<AcademicRecordsLoading />}>
            {activeTab === mandatoryTab && <MandatoryCourseCandidatesPage key={studentId} inStudentWorkspace inDegreeProgress />}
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
            {activeTab === 'transcript' && history.status === 'loading' && <AcademicRecordsLoading />}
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
                    pageSize={inStudentWorkspace ? 10 : undefined}
                    selectedYear={year}
                    onSelectYear={(value) => select('year', value)}
                    transcript={transcript.value?.data}
                    loading={transcript.status === 'loading'}
                    error={transcript.status === 'error'}
                    onRetry={refresh}
                />
            )}
        </Suspense>
    </>;

    if (inStudentWorkspace) {
        const summary = [
            student?.currentSemester != null && `Semester ${student.currentSemester}`,
            student?.gpa != null && `GPA ${student.gpa}`,
            student?.completedHours != null && `${student.completedHours} completed hours`,
            student?.advisor?.fullName && `Advisor ${student.advisor.fullName}`,
        ].filter(Boolean).join(' · ');
        const progressLabels = {
            registration: 'Current courses',
            completed: 'Completed courses',
            audit: 'Remaining courses',
            electives: 'Elective choices',
        };
        const progressTabs = views.filter(view => view.id !== 'transcript').map(({ id, count }) => ({
            id, label: progressLabels[id], count: count || null,
        }));

        progressTabs.push({ id: mandatoryTab, label: 'Mandatory courses', count: null });

        if (activeTab === 'transcript' && !accessDenied) {
            return <div className="workspace-academic-records">
                <header className="student-workspace-heading workspace-records-heading">
                    <div>
                        <h2>Yearly transcript</h2>
                        {student && <p>{[student.fullName, student.studentNumber && `Student ID ${student.studentNumber}`].filter(Boolean).join(' · ')}</p>}
                    </div>
                    <Button className="workspace-records-yearly" variant="outline"
                        onClick={() => switchTab(isDegreeTab(previousDegreeTab) ? previousDegreeTab : 'registration')}>
                        <GraduationCap size={18} aria-hidden="true" /> Degree progress
                    </Button>
                </header>
                {recordContent}
            </div>;
        }

        return <div className="workspace-academic-records">
            <header className="student-workspace-heading workspace-records-heading">
                <div>
                    <h2>Academic records</h2>
                    {summary && <p>{summary}</p>}
                </div>
                <Button className="workspace-records-yearly" variant="outline" onClick={() => {
                    const next = new URLSearchParams(params);
                    next.set('degreeTab', activeTab);
                    next.set('tab', 'transcript');
                    setParams(next);
                }}><FileText size={18} aria-hidden="true" /> Yearly transcript</Button>
            </header>
            {accessDenied ? <AcademicRecordsError onRetry={refresh}>
                {error.response.data?.error?.message || 'Access denied.'}
            </AcademicRecordsError> : <section className="workspace-records-panel">
                <h3>Degree progress</h3>
                <DirectoryTabs views={progressTabs} selectedId={activeTab}
                    onSelect={switchTab} label="Degree progress sections" variant="workspace" />
                {recordContent}
            </section>}
        </div>;
    }

    return (
        <div className="academic-records-page mx-auto max-w-7xl space-y-3 px-4 pb-4 text-foreground sm:px-8">
            {backPath && !isCoordinator && !inStudentWorkspace && (
                <StudentBreadcrumbs
                    directoryPath={`/${staffPortal}/students`}
                    studentName={student?.fullName}
                    studentPath={backPath}
                />
            )}
            <AdvisorPageHeader eyebrow="" title="Academic Records" description="" />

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
                    {student && !inStudentWorkspace && <AcademicRecordSummary student={student} />}

                    <div className="academic-records-layout">
                        <DirectoryTabs
                            views={views}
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

function AcademicRecordSummary({ student }) {
    const initials = student.fullName?.trim().split(/\s+/).slice(0, 2)
        .map((part) => part[0]).join('').toUpperCase();
    const fields = [
        ['Cumulative GPA', displayValue(student.gpa)],
        ['Completed Hours', student.completedHours == null
            ? displayValue(student.completedHours) : `${student.completedHours} Cr`],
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
        <header className="space-y-3">
            <div className="flex min-w-0 items-center gap-3">
                <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#f5d7bd] bg-[#ffecd9] font-semibold text-[#9a4615] dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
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
