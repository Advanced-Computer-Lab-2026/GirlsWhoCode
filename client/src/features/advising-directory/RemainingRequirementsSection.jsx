import { AlertTriangle } from 'lucide-react';
import { groupRemainingCourses } from './courseGrouping.js';
import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

export function RemainingRequirementsSection({
    history,
    loading = false,
    error = false,
    onRetry,
}) {
    if (loading) {
        return (
            <div className="rounded-xl border border-border bg-card p-12">
                <PageLoadingFallback />
            </div>
        );
    }

    if (error) {
        return (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-5 space-y-2">
                <p className="text-sm font-medium text-destructive">Unable to load degree requirements.</p>
                {onRetry && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                )}
            </div>
        );
    }

    if (!history) return null;

    const groups = groupRemainingCourses(history.remainingCourses);

    return (
        <div className="space-y-6">
            {/* Undeclared Major Warning */}
            {history.isMajorUndeclared && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-300 text-sm space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>Undeclared Major (General {val(history.faculty)})</span>
                    </div>
                    <p className="text-xs opacity-90">
                        Curriculum selection for undeclared majors is awaiting confirmation. The catalogue shown reflects the stored faculty and major information.
                    </p>
                </div>
            )}

            {/* Remaining Non-Electives Card */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                        <h2 className="text-base font-semibold">Remaining Non-Elective Courses</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Uncompleted core and humanities requirements for {val(history.major || history.faculty)}.
                        </p>
                    </div>
                    <span className="rounded-full bg-muted border border-border px-2.5 py-0.5 text-xs font-semibold">
                        {groups.nonElectives.length} Courses
                    </span>
                </div>

                {!groups.nonElectives.length ? (
                    <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                        No uncompleted non-elective courses found in the curriculum.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                    <th className="pb-3 pr-4 font-semibold">Code</th>
                                    <th className="pb-3 pr-4 font-semibold">Course Title</th>
                                    <th className="pb-3 pr-4 font-semibold text-center">Credits</th>
                                    <th className="pb-3 pr-4 font-semibold text-center">Semester</th>
                                    <th className="pb-3 pr-4 font-semibold">Prerequisites</th>
                                    <th className="pb-3 font-semibold">Offered Seasons</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {groups.nonElectives.map((c) => {
                                    const seasons = c.offeringSeasons?.length
                                        ? c.offeringSeasons.map((s) => s.charAt(0) + s.slice(1).toLowerCase()).join(', ')
                                        : 'Not available';
                                    return (
                                        <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                            <td className="py-2.5 pr-4 font-mono font-medium text-foreground">{val(c.courseCode)}</td>
                                            <td className="py-2.5 pr-4 text-foreground">{val(c.name)}</td>
                                            <td className="py-2.5 pr-4 text-center font-mono text-muted-foreground">{val(c.creditHours)}</td>
                                            <td className="py-2.5 pr-4 text-center font-mono text-xs">
                                                {c.recommendedSemester ? `Sem ${c.recommendedSemester}` : '—'}
                                            </td>
                                            <td className="py-2.5 pr-4 text-xs">
                                                {c.prerequisites?.length ? (
                                                    <div className="flex flex-wrap gap-1">
                                                        {c.prerequisites.map((p) => (
                                                            <span key={p.courseCode} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                                                                {p.courseCode}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-muted-foreground">None</span>
                                                )}
                                            </td>
                                            <td className="py-2.5 text-muted-foreground text-xs">{seasons}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <p className="text-xs text-muted-foreground">
                Transfer credit is counted only when explicitly recorded as a completed course. Curriculum selection for undeclared majors remains subject to confirmation.
            </p>
        </div>
    );
}
