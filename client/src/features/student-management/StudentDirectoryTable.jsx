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
            <table className="w-full min-w-[1050px] text-sm">
                <thead className="bg-muted/50">
                    <tr>
                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Student ID
                        </th>

                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Name
                        </th>

                        <th className="min-w-[220px] px-3 py-3 text-left font-medium">
                            Email
                        </th>

                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Type
                        </th>

                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Major
                        </th>

                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Semester
                        </th>

                        <th className="min-w-[140px] px-3 py-3 text-left font-medium">
                            Advisor
                        </th>

                        <th className="min-w-[150px] px-3 py-3 text-left font-medium">
                            Workflow status
                        </th>

                        <th className="min-w-[170px] px-3 py-3 text-left font-medium">
                            Blocking step
                        </th>

                        <th className="whitespace-nowrap px-3 py-3 text-left font-medium">
                            Account
                        </th>

                        <th className="sticky right-0 z-20 whitespace-nowrap border-l border-border bg-muted px-3 py-3 text-right font-medium">
                            Action
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {students.map((student) => (
                        <tr
                            key={student.id}
                            className="border-t border-border hover:bg-muted/30"
                        >
                            <td className="whitespace-nowrap px-3 py-3">
                                {student.studentNumber}
                            </td>

                            <td className="min-w-[140px] px-3 py-3 font-medium">
                                {student.fullName ?? '—'}
                            </td>

                            <td className="min-w-[220px] px-3 py-3 text-muted-foreground">
                                {student.gucEmail ?? '—'}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                                {formatStatus(
                                    student.studentType
                                )}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                                {student.major ?? '—'}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                                {student.currentSemester ??
                                    '—'}
                            </td>

                            <td className="min-w-[140px] px-3 py-3">
                                {student.assignedAdvisor
                                    ?.fullName ?? '—'}
                            </td>

                            <td className="min-w-[150px] px-3 py-3">
                                {formatStatus(
                                    student.workflowStatus
                                )}
                            </td>

                            <td className="min-w-[170px] px-3 py-3">
                                {formatStatus(
                                    student.blockingStep
                                )}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                                {formatStatus(
                                    student.accountStatus
                                )}
                            </td>

                            <td className="sticky right-0 z-10 border-l border-border bg-background px-3 py-3 text-right">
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