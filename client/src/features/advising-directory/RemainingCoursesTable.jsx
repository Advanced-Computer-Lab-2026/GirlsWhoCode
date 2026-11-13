import { displayValue } from './presentation.js';

export function RemainingCoursesTable({ courses, missingSemester = '—' }) {
    return (
        <div className="overflow-x-auto">
            <table className="academic-records-table w-full text-left text-sm">
                <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                        <th className="pb-2 pr-4 font-semibold">Code</th>
                        <th className="pb-2 pr-4 font-semibold">Course Title</th>
                        <th className="pb-2 pr-4 font-semibold text-center">Credits</th>
                        <th className="pb-2 pr-4 font-semibold text-center">Semester</th>
                        <th className="pb-2 pr-4 font-semibold">Prerequisites</th>
                        <th className="pb-2 font-semibold">Offered Seasons</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                    {courses.map((c) => {
                        const seasons = c.offeringSeasons?.length
                            ? c.offeringSeasons.map((s) => s.charAt(0) + s.slice(1).toLowerCase()).join(', ')
                            : 'Not available';
                        return (
                            <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                <td className="py-2 pr-4 font-mono font-medium text-foreground">{displayValue(c.courseCode)}</td>
                                <td className="py-2 pr-4 text-foreground">{displayValue(c.name)}</td>
                                <td className="py-2 pr-4 text-center font-mono text-muted-foreground">{displayValue(c.creditHours)}</td>
                                <td className="py-2 pr-4 text-center font-mono text-xs">
                                    {c.recommendedSemester ? `Sem ${c.recommendedSemester}` : missingSemester}
                                </td>
                                <td className="py-2 pr-4 text-xs">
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
                                <td className="py-2 text-muted-foreground text-xs">{seasons}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
