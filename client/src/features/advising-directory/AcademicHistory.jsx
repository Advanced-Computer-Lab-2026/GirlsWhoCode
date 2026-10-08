import { groupRemainingCourses } from './courseGrouping.js';
import { Button } from '@/components/ui/button';

// ─── helpers ──────────────────────────────────────────────────────────────────
function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function statusLabel(s) {
    if (!s) return 'Not available';
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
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

// ─── main component ───────────────────────────────────────────────────────────
export function AcademicHistory({ history, loading, error, onRetry }) {
    if (loading) return <p role="status" className="p-8 text-center text-muted-foreground">Loading academic history…</p>;
    if (error) return (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-5 space-y-2">
            <p className="text-sm font-medium text-destructive">Unable to load academic history.</p>
            {onRetry && <Button type="button" variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
        </div>
    );
    if (!history) return null;

    const groups = groupRemainingCourses(history.remainingCourses);
    const completedElectives = (history.completedCourses || []).filter((c) => c.courseType?.toUpperCase() === 'ELECTIVE');
    const completedElectivesCount = completedElectives.length;
    const targetElectives = 4; // Standard GUC MET curriculum quota (Semesters 9 & 10 = 16 Cr)
    const remainingElectiveSlots = Math.max(0, targetElectives - completedElectivesCount);
    const isScheduleInRevision = history.scheduleState && history.scheduleState !== 'PROCESSED';

    return (
        <div className="space-y-6">
            {/* ── 1. Currently registered courses (Active Schedule) ── */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                        <h2 className="text-base font-semibold">Currently Registered Courses</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Courses pulled from the student's processed advising schedule for the selected term.
                        </p>
                    </div>
                    {history.currentCourses?.length > 0 && (
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                            {history.currentCourses.length} Registered
                        </span>
                    )}
                </div>

                {isScheduleInRevision ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5 text-sm">
                        <div className="flex items-center justify-between">
                            <span className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                                ℹ️ Advising Schedule Under Revision ({statusLabel(history.scheduleState?.toLowerCase())})
                            </span>
                            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:text-amber-200">
                                {history.scheduleState}
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {history.currentCoursesNote}
                        </p>
                    </div>
                ) : history.currentCoursesNote ? (
                    <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
                        ℹ {history.currentCoursesNote}
                    </div>
                ) : !history.currentCourses?.length ? (
                    <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                        No active registered courses found for the chosen term.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                    <th className="pb-3 pr-4 font-semibold">Code</th>
                                    <th className="pb-3 pr-4 font-semibold">Course Title</th>
                                    <th className="pb-3 pr-4 font-semibold text-center">Credit Hours</th>
                                    <th className="pb-3 pr-4 font-semibold">Type</th>
                                    <th className="pb-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {history.currentCourses.map((c) => (
                                    <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                        <td className="py-3 pr-4 font-mono font-medium text-primary">{val(c.courseCode)}</td>
                                        <td className="py-3 pr-4 font-medium">{val(c.name)}</td>
                                        <td className="py-3 pr-4 text-center font-mono">{val(c.creditHours)} Cr</td>
                                        <td className="py-3 pr-4 text-muted-foreground">{statusLabel(c.courseType?.toLowerCase())}</td>
                                        <td className="py-3">
                                            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                                Enrolled
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ── 2. Completed courses ── */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                        <h2 className="text-base font-semibold">Completed Courses History</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Official graded courses successfully completed across previous academic terms.
                        </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {history.completedCourses?.length ?? 0} Courses Completed
                    </span>
                </div>

                {!history.completedCourses?.length ? (
                    <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                        No completed courses on record.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                    <th className="pb-3 pr-4 font-semibold">Code</th>
                                    <th className="pb-3 pr-4 font-semibold">Course Title</th>
                                    <th className="pb-3 pr-4 font-semibold text-center">Credits</th>
                                    <th className="pb-3 pr-4 font-semibold text-center">Grade</th>
                                    <th className="pb-3 font-semibold">Term Completed</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {history.completedCourses.map((c, i) => (
                                    <tr key={`${c.courseCode}-${i}`} className="hover:bg-muted/30 transition-colors">
                                        <td className="py-2.5 pr-4 font-mono font-medium text-foreground">{val(c.courseCode)}</td>
                                        <td className="py-2.5 pr-4 text-foreground">{val(c.name)}</td>
                                        <td className="py-2.5 pr-4 text-center font-mono text-muted-foreground">{val(c.creditHours)}</td>
                                        <td className="py-2.5 pr-4 text-center">
                                            <GradeBadge grade={c.grade} isTransfer={c.isTransferCredit} />
                                        </td>
                                        <td className="py-2.5 text-muted-foreground text-xs font-medium">{termLabel(c.term)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ── 3. Undeclared Major Warning ── */}
            {history.isMajorUndeclared && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-300 text-sm space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                        ⚠️ Undeclared Major (General {val(history.faculty)})
                    </div>
                    <p className="text-xs opacity-90">
                        Displaying Faculty-wide foundation requirements only. The student must declare a specialization major (CS or DMET) to unlock upper-level curriculum requirements.
                    </p>
                </div>
            )}

            {/* ── 4. Remaining Non-Elective Courses ── */}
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

            {/* ── 5. Elective Degree Quota & Options Pool ── */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div>
                        <h2 className="text-base font-semibold">Elective Course Requirements</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Standard GUC MET curriculum requires 4 electives (16 credit hours) across Semesters 9 and 10.
                        </p>
                    </div>
                    <span className="rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {completedElectivesCount} of {targetElectives} Fulfilled
                    </span>
                </div>

                {completedElectivesCount >= targetElectives ? (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-5 flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">✓ Elective Degree Requirement Met</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                The student has successfully completed all {completedElectivesCount} required electives ({completedElectivesCount * 4} Credits).
                            </p>
                        </div>
                        <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-3 py-1 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-200">
                            {completedElectivesCount} / {targetElectives} Completed
                        </span>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Progress Bar & Summary */}
                        <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2">
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Elective Graduation Progress</span>
                                <span className="font-mono text-xs font-semibold">{completedElectivesCount} of {targetElectives} Completed ({remainingElectiveSlots} more needed)</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                    className="h-full bg-primary rounded-full transition-all"
                                    style={{ width: `${Math.min(100, (completedElectivesCount / targetElectives) * 100)}%` }}
                                />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Select {remainingElectiveSlots} course{remainingElectiveSlots === 1 ? '' : 's'} from the available elective catalogue choices below to complete degree requirements:
                            </p>
                        </div>

                        {/* Elective Pool Table */}
                        {!groups.electives.length ? (
                            <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                                No elective subjects currently found in the catalogue.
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
                                                        {c.recommendedSemester ? `Sem ${c.recommendedSemester}` : 'Sem 9–10'}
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
                )}
            </div>

            <p className="text-xs text-muted-foreground">
                Transfer credit is reflected in completed courses. Undeclared-major curriculum defaults to Faculty foundation requirements.
            </p>
        </div>
    );
}
