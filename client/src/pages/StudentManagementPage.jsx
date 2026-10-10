import { useCallback, useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';

import { getStudent } from '../api/students.js';
import { StudentDirectoryControls } from '../features/student-management/StudentDirectoryControls.jsx';
import { StudentDirectoryTable } from '../features/student-management/StudentDirectoryTable.jsx';
import { StudentDetails } from '../features/student-management/StudentDetails.jsx';
import { useStudentDirectory } from '../features/student-management/useStudentDirectory.js';
export default function StudentManagementPage() {
    const {
        criteria,
        students,
        meta,
        status,
        error,
        options,
        optionsStatus,
        optionsError,
        updateCriterion,
        resetFilters,
    } = useStudentDirectory();

    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();

    const [selectedStudent, setSelectedStudent] =
        useState(null);

    const [detailsStatus, setDetailsStatus] =
        useState('idle');

    const [detailsError, setDetailsError] =
        useState('');

    const isAdministratorView =
        location.pathname.startsWith('/admin/');

    const isCoordinatorView =
        location.pathname.startsWith('/coordinator/');

    const profileStudentId = isAdministratorView
        ? searchParams.get('studentId')
        : null;

    const handleViewStudent = useCallback(async (studentId, { signal } = {}) => {
        if (signal?.aborted) return;
        setDetailsStatus('loading');
        setDetailsError('');
        setSelectedStudent(null);

        try {
            const result =
                await getStudent(studentId, { signal });

            if (signal?.aborted) return;
            setSelectedStudent(result.data);
            setDetailsStatus('success');
        } catch (requestError) {
            if (signal?.aborted) return;
            setSelectedStudent(null);

            setDetailsError(
                requestError?.message ??
                    'Unable to load student details.'
            );

            setDetailsStatus('error');
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        Promise.resolve().then(() => {
            if (controller.signal.aborted) return;
            if (profileStudentId) {
                return handleViewStudent(profileStudentId, { signal: controller.signal });
            }
            setSelectedStudent(null);
            setDetailsStatus('idle');
            setDetailsError('');
        });
        return () => controller.abort();
    }, [profileStudentId, handleViewStudent]);

    function handleAccountStatusUpdated(
        updatedUser
    ) {
        setSelectedStudent((currentStudent) => {
            if (!currentStudent) {
                return currentStudent;
            }

            return {
                ...currentStudent,
                accountStatus:
                    updatedUser.accountStatus,
            };
        });
    }

    function handleBack() {
        if (profileStudentId) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('studentId');
            setSearchParams(nextParams, { replace: true });
        }
        setSelectedStudent(null);
        setDetailsStatus('idle');
        setDetailsError('');
    }

    if (selectedStudent) {
        const studentId =
            selectedStudent.id ??
            selectedStudent._id;

        return (
            <div className="space-y-6">
                <StudentDetails
                    student={selectedStudent}
                    onBack={handleBack}
                    onAccountStatusUpdated={
                        handleAccountStatusUpdated
                    }
                    canManageAccount={
                        isAdministratorView
                    }
                    academicRecordsPath={
                        isCoordinatorView &&
                        studentId &&
                        selectedStudent.studentType ===
                            'ADVISING'
                            ? `/coordinator/students/${encodeURIComponent(
                                  studentId
                              )}/academic-records`
                            : null
                    }
                    schedulePath={
                        studentId
                            ? isCoordinatorView
                                ? `/coordinator/students/${encodeURIComponent(
                                      studentId
                                  )}/schedule`
                                : `/admin/students/${encodeURIComponent(
                                      studentId
                                  )}/schedule`
                            : null
                    }
                    mandatoryCoursesPath={
                        isCoordinatorView &&
                        studentId
                            ? `/coordinator/students/${encodeURIComponent(
                                  studentId
                              )}/mandatory-courses`
                            : null
                    }
                    schedulingReviewPath={
                        isCoordinatorView &&
                        studentId &&
                        selectedStudent.studentType ===
                            'ADVISING'
                            ? `/coordinator/students/${encodeURIComponent(
                                  studentId
                              )}/scheduling-review`
                            : null
                    }
                />
            </div>
        );
    }

    return (
        <main className="space-y-6">
            <div className="space-y-1">
                <h1 className="text-3xl font-semibold tracking-tight">
                    Students
                </h1>

                <p className="text-sm text-muted-foreground">
                    Search, filter, and review GUC
                    student records.
                </p>
            </div>

            <section className="rounded-xl border border-border bg-card p-5">
                <StudentDirectoryControls
                    criteria={criteria}
                    options={options}
                    optionsStatus={optionsStatus}
                    updateCriterion={
                        updateCriterion
                    }
                    resetFilters={resetFilters}
                />
            </section>

            {optionsStatus === 'error' && (
                <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 p-4"
                >
                    <p className="font-medium">
                        Unable to load filter options
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {optionsError}
                    </p>
                </div>
            )}

            {status === 'loading' && (
                <div
                    role="status"
                    className="rounded-lg border border-border p-6 text-muted-foreground"
                >
                    Loading students...
                </div>
            )}

            {status === 'error' && (
                <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 p-6"
                >
                    <p className="font-medium">
                        Unable to load students
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {error}
                    </p>
                </div>
            )}

            {detailsStatus === 'loading' && (
                <div
                    role="status"
                    className="rounded-lg border border-border p-6 text-muted-foreground"
                >
                    Loading student details...
                </div>
            )}

            {detailsStatus === 'error' && (
                <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 p-6"
                >
                    <p className="font-medium">
                        Unable to load student
                        details
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {detailsError}
                    </p>
                </div>
            )}

            {status === 'success' && (
                <section className="space-y-4">
                    <StudentDirectoryTable
                        students={students}
                        onViewStudent={
                            handleViewStudent
                        }
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                        <p className="text-muted-foreground">
                            {meta.total} student
                            {meta.total === 1
                                ? ''
                                : 's'}{' '}
                            found
                        </p>

                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={
                                    meta.page <= 1
                                }
                                onClick={() =>
                                    updateCriterion(
                                        'page',
                                        meta.page - 1
                                    )
                                }
                            >
                                Previous
                            </Button>

                            <span className="text-sm text-muted-foreground">
                                Page {meta.page} of{' '}
                                {Math.max(
                                    meta.totalPages,
                                    1
                                )}
                            </span>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={
                                    meta.page >=
                                    meta.totalPages
                                }
                                onClick={() =>
                                    updateCriterion(
                                        'page',
                                        meta.page + 1
                                    )
                                }
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                </section>
            )}
        </main>
    );
}
