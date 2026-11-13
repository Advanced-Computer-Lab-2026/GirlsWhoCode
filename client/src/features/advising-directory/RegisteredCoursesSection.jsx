import { Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function statusLabel(s) {
    if (!s) return 'Not available';
    return String(s)
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
}

export function RegisteredCoursesSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load registered courses.</AcademicRecordsError>;
    }

    if (!history) return null;

    const isScheduleInRevision = history.scheduleState && history.scheduleState !== 'PROCESSED';
    const activeTerm = history.activeTerm || history.availableTerms?.find((t) => t.id === history.selectedTermId);

    return (
        <AcademicRecordsSection
            title={activeTerm
                ? `Currently Registered Courses — ${activeTerm.academicYear} (${statusLabel(activeTerm.season)})`
                : 'Currently Registered Courses'}
            description="Active enrolled courses from the student's processed advising schedule."
            count={showCount && history.currentCourses?.length > 0 ? `${history.currentCourses.length} Registered` : null}
        >
            {isScheduleInRevision ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5 text-sm">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                            <Info className="size-4 shrink-0" />
                            Advising Schedule Under Revision
                        </span>
                        <Badge variant="outline" className="border-amber-500/30 bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                            {statusLabel(history.scheduleState)}
                        </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {history.currentCoursesNote}
                    </p>
                </div>
            ) : history.currentCoursesNote ? (
                <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground flex items-center gap-2">
                    <Info className="size-4 shrink-0 text-muted-foreground" />
                    <span>{history.currentCoursesNote}</span>
                </div>
            ) : !history.currentCourses?.length ? (
                <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    No active registered courses found for the current term.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="academic-records-table w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                <th className="pb-2 pr-4 font-semibold">Code</th>
                                <th className="pb-2 pr-4 font-semibold">Course Title</th>
                                <th className="pb-2 pr-4 font-semibold text-center">Credit Hours</th>
                                <th className="pb-2 pr-4 font-semibold">Type</th>
                                <th className="pb-2 font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                            {history.currentCourses.map((c) => (
                                <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                    <td className="py-2 pr-4 font-mono font-medium text-primary">{val(c.courseCode)}</td>
                                    <td className="py-2 pr-4 font-medium">{val(c.name)}</td>
                                    <td className="py-2 pr-4 text-center font-mono">{val(c.creditHours)} Cr</td>
                                    <td className="py-2 pr-4 text-muted-foreground">{statusLabel(c.courseType?.toLowerCase())}</td>
                                    <td className="py-2">
                                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium">
                                            Enrolled
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </AcademicRecordsSection>
    );
}
