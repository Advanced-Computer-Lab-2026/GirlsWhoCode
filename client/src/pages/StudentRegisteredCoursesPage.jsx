import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
    BookOpen,
    ChevronDown,
    GraduationCap,
} from 'lucide-react';

import api from '@/lib/api.js';

import {
    getRegisteredCourses,
    getRegisteredCourseDetails,
} from '@/api/studentSchedules';

import { selectActiveAcademicTerm } from '@/features/student-scheduling/selectActiveAcademicTerm.js';
import { useAcademicTerms } from '@/features/student-scheduling/useAcademicTerms.js';

import RegisteredCoursesTable from '@/features/registered-courses/RegisteredCoursesTable';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import { SkeletonLine } from '@/features/student-scheduling/SchedulingContentSkeleton.jsx';
import { StudentCurrentCoursesLoading } from '@/features/advising-directory/AcademicRecordsSection.jsx';
import { Button } from '@/components/ui/button';
import RegisteredCourseDetails from '@/features/registered-courses/RegisteredCourseDetails';
import { useAuth } from '@/context/useAuth';
import {
    fetchRevalidatingResource,
    isAbortError,
    peekRevalidatingResource,
    rememberRevalidatingResource,
    revalidatingIdentity,
    revalidatingKey,
} from '@/features/advising-directory/useDirectoryResource.js';
import { ResourceFreshnessNote } from '@/components/shared/ResourceFreshnessNote.jsx';

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';


function CurrentCoursesLoading() {
    return <StudentCurrentCoursesLoading includeControls={false} />;
}

function getErrorMessage(error, fallback) {
    return (
        error?.response?.data?.error?.message ??
        error?.message ??
        fallback
    );
}


