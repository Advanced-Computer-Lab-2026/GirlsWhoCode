import { Button } from '@/components/ui/button';
import { displayAdvisor, displayStatus, displayUpdatedAt, displayValue } from './presentation.js';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

function StatusBadge({ status }) {
    const s = String(status || '').toLowerCase();
    let colorClass = 'bg-muted text-muted-foreground border-border';
    if (s === 'processed') {
        colorClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    } else if (s === 'ready_for_student_review') {
        colorClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    } else if (s === 'draft') {
        colorClass = 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30';
    } else if (s === 'change_request_pending') {
        colorClass = 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30';
    } else if (s === 'reopened') {
        colorClass = 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30';
    }
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${colorClass}`}>
            {displayStatus(status)}
        </span>
    );
}

export function AdvisingDirectoryResults({
    students = [],
    meta,
    loading = false,
    error = false,
    onRetry,
    onSelectStudent,
    onPageChange,
}) {
    if (loading) return (
        <div className="rounded-xl border border-border bg-card p-12">
            <PageLoadingFallback />
        </div>
    );
    if (error) return (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
            <p className="text-sm font-medium text-destructive">Unable to load advising students.</p>
            {onRetry && <Button type="button" size="sm" onClick={onRetry}>Try again</Button>}
        </div>
    );

    return (
        <section aria-label="Advising-student results" className="space-y-4">
            {students.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center space-y-2">
                    <p className="text-base font-semibold">No students found</p>
                    <p className="text-sm text-muted-foreground">
                        No advising students match the current search query and filters.
                    </p>
                </div>
            ) : (
                <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <caption className="sr-only">Advising students roster. Times are in Cairo.</caption>
                            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground border-b border-border">
                                <tr>
                                    {['Student ID', 'Student Name', 'GUC Email', 'Advisor', 'Schedule Status', 'Blocking Step', 'Last Cairo Update', 'Actions'].map((label) => (
                                        <th key={label} scope="col" className="p-3.5 font-semibold">{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {students.map((student) => (
                                    <tr key={student.id} className="hover:bg-muted/30 transition-colors">
                                        <th scope="row" className="p-3.5 font-mono font-medium text-primary">
                                            {displayValue(student.studentNumber)}
                                        </th>
                                        <td className="p-3.5 font-medium text-foreground">{displayValue(student.fullName)}</td>
                                        <td className="p-3.5 text-xs text-muted-foreground font-mono">{displayValue(student.gucEmail)}</td>
                                        <td className="p-3.5 text-foreground">{displayAdvisor(student)}</td>
                                        <td className="p-3.5">
                                            <StatusBadge status={student.workflowStatus} />
                                        </td>
                                        <td className="p-3.5">
                                            {student.blockingStep === null ? (
                                                <span className="text-xs text-muted-foreground">None</span>
                                            ) : (
                                                <span className="rounded-md bg-destructive/10 text-destructive border border-destructive/20 px-2 py-0.5 text-xs font-medium">
                                                    {displayValue(student.blockingStep)}
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-3.5 text-xs text-muted-foreground">{displayUpdatedAt(student.workflowLastUpdatedAt)}</td>
                                        <td className="p-3.5">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={!onSelectStudent}
                                                onClick={() => onSelectStudent(student.id)}
                                                aria-label={`View details for ${student.fullName || student.studentNumber}`}
                                                className="text-xs"
                                            >
                                                View Details →
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {meta && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3">
                            <p className="text-xs text-muted-foreground">
                                Showing {students.length} of {meta.total} advising students · Page {meta.page} of {Math.max(1, meta.totalPages)}
                            </p>
                            <nav aria-label="Results pages" className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={meta.page <= 1 || !onPageChange}
                                    onClick={() => onPageChange(meta.page - 1)}
                                >
                                    Previous
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={meta.page >= meta.totalPages || !onPageChange}
                                    onClick={() => onPageChange(meta.page + 1)}
                                >
                                    Next
                                </Button>
                            </nav>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
