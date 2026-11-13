import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function termLabel(term) {
    if (!term) return 'Not available';
    return `${term.academicYear} ${term.season.charAt(0) + term.season.slice(1).toLowerCase()}`;
}

function GradeBadge({ grade, isTransfer }) {
    const g = String(grade ?? '').toUpperCase();
    if (g === 'TR' || isTransfer) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-400"
                title="Transfer credit from prior accredited study"
            >
                TR · Transfer
            </span>
        );
    }
    if (!grade) return <span className="text-muted-foreground">—</span>;
    let colorClass = 'bg-muted text-muted-foreground border-border';
    if (g.startsWith('A')) {
        colorClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    } else if (g.startsWith('B')) {
        colorClass = 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30';
    } else if (g.startsWith('C')) {
        colorClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    } else if (g.startsWith('D')) {
        colorClass = 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30';
    } else if (g.startsWith('F')) {
        colorClass = 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
    }
    return (
        <span className={`inline-flex items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${colorClass}`}>
            {g}
        </span>
    );
}

export function CompletedCoursesSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load completed courses.</AcademicRecordsError>;
    }

    if (!history) return null;

    const completedCourses = history.completedCourses ?? [];

    return (
        <AcademicRecordsSection
            title="Completed Courses History"
            description="Official graded courses successfully completed across previous academic terms."
            count={showCount ? `${completedCourses.length} Courses Completed` : null}
        >
            {!completedCourses.length ? (
                <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    No completed courses on record.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="academic-records-table w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                <th className="pb-2 pr-4 font-semibold">Code</th>
                                <th className="pb-2 pr-4 font-semibold">Course Title</th>
                                <th className="pb-2 pr-4 font-semibold text-center">Credits</th>
                                <th className="pb-2 pr-4 font-semibold text-center">Grade</th>
                                <th className="pb-2 font-semibold">Term Completed</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                            {completedCourses.map((c, i) => (
                                <tr key={`${c.courseCode}-${i}`} className="hover:bg-muted/30 transition-colors">
                                    <td className="py-2 pr-4 font-mono font-medium text-foreground">{val(c.courseCode)}</td>
                                    <td className="py-2 pr-4 text-foreground">{val(c.name)}</td>
                                    <td className="py-2 pr-4 text-center font-mono text-muted-foreground">{val(c.creditHours)}</td>
                                    <td className="py-2 pr-4 text-center">
                                        <GradeBadge grade={c.grade} isTransfer={c.isTransferCredit} />
                                    </td>
                                    <td className="py-2 text-muted-foreground text-xs font-medium">{termLabel(c.term)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </AcademicRecordsSection>
    );
}
