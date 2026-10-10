import { groupRemainingCourses } from './courseGrouping.js';
import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

export function ElectiveChoicesSection({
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
                <p className="text-sm font-medium text-destructive">Unable to load elective choices.</p>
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
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                    <h2 className="text-base font-semibold">Available Elective Choices</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Uncompleted catalogue choices, not individually mandatory courses. The supplied curriculum places two elective slots in semester 9 and two in semester 10 for both CS and DMET majors within MET. Elective fulfilment rules are awaiting confirmation.
                    </p>
                </div>
                <span className="rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    {groups.electives.length} Choices
                </span>
            </div>

            <div className="space-y-4">
                {!groups.electives.length ? (
                    <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                        No uncompleted elective choices found for this curriculum. This does not establish that elective requirements are fulfilled.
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
                                {groups.electives.map((c) => {
                                    const seasons = c.offeringSeasons?.length
                                        ? c.offeringSeasons.map((s) => s.charAt(0) + s.slice(1).toLowerCase()).join(', ')
                                        : 'Not available';
                                    return (
                                        <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                            <td className="py-2.5 pr-4 font-mono font-medium text-foreground">{val(c.courseCode)}</td>
                                            <td className="py-2.5 pr-4 text-foreground">{val(c.name)}</td>
                                            <td className="py-2.5 pr-4 text-center font-mono text-muted-foreground">{val(c.creditHours)}</td>
                                            <td className="py-2.5 pr-4 text-center font-mono text-xs">
                                                {c.recommendedSemester ? `Sem ${c.recommendedSemester}` : 'Not available'}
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
        </div>
    );
}
