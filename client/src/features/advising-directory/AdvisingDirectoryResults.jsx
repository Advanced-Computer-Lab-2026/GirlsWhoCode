import { Button } from '@/components/ui/button';
import { displayAdvisor, displayStatus, displayUpdatedAt, displayValue } from './presentation.js';

// Props are a local view model, not a proposed shared API response.
export function AdvisingDirectoryResults({
    students = [], meta, loading = false, error = false,
    onRetry, onSelectStudent, onPageChange,
}) {
    if (loading) return <p role="status">Loading advising students…</p>;
    if (error) return (
        <div role="alert" className="space-y-3">
            <p>Unable to load advising students.</p>
            {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
        </div>
    );
    return (
        <section aria-label="Advising-student results" className="space-y-4">
            {students.length === 0 ? <p role="status">No advising students match the current search and filters.</p> : (
                <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-sm">
                        <caption className="sr-only">Advising students. Last update refers to the advising workflow; times are in Cairo.</caption>
                        <thead className="bg-muted text-muted-foreground">
                            <tr>{['Student number', 'Name', 'GUC email', 'Advisor', 'Schedule status', 'Blocking step', 'Last update (Cairo)', 'Details'].map((label) => <th key={label} scope="col" className="p-3">{label}</th>)}</tr>
                        </thead>
                        <tbody>{students.map((student) => (
                            <tr key={student.id} className="border-t border-border">
                                <th scope="row" className="p-3 font-medium">{displayValue(student.studentNumber)}</th>
                                <td className="p-3">{displayValue(student.fullName)}</td>
                                <td className="p-3">{displayValue(student.gucEmail)}</td>
                                <td className="p-3">{displayAdvisor(student)}</td>
                                <td className="p-3 capitalize">{displayStatus(student.workflowStatus)}</td>
                                <td className="p-3">{student.blockingStep === null ? 'None' : displayValue(student.blockingStep)}</td>
                                <td className="p-3">{displayUpdatedAt(student.workflowLastUpdatedAt)}</td>
                                <td className="p-3"><Button type="button" variant="outline" disabled={!onSelectStudent} onClick={() => onSelectStudent(student.id)} aria-label={`View details for ${student.fullName || student.studentNumber}`}>View details</Button></td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
            {meta && <nav aria-label="Results pages" className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" disabled={meta.page <= 1 || !onPageChange} onClick={() => onPageChange(meta.page - 1)}>Previous</Button>
                <p aria-live="polite">{meta.total} students · Page {meta.page} of {Math.max(1, meta.totalPages)}</p>
                <Button type="button" variant="outline" disabled={meta.page >= meta.totalPages || !onPageChange} onClick={() => onPageChange(meta.page + 1)}>Next</Button>
            </nav>}
        </section>
    );
}