export default function StudentRegisteredCoursesPage({ embedded = false, scheduleState = null, embeddedStudentId = null }) {
    const {
        status: loadedTermsStatus,
        terms: loadedTerms,
        error: termsError,
    } = useAcademicTerms();

    const [profileState, setProfileState] = useState({
        status: 'loading',
        profile: null,
        error: '',
    });

    const location = useLocation();
    const [termChoice, setTermChoice] = useState({ key: location.key, value: '' });
    const termId = termChoice.key === location.key ? termChoice.value : '';
    const setTermId = value => setTermChoice({ key: location.key, value });

    const [courses, setCourses] = useState([]);
    const [totalCreditHours, setTotalCreditHours] =
        useState(0);

    const [selectedCourse, setSelectedCourse] =
        useState(null);

    const [courseDetails, setCourseDetails] =
        useState(null);
    const [detailsError, setDetailsError] = useState('');
    const detailsAbortRef = useRef(null);

    const [loadingCourses, setLoadingCourses] =
        useState(false);
    const { user } = useAuth();
    const cacheIdentity = embedded ? revalidatingIdentity(user) : null;
    const [coursesFreshness, setCoursesFreshness] = useState(null);
    const [coursesSavedAt, setCoursesSavedAt] = useState(null);
    const [coursesRetry, setCoursesRetry] = useState(0);
    // Inside Academic Records only: show the last term list while the shared
    // terms hook reloads, so saved rows are not held behind a term skeleton.
    const termsKey = revalidatingKey(cacheIdentity, 'registered-courses-terms');
    const savedTerms = embedded && loadedTermsStatus === 'loading'
        ? peekRevalidatingResource(termsKey)?.value ?? null
        : null;
    const termsStatus = savedTerms ? 'success' : loadedTermsStatus;
    const terms = savedTerms ?? loadedTerms;
    useEffect(() => {
        if (embedded && loadedTermsStatus === 'success') rememberRevalidatingResource(termsKey, loadedTerms);
    }, [embedded, loadedTermsStatus, loadedTerms, termsKey]);
    const [loadedScheduleState, setLoadedScheduleState] = useState(null);

    const [loadingDetails, setLoadingDetails] =
        useState(false);

    const [error, setError] = useState('');


    useEffect(() => {
        // Academic Records already loaded the student. Avoid a redundant profile request.
        if (embedded) return undefined;

        const controller = new AbortController();

        api.get('/profile/me', {
            signal: controller.signal,
        })
            .then((response) => {
                if (controller.signal.aborted) {
                    return;
                }

                setProfileState({
                    status: 'success',
                    profile: response.data.data,
                    error: '',
                });
            })
            .catch((requestError) => {
                if (controller.signal.aborted) {
                    return;
                }

                setProfileState({
                    status: 'error',
                    profile: null,
                    error: getErrorMessage(
                        requestError,
                        'Your student profile could not be loaded.',
                    ),
                });
            });

        return () => controller.abort();
    }, [embedded]);


    const profile = profileState.profile;

    const studentId = embedded
        ? (embeddedStudentId ?? '')
        : (profile?.studentId ?? '');

    const linkedTermId = !embedded ? new URLSearchParams(location.search).get('termId') : null;
    const linkedTerm = terms.find(term => String(term._id) === linkedTermId);
    const defaultTerm =
        linkedTerm ?? selectActiveAcademicTerm(terms) ?? terms[0] ?? null;

    const selectedTermId =
        termId || String(defaultTerm?._id ?? '');

    // Direct navigation can change the term without using the dropdown handler.
    useEffect(() => {
        detailsAbortRef.current?.abort();
        setSelectedCourse(null);
        setCourseDetails(null);
        setDetailsError('');
        setLoadingDetails(false);
    }, [selectedTermId]);

    const selectedTerm = terms.find(
        (term) =>
            String(term._id) ===
            selectedTermId,
    );


    useEffect(() => {
        if (
            (!embedded && profileState.status !== 'success') ||
            !studentId ||
            !selectedTermId
        ) {
            return undefined;
        }

        const controller = new AbortController();
        // Inside Academic Records only: show saved rows while revalidating.
        // The standalone Registered Courses page keeps its original behavior.
        const coursesKey = embedded
            ? revalidatingKey(cacheIdentity, 'registered-courses', { studentId, termId: selectedTermId })
            : null;
        const shared = coursesKey
            ? fetchRevalidatingResource(coursesKey, (signal) => getRegisteredCourses(studentId, selectedTermId, { signal }))
            : null;

        function applyCourses(result) {
            setCourses(
                result.data?.courses ?? [],
            );

            setTotalCreditHours(
                result.data
                    ?.totalRegisteredCreditHours ??
                    0,
            );
            setLoadedScheduleState(result.data?.scheduleState ?? null);
        }

        async function loadCourses() {
            const saved = peekRevalidatingResource(coursesKey);
            try {
                if (saved) {
                    applyCourses(saved.value);
                    setCoursesFreshness(saved.stale ? 'stale' : 'refreshing');
                    setLoadingCourses(false);
                } else {
                    setCoursesFreshness(null);
                    setLoadingCourses(true);
                }
                setError('');

                const result = shared
                    ? await shared.promise
                    : await getRegisteredCourses(
                        studentId,
                        selectedTermId,
                        {
                            signal: controller.signal,
                        },
                    );

                if (controller.signal.aborted) {
                    return;
                }

                applyCourses(result);
                setCoursesFreshness(coursesKey ? 'fresh' : null);
            } catch (requestError) {
                if (
                    controller.signal.aborted ||
                    requestError?.name ===
                        'CanceledError' ||
                    isAbortError(requestError)
                ) {
                    return;
                }

                // A failed refresh keeps the saved rows and reports it separately.
                if (saved) {
                    setCoursesFreshness('refresh-failed');
                    setCoursesSavedAt(saved.savedAt);
                    return;
                }

                setCourses([]);
                setTotalCreditHours(0);
                setLoadedScheduleState(null);

                setError(
                    getErrorMessage(
                        requestError,
                        'Failed to load registered courses.',
                    ),
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingCourses(false);
                }
            }
        }

        loadCourses();

        return () => {
            controller.abort();
            shared?.release();
        };
    }, [
        embedded,
        profileState.status,
        studentId,
        selectedTermId,
        cacheIdentity,
        coursesRetry,
    ]);


    function handleTermChange(value) {
        detailsAbortRef.current?.abort();
        setTermId(value);
        setSelectedCourse(null);
        setCourseDetails(null);
        setDetailsError('');
        setLoadingDetails(false);
        setLoadedScheduleState(null);
        setError('');
    }


    async function handleViewDetails(course) {
        detailsAbortRef.current?.abort();
        const controller = new AbortController();
        detailsAbortRef.current = controller;
        setSelectedCourse(course);
        setCourseDetails(null);
        setDetailsError('');
        setLoadingDetails(true);
        try {
            const result = await getRegisteredCourseDetails(
                studentId,
                course.courseOfferingId,
                selectedTermId,
                { signal: controller.signal },
            );
            if (!controller.signal.aborted) setCourseDetails(result.data);
        } catch (requestError) {
            if (!controller.signal.aborted && requestError?.name !== 'CanceledError') {
                const message = getErrorMessage(requestError, 'Failed to load course details.');
                if (embedded) setDetailsError(message);
                else setError(message);
            }
        } finally {
            if (!controller.signal.aborted) setLoadingDetails(false);
        }
    }

    // Do not let an old course response overwrite a newly selected course.
    useEffect(() => () => detailsAbortRef.current?.abort(), []);

    function handleCloseDetails() {
        detailsAbortRef.current?.abort();
        setSelectedCourse(null);
        setCourseDetails(null);
        setDetailsError('');
        setLoadingDetails(false);
    }


    if (embedded && !studentId) {
        return <CurrentCoursesLoading />;
    }


    if (!embedded && profileState.status === 'loading') {
        return (
            <main
                className="mx-auto max-w-6xl p-6"
                role="status"
            >
                <StudentCurrentCoursesLoading />
            </main>
        );
    }


    if (!embedded && profileState.status === 'error') {
        return (
            <main
                className="mx-auto max-w-6xl p-6"
                role="alert"
            >
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
                    {profileState.error}
                </div>
            </main>
        );
    }


    if (!embedded && (
        profile?.role !== 'STUDENT' ||
        !['NORMAL', 'ADVISING'].includes(profile?.studentType)
    )) {
        return (
            <main
                className="mx-auto max-w-6xl p-6"
                role="alert"
            >
                <div className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
                    Registered Courses is available only
                    to Students.
                </div>
            </main>
        );
    }


    // Advising students now use Academic Records. Preserve the route for old bookmarks.
    if (!embedded && profile?.studentType === 'ADVISING') {
        return <Navigate to="/student/academic-records?tab=registration" replace />;
    }

    const Wrapper = embedded ? 'section' : 'main';
    const isReviewReady = embedded && (loadedScheduleState ?? scheduleState) === 'READY_FOR_STUDENT_REVIEW';
    // Saved rows (embedded only) need not wait for the term list to reload.
    const savedRowsShown = embedded && Boolean(coursesFreshness);
    const showCourses = (termsStatus === 'success' || savedRowsShown) && !loadingCourses && selectedTermId && !error;
    const embeddedColumns = [
        { key: 'code', label: 'Course Code', render: (course) => course.code ?? '—' },
        { key: 'name', label: 'Course Name', render: (course) => course.name ?? '—' },
        { key: 'creditHours', label: 'Credit Hours', render: (course) => course.creditHours ?? '—' },
    ];


    const termSelector = (
                    <div className={embedded ? "space-y-2 academic-records-term-control" : "space-y-2"}>
                        <label
                            htmlFor="registered-courses-term"
                            className="text-sm font-medium"
                        >
                            Academic Term
                        </label>

                        {termsStatus === 'loading' ? (embedded ? (
                            // Same box as the Select trigger below, so the heading keeps its height.
                            <div role="status" aria-label="Loading academic terms" aria-busy="true" data-slot="select-trigger" data-size="default"
                                className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm data-[size=default]:h-8">
                                <SkeletonLine width="9rem" />
                                <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                            </div>
                        ) : (
                            <div role="status" aria-label="Loading academic terms" aria-busy="true" className="rounded-md border border-input bg-background px-3 py-3">
                                <SkeletonLine width="12rem" height={14} />
                            </div>
                        )
                        ) : termsStatus === 'error' ? (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {termsError}
                            </p>
                        ) : terms.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                No academic terms are
                                available.
                            </p>
                        ) : (
                            <Select
                                value={selectedTermId}
                                onValueChange={
                                    handleTermChange
                                }
                            >
                                <SelectTrigger
                                    id="registered-courses-term"
                                    className="w-full"
                                >
                                    <SelectValue>
                                        {selectedTerm
                                            ? `${selectedTerm.academicYear} · ${selectedTerm.season}`
                                            : 'Select an academic term'}
                                    </SelectValue>
                                </SelectTrigger>

                                <SelectContent>
                                    {terms.map((term) => (
                                        <SelectItem
                                            key={
                                                term._id
                                            }
                                            value={String(
                                                term._id,
                                            )}
                                        >
                                            {
                                                term.academicYear
                                            }{' '}
                                            · {term.season}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </div>
    );

    return (
        <Wrapper className={embedded ? 'academic-records-current-section space-y-4' : 'mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-6 lg:p-8'}>
            {!embedded && <header className="space-y-2">
                <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
                        <BookOpen className="size-5" />
                    </div>

                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight">
                            Registered Courses
                        </h1>

                        <p className="text-sm text-muted-foreground">
                            View your registered courses,
                            credit hours, and assigned
                            lecture, tutorial, and lab
                            slots.
                        </p>
                    </div>
                </div>
            </header>}


            <Card>
                {embedded ? (
                    <CardHeader className="academic-records-current-heading">
                        <div className="academic-records-current-heading-main">
                            {termSelector}
                        </div>
                        {showCourses && (
                            <div className="academic-records-current-summary" aria-live="polite">
                                <span className="academic-records-current-credit-label flex items-center gap-2">
                                    <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
                                    {isReviewReady ? 'Planned credits' : 'Total Registered Credit Hours'}
                                </span>
                                <strong className="academic-records-current-credit-total">{totalCreditHours}</strong>
                            </div>
                        )}
                    </CardHeader>
                ) : (
                    <>
                        <CardHeader>
                            <CardTitle className="text-lg">Registration Overview</CardTitle>
                        </CardHeader>
                        <CardContent className={showCourses ? 'grid gap-6 md:grid-cols-3' : 'grid gap-6 md:grid-cols-2'}>
                            <div className="space-y-1">
                                <p className="text-sm font-medium">Student</p>
                                <p className="text-sm text-muted-foreground">
                                    {profile.studentNumber ?? (profile.studentType === 'ADVISING' ? 'Advising Student' : 'Normal Student')}
                                </p>
                            </div>
                            {termSelector}
                            {showCourses && (
                                <div className="flex items-center gap-4">
                                    <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                                        <GraduationCap className="size-6" aria-hidden="true" />
                                    </div>
                                    <div>
                                        <p className="text-sm text-muted-foreground">Total Registered Credit Hours</p>
                                        <p className="text-3xl font-semibold tracking-tight">{totalCreditHours}</p>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </>
                )}
            </Card>


            {error && (embedded && /schedule not found/i.test(error) ? (
                <div className="academic-records-empty" role="status">
                    <BookOpen size={24} aria-hidden="true" />
                    <h3>No courses for this term yet</h3>
                    <p>Your advising schedule for the selected term isn't available. Select another academic term, or check again when your schedule is ready for review.</p>
                </div>
            ) : (
                <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>
            ))}


            {embedded && coursesFreshness !== 'fresh' && (
                <ResourceFreshnessNote freshness={coursesFreshness} savedAt={coursesSavedAt} onRetry={() => setCoursesRetry((value) => value + 1)} />
            )}
            {(loadingCourses || (embedded && termsStatus === 'loading' && !savedRowsShown)) && (embedded ? <CurrentCoursesLoading /> : (
                <CurrentCoursesLoading />
            ))}


            {showCourses && (
                    <>
                        {!embedded && isReviewReady && (
                            <p className="text-sm text-muted-foreground" role="status">
                                <span>These courses belong to your review-ready advising schedule. Registration is not final until processing.</span>
                            </p>
                        )}

                        {courses.length === 0 ? (embedded ? (
                            <div className="academic-records-empty" role="status">
                                <BookOpen size={24} aria-hidden="true" />
                                <h3>No courses for this term</h3>
                                <p>There are no visible courses for the selected academic term. Choose a different term to view its courses.</p>
                            </div>
                        ) : (
                            <Card><CardContent className="p-8 text-center"><BookOpen className="mx-auto mb-3 size-8 text-muted-foreground" /><p className="font-medium">No registered courses</p><p className="mt-1 text-sm text-muted-foreground">You do not have any registered courses for this academic term.</p></CardContent></Card>
                        )) : (
                            embedded ? (
                                <div
                                    className="academic-records-current-master-detail min-[1051px]:data-[course-selected=true]:[&>*]:self-stretch"
                                    data-course-selected={Boolean(selectedCourse)}
                                >
                                    <div className="academic-records-current-results min-[1051px]:[[data-course-selected=true]_&]:[&_:is(.guc-shared-table,.guc-reference-students-table,.guc-reference-table-scroll,table,tbody)]:h-full">
                                        <TableWithoutCheckboxes rows={courses} columns={embeddedColumns}
                                            className="academic-records-table academic-records-current-table"
                                            getRowId={(course) => String(course.courseOfferingId)}
                                            onRowClick={handleViewDetails}
                                            getRowLabel={(course) => `View ${course.name ?? course.code} details`}
                                            getRowClassName={(course) => String(course.courseOfferingId) === String(selectedCourse?.courseOfferingId) ? 'academic-records-course-selected' : ''}
                                            scrollLabel="Current courses; select a row to view assigned sessions" />
                                    </div>
                                    <aside className="academic-records-current-detail-panel" aria-label="Selected course details" aria-live="polite">
                                        {!selectedCourse ? (
                                            <div className="academic-records-course-detail-empty">
                                                <BookOpen size={22} aria-hidden="true" />
                                                <p className="font-medium">Course details</p>
                                                <p className="text-sm text-muted-foreground">Select a course to view its assigned lecture, tutorial and lab sessions.</p>
                                            </div>
                                        ) : detailsError ? (
                                            <div role="alert" className="academic-records-course-detail-error">
                                                <p>{detailsError}</p>
                                                <Button type="button" variant="outline" size="sm" onClick={() => handleViewDetails(selectedCourse)}>Try again</Button>
                                            </div>
                                        ) : loadingDetails ? (
                                            <div className="academic-records-course-detail-loading" role="status" aria-label="Loading selected course details">
                                                <SkeletonLine width="8rem" height={18} />
                                                <SkeletonLine width="75%" />
                                                <SkeletonLine width="100%" />
                                                <SkeletonLine width="60%" />
                                            </div>
                                        ) : (
                                            <RegisteredCourseDetails
                                                key={selectedCourse.courseOfferingId}
                                                courseDetails={courseDetails}
                                                loading={false}
                                                inline
                                                showSlotTabs
                                            />
                                        )}
                                    </aside>
                                </div>
                            ) : (
                                <div
                                    className="grid items-start gap-[clamp(0.75rem,1.5vw,1.25rem)] min-[1051px]:grid-cols-[minmax(0,1.75fr)_minmax(18rem,1fr)] min-[1051px]:data-[course-selected=true]:items-stretch"
                                    data-course-selected={Boolean(selectedCourse)}
                                >
                                    <RegisteredCoursesTable
                                        courses={courses}
                                        onViewDetails={handleViewDetails}
                                        selectedCourseOfferingId={selectedCourse?.courseOfferingId}
                                    />
                                    <aside
                                        className="min-h-56 min-w-0 overflow-hidden rounded-xl border border-border bg-card [&_[data-slot=card]]:ring-0"
                                        aria-label="Selected course details"
                                        aria-live="polite"
                                    >
                                        {selectedCourse ? (
                                            <RegisteredCourseDetails
                                                key={selectedCourse.courseOfferingId}
                                                courseDetails={courseDetails}
                                                loading={loadingDetails}
                                                onClose={handleCloseDetails}
                                                showSlotTabs
                                            />
                                        ) : (
                                            <div className="flex min-h-56 flex-col items-center justify-center gap-[0.6rem] p-6 text-center">
                                                <BookOpen size={22} aria-hidden="true" />
                                                <p className="font-medium">Course details</p>
                                                <p className="text-sm text-muted-foreground">Select a course to view its assigned lecture, tutorial and lab sessions.</p>
                                            </div>
                                        )}
                                    </aside>
                                </div>
                            )
                        )}
                    </>
                )}
        </Wrapper>
    );
}
