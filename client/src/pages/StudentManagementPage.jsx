import { useState } from 'react';
import { getStudent } from '../api/students.js';
import { StudentDirectoryControls } from '../features/student-management/StudentDirectoryControls.jsx';
import { StudentDirectoryTable } from '../features/student-management/StudentDirectoryTable.jsx';
import { StudentDetails } from '../features/student-management/StudentDetails.jsx';
import { useStudentDirectory } from '../features/student-management/useStudentDirectory.js';
import { Link, useLocation } from 'react-router-dom';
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
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [detailsStatus, setDetailsStatus] = useState('idle');
    const [detailsError, setDetailsError] = useState('');
    const isAdministratorView =
    location.pathname.startsWith('/admin/');

    async function handleViewStudent(studentId) {
        setDetailsStatus('loading');
        setDetailsError('');

        try {
            const result = await getStudent(studentId);

            setSelectedStudent(result.data);
            setDetailsStatus('success');
        } catch (requestError) {
            setSelectedStudent(null);
            setDetailsError(
                requestError?.message ??
                    'Unable to load student details.'
            );
            setDetailsStatus('error');
        }
    }
    function handleAccountStatusUpdated(updatedUser) {
    setSelectedStudent((currentStudent) => {
        if (!currentStudent) return currentStudent;

        return {
            ...currentStudent,
            accountStatus: updatedUser.accountStatus,
        };
    });
}
    function handleBack() {
        setSelectedStudent(null);
        setDetailsStatus('idle');
        setDetailsError('');
    }

if (selectedStudent) {
    const isCoordinator = location.pathname.startsWith('/coordinator/');
    const studentId = selectedStudent.id ?? selectedStudent._id;

    return (
<div className="space-y-4">
    <StudentDetails
        student={selectedStudent}
        onBack={handleBack}
        onAccountStatusUpdated={handleAccountStatusUpdated}
        canManageAccount={isAdministratorView}
        academicRecordsPath={
            isCoordinator &&
            studentId &&
            selectedStudent.studentType === 'ADVISING'
                ? `/coordinator/students/${encodeURIComponent(
                      studentId,
                  )}/academic-records`
                : null
        }
        schedulePath={
            studentId
                ? (isCoordinator
                      ? `/coordinator/students/${encodeURIComponent(
                            studentId,
                        )}/schedule`
                      : `/admin/students/${encodeURIComponent(
                            studentId,
                        )}/schedule`)
                : null
        }
        mandatoryCoursesPath={
            isCoordinator && studentId
                ? `/coordinator/students/${encodeURIComponent(
                      studentId,
                  )}/mandatory-courses`
                : null
        }
        schedulingReviewPath={
            isCoordinator &&
            studentId &&
            selectedStudent.studentType === 'ADVISING'
                ? `/coordinator/students/${encodeURIComponent(
                      studentId,
                  )}/scheduling-review`
                : null
        }
    />
</div>
    );
}

    return (
        <main className="space-y-6">
            <div>
                <h1 className="text-3xl font-semibold">
                    Student Management
                </h1>

                <p className="mt-1 text-muted-foreground">
                    Search, filter, and review GUC student records.
                </p>
            </div>

            <StudentDirectoryControls
                criteria={criteria}
                options={options}
                optionsStatus={optionsStatus}
                updateCriterion={updateCriterion}
                resetFilters={resetFilters}
            />

            {optionsStatus === 'error' && (
                <div className="rounded-lg border border-destructive/40 p-4">
                    <p className="font-medium">
                        Unable to load filter options
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {optionsError}
                    </p>
                </div>
            )}
            {status === 'loading' && (
                <div className="rounded-lg border border-border p-6 text-muted-foreground">
                    Loading students...
                </div>
            )}

            {status === 'error' && (
                <div className="rounded-lg border border-destructive/40 p-6">
                    <p className="font-medium">
                        Unable to load students
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {error}
                    </p>
                </div>
            )}

            {detailsStatus === 'loading' && (
                <div className="rounded-lg border border-border p-6 text-muted-foreground">
                    Loading student details...
                </div>
            )}

            {detailsStatus === 'error' && (
                <div className="rounded-lg border border-destructive/40 p-6">
                    <p className="font-medium">
                        Unable to load student details
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {detailsError}
                    </p>
                </div>
            )}

            {status === 'success' && (
                <>
                    <StudentDirectoryTable
                        students={students}
                        onViewStudent={handleViewStudent}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                        <p>
                            {meta.total} student
                            {meta.total === 1 ? '' : 's'} found
                        </p>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                className="rounded-md border border-input px-3 py-2 disabled:opacity-50"
                                disabled={meta.page <= 1}
                                onClick={() =>
                                    updateCriterion(
                                        'page',
                                        meta.page - 1
                                    )
                                }
                            >
                                Previous
                            </button>

                            <span>
                                Page {meta.page} of{' '}
                                {Math.max(
                                    meta.totalPages,
                                    1
                                )}
                            </span>

                            <button
                                type="button"
                                className="rounded-md border border-input px-3 py-2 disabled:opacity-50"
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
                            </button>
                        </div>
                    </div>
                </>
            )}
        </main>
    );
}