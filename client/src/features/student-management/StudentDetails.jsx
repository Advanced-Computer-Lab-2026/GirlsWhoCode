import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import AccountStatusAction from './AccountStatusAction';

function formatValue(value) {
    if (value === null || value === undefined || value === '') {
        return '—';
    }

    return String(value)
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
}

export function StudentDetails({
    student,
    onBack,
    mandatoryCoursesPath,
    onAccountStatusUpdated,
    canManageAccount = false,
    academicRecordsPath,
    schedulePath,
    schedulingReviewPath,
}) {
    if (!student) return null;

    return (
        <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-semibold">
                        {student.fullName ?? 'Student details'}
                    </h2>

                    <p className="text-sm text-muted-foreground">
                        {student.studentNumber}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {academicRecordsPath &&
                        student.studentType === 'ADVISING' && (
                            <Button asChild variant="default">
                                <Link to={academicRecordsPath}>
                                    View Academic Records →
                                </Link>
                            </Button>
                        )}

                    {schedulingReviewPath ? (
                        <Button asChild variant="outline">
                            <Link to={schedulingReviewPath}>
                                Schedule & Preferences Review →
                            </Link>
                        </Button>
                    ) : schedulePath ? (
                        <Button asChild variant="outline">
                            <Link to={schedulePath}>
                                View Schedule
                            </Link>
                        </Button>
                    ) : null}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={onBack}
                    >
                        Back to students
                    </Button>
                </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem
                    label="GUC email"
                    value={student.gucEmail}
                />

                <DetailItem
                    label="Student type"
                    value={formatValue(student.studentType)}
                />

                <DetailItem
                    label="Faculty"
                    value={student.faculty}
                />

                <DetailItem
                    label="Major"
                    value={student.major}
                />

                <DetailItem
                    label="Current semester"
                    value={student.currentSemester}
                />

                <DetailItem
                    label="Enrollment status"
                    value={formatValue(student.enrollmentStatus)}
                />

                <DetailItem
                    label="Academic standing"
                    value={formatValue(student.academicStanding)}
                />

                <DetailItem
                    label="Advisor"
                    value={student.assignedAdvisor?.fullName}
                />

                <DetailItem
                    label="Workflow status"
                    value={formatValue(student.workflowStatus)}
                />

                <DetailItem
                    label="Blocking step"
                    value={formatValue(student.blockingStep)}
                />

                <DetailItem
                    label="Completed hours"
                    value={student.completedHours}
                />

                <DetailItem
                    label="GPA"
                    value={student.gpa}
                />

                <DetailItem
                    label="Account status"
                    value={formatValue(student.accountStatus)}
                />

                <DetailItem
                    label="Workflow last updated"
                    value={
                        student.workflowLastUpdatedAt
                            ? new Date(
                                  student.workflowLastUpdatedAt,
                              ).toLocaleString()
                            : null
                    }
                />
            </div>

            {canManageAccount && (
                <div className="rounded-lg border border-border p-4">
                    <h3 className="text-lg font-semibold">
                        Account Management
                    </h3>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Activate or deactivate this user's account.
                    </p>

                    <div className="mt-4">
                        <AccountStatusAction
                            userId={student.userId}
                            accountStatus={student.accountStatus}
                            onUpdated={onAccountStatusUpdated}
                        />
                    </div>
                </div>
            )}

            {mandatoryCoursesPath &&
                student.studentType === 'ADVISING' && (
                    <Link
                        to={mandatoryCoursesPath}
                        className="inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
                    >
                        View mandatory courses
                    </Link>
                )}
        </section>
    );
}

function DetailItem({ label, value }) {
    return (
        <div className="rounded-lg border border-border p-4">
            <p className="text-sm text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 font-medium">
                {value ?? '—'}
            </p>
        </div>
    );
}