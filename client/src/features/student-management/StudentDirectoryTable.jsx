import { Button } from '@/components/ui/button';

function formatStatus(value) {
    if (!value) return '—';

    return value
        .split('_')
        .map(
            (part) =>
                part.charAt(0).toUpperCase() +
                part.slice(1)
        )
        .join(' ');
}

export function StudentDirectoryTable({
    students,
    onViewStudent,
}) {
    if (!students.length) {
        return (
            <div className="rounded-lg border border-border p-6 text-center text-muted-foreground">
                No students found.
            </div>
        );
    }

    return (
        <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[1100px] text-sm">
                <thead className="bg-muted/50">
                    <tr>
                        <th className="px-4 py-3 text-left">
                            Student ID
                        </th>

                        <th className="px-4 py-3 text-left">
                            Name
                        </th>

                        <th className="px-4 py-3 text-left">
                            Email
                        </th>

                        <th className="px-4 py-3 text-left">
                            Type
                        </th>

                        <th className="px-4 py-3 text-left">
                            Major
                        </th>

                        <th className="px-4 py-3 text-left">
                            Semester
                        </th>

                        <th className="px-4 py-3 text-left">
                            Advisor
                        </th>

                        <th className="px-4 py-3 text-left">
                            Workflow status
                        </th>

                        <th className="px-4 py-3 text-left">
                            Blocking step
                        </th>

                        <th className="px-4 py-3 text-left">
                            Account
                        </th>

                        <th className="px-4 py-3 text-right">
                            Action
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {students.map((student) => (
                        <tr
                            key={student.id}
                            className="border-t border-border"
                        >
                            <td className="px-4 py-3">
                                {student.studentNumber}
                            </td>

                            <td className="px-4 py-3">
                                {student.fullName ?? '—'}
                            </td>

                            <td className="px-4 py-3">
                                {student.gucEmail ?? '—'}
                            </td>

                            <td className="px-4 py-3">
                                {formatStatus(
                                    student.studentType
                                )}
                            </td>

                            <td className="px-4 py-3">
                                {student.major ?? '—'}
                            </td>

                            <td className="px-4 py-3">
                                {student.currentSemester ??
                                    '—'}
                            </td>

                            <td className="px-4 py-3">
                                {student.assignedAdvisor
                                    ?.fullName ?? '—'}
                            </td>

                            <td className="px-4 py-3">
                                {formatStatus(
                                    student.workflowStatus
                                )}
                            </td>

                            <td className="px-4 py-3">
                                {formatStatus(
                                    student.blockingStep
                                )}
                            </td>

                            <td className="px-4 py-3">
                                {formatStatus(
                                    student.accountStatus
                                )}
                            </td>

                            <td className="px-4 py-3 text-right">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        onViewStudent(
                                            student.id
                                        )
                                    }
                                >
                                    View details
                                </Button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}