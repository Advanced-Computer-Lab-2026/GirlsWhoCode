import { useEffect, useState } from 'react';
import {
    BookOpen,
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
import RegisteredCourseDetails from '@/features/registered-courses/RegisteredCourseDetails';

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


function getErrorMessage(error, fallback) {
    return (
        error?.response?.data?.error?.message ??
        error?.message ??
        fallback
    );
}


export default function StudentRegisteredCoursesPage() {
    const {
        status: termsStatus,
        terms,
        error: termsError,
    } = useAcademicTerms();

    const [profileState, setProfileState] = useState({
        status: 'loading',
        profile: null,
        error: '',
    });

    const [termId, setTermId] = useState('');

    const [courses, setCourses] = useState([]);
    const [totalCreditHours, setTotalCreditHours] =
        useState(0);

    const [selectedCourse, setSelectedCourse] =
        useState(null);

    const [courseDetails, setCourseDetails] =
        useState(null);

    const [loadingCourses, setLoadingCourses] =
        useState(false);

    const [loadingDetails, setLoadingDetails] =
        useState(false);

    const [error, setError] = useState('');


    useEffect(() => {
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
    }, []);


    const profile = profileState.profile;

    const studentId =
        profile?.studentId ?? '';

    const defaultTerm =
        selectActiveAcademicTerm(terms) ?? terms[0] ?? null;

    const selectedTermId =
        termId || String(defaultTerm?._id ?? '');

    const selectedTerm = terms.find(
        (term) =>
            String(term._id) ===
            selectedTermId,
    );


    useEffect(() => {
        if (
            profileState.status !== 'success' ||
            !studentId ||
            !selectedTermId
        ) {
            return undefined;
        }

        const controller = new AbortController();

        async function loadCourses() {
            try {
                setLoadingCourses(true);
                setError('');

                const result =
                    await getRegisteredCourses(
                        studentId,
                        selectedTermId,
                        {
                            signal: controller.signal,
                        },
                    );

                if (controller.signal.aborted) {
                    return;
                }

                setCourses(
                    result.data?.courses ?? [],
                );

                setTotalCreditHours(
                    result.data
                        ?.totalRegisteredCreditHours ??
                        0,
                );
            } catch (requestError) {
                if (
                    controller.signal.aborted ||
                    requestError?.name ===
                        'CanceledError'
                ) {
                    return;
                }

                setCourses([]);
                setTotalCreditHours(0);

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

        return () => controller.abort();
    }, [
        profileState.status,
        studentId,
        selectedTermId,
    ]);


    function handleTermChange(value) {
        setTermId(value);
        setSelectedCourse(null);
        setCourseDetails(null);
        setError('');
    }


    async function handleViewDetails(course) {
        try {
            setSelectedCourse(course);
            setCourseDetails(null);
            setLoadingDetails(true);
            setError('');

            const result =
                await getRegisteredCourseDetails(
                    studentId,
                    course.courseOfferingId,
                    selectedTermId,
                );

            setCourseDetails(result.data);
        } catch (requestError) {
            setError(
                getErrorMessage(
                    requestError,
                    'Failed to load course details.',
                ),
            );
        } finally {
            setLoadingDetails(false);
        }
    }


    function handleCloseDetails() {
        setSelectedCourse(null);
        setCourseDetails(null);
    }


    if (profileState.status === 'loading') {
        return (
            <main
                className="mx-auto max-w-6xl p-6"
                role="status"
            >
                <p className="text-sm text-muted-foreground">
                    Loading your student profile...
                </p>
            </main>
        );
    }


    if (profileState.status === 'error') {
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


    if (
        profile?.role !== 'STUDENT' ||
        !['NORMAL', 'ADVISING'].includes(profile?.studentType)
    ) {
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


    return (
        <main className="mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-6 lg:p-8">
            <header className="space-y-2">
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
            </header>


            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">
                        Registration Overview
                    </CardTitle>
                </CardHeader>

                <CardContent className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-1">
                        <p className="text-sm font-medium">
                            Student
                        </p>

                        <p className="text-sm text-muted-foreground">
                            {profile.studentNumber ??
                                (profile.studentType === 'ADVISING'
                                    ? 'Advising Student'
                                    : 'Normal Student')}
                        </p>
                    </div>


                    <div className="space-y-2">
                        <label
                            htmlFor="registered-courses-term"
                            className="text-sm font-medium"
                        >
                            Academic Term
                        </label>

                        {termsStatus === 'loading' ? (
                            <p className="text-sm text-muted-foreground">
                                Loading academic terms...
                            </p>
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
                </CardContent>
            </Card>


            {error && (
                <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
                >
                    {error}
                </div>
            )}


            {loadingCourses && (
                <Card>
                    <CardContent className="p-8 text-center">
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Loading registered courses...
                        </p>
                    </CardContent>
                </Card>
            )}


            {!loadingCourses &&
                selectedTermId &&
                !error && (
                    <>
                        <Card>
                            <CardContent className="flex items-center gap-4 p-6">
                                <div className="flex size-12 items-center justify-center rounded-lg bg-muted">
                                    <GraduationCap className="size-6" />
                                </div>

                                <div>
                                    <p className="text-sm text-muted-foreground">
                                        Total Registered
                                        Credit Hours
                                    </p>

                                    <p className="text-3xl font-semibold tracking-tight">
                                        {
                                            totalCreditHours
                                        }
                                    </p>
                                </div>
                            </CardContent>
                        </Card>


                        {courses.length === 0 ? (
                            <Card>
                                <CardContent className="p-8 text-center">
                                    <BookOpen className="mx-auto mb-3 size-8 text-muted-foreground" />

                                    <p className="font-medium">
                                        No registered
                                        courses
                                    </p>

                                    <p className="mt-1 text-sm text-muted-foreground">
                                        You do not have any
                                        registered courses
                                        for this academic
                                        term.
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <RegisteredCoursesTable
                                courses={courses}
                                onViewDetails={
                                    handleViewDetails
                                }
                            />
                        )}
                    </>
                )}


            {selectedCourse && (
                <RegisteredCourseDetails
                    courseDetails={courseDetails}
                    loading={loadingDetails}
                    onClose={handleCloseDetails}
                />
            )}
        </main>
    );
}