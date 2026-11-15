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
    const { studentId } = JSON.parse(key);

    return getAcademicHistory(studentId, {
        signal,
    });
};

const loadTranscript = (key, signal) => {
    const { studentId, year } = JSON.parse(key);

    return getTranscript(studentId, year, {
        signal,
    });
};

export function AcademicRecordsPage() {
    const { studentId = 'me' } = useParams();
    const { pathname } = useLocation();

    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);

    const year = params.get('year') || '';

    const activeTab =
        params.get('tab') ||
        (year ? 'transcript' : 'registration');

    const history = useDirectoryResource(
        loadHistory,
        JSON.stringify({
            studentId,
        }),
        retry
    );

    const transcript = useDirectoryResource(
        loadTranscript,
        year && history.status === 'success'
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

    const student = history.value?.data;

    const remainingGroups = student?.remainingCourses
        ? groupRemainingCourses(student.remainingCourses)
        : { nonElectives: [], electives: [] };

    const registeredCount = student?.currentCourses?.length ?? 0;
    const completedCount = student?.completedCourses?.length ?? 0;
    const nonElectivesCount = remainingGroups.nonElectives.length;
    const electivesCount = remainingGroups.electives.length;
    const yearsCount = student?.availableYears?.length ?? 0;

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
    const scheduleReviewPath = backPath && student?.selectedTermId
        ? `${backPath}/scheduling-review?termId=${encodeURIComponent(student.selectedTermId)}`
        : null;

    return (
        <div className="academic-records-page mx-auto max-w-7xl space-y-3 px-4 pb-4 text-foreground sm:px-8">
            {backPath && (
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
                    {student && <AcademicRecordSummary student={student} />}

                    <DirectoryTabs
                        views={views}
                        selectedId={activeTab}
                        onSelect={switchTab}
                        label="Academic records sections"
                        variant="academic"
                    />

                    <Suspense fallback={<AcademicRecordsLoading />}>
                        {CourseSection && (
                            <CourseSection
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                                showCount={false}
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
                                availableYears={student?.availableYears ?? []}
                                selectedYear={year}
                                onSelectYear={(value) => select('year', value)}
                                transcript={transcript.value?.data}
                                loading={transcript.status === 'loading'}
                                error={transcript.status === 'error'}
                                onRetry={refresh}
                            />
                        )}
                    </Suspense>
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
        ['Academic Advisor', student.advisor?.fullName || 'Unassigned'],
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
