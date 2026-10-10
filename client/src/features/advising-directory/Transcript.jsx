import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadTranscript } from '../../api/advisingStudents.js';
import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

// ─── helpers ──────────────────────────────────────────────────────────────────
function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

const BUCKET_LABELS = {
    WINTER: 'Winter Semester',
    SPRING: 'Spring Semester',
    SUMMER: 'Summer Session',
    FIRST_MAKEUP: 'First Makeup Examination',
    SECOND_MAKEUP: 'Second Makeup Examination',
};

function ResultBadge({ status }) {
    const s = String(status || '').toLowerCase();
    if (s === 'completed') {
        return (
            <span className="inline-flex items-center rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                Completed
            </span>
        );
    }
    if (s === 'failed') {
        return (
            <span className="inline-flex items-center rounded-md bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
                Failed
            </span>
        );
    }
    if (s === 'unattended') {
        return (
            <span className="inline-flex items-center rounded-md bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                Unattended
            </span>
        );
    }
    return <span className="text-xs text-muted-foreground whitespace-nowrap">{val(status)}</span>;
}

function GradeBadge({ grade }) {
    if (!grade) return <span className="text-muted-foreground text-xs">—</span>;
    const g = String(grade).toUpperCase();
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

function TranscriptTable({ season, rows }) {
    if (!rows?.length) return null;
    const totalCredits = rows.reduce((acc, r) => acc + (Number(r.creditHours) || 0), 0);

    return (
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <h3 className="text-base font-semibold text-foreground">{BUCKET_LABELS[season] || season}</h3>
                <span className="rounded-full bg-muted border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    {rows.length} Courses · {totalCredits} Credits
                </span>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                            <th className="pb-3 pr-4 font-semibold">Course Code</th>
                            <th className="pb-3 pr-4 font-semibold">Course Title</th>
                            <th className="pb-3 pr-4 font-semibold text-center">Credits</th>
                            <th className="pb-3 pr-4 font-semibold text-center">Grade</th>
                            <th className="pb-3 font-semibold">Attempt Result</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                        {rows.map((r, i) => (
                            <tr key={`${r.courseCode}-${i}`} className="hover:bg-muted/30 transition-colors">
                                <td className="py-3 pr-4 font-mono font-medium text-foreground">{val(r.courseCode)}</td>
                                <td className="py-3 pr-4 text-foreground">{val(r.name)}</td>
                                <td className="py-3 pr-4 text-center font-mono text-muted-foreground">{val(r.creditHours)} Cr</td>
                                <td className="py-3 pr-4 text-center">
                                    <GradeBadge grade={r.grade} />
                                </td>
                                <td className="py-3">
                                    <ResultBadge status={r.status} />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ─── main component ───────────────────────────────────────────────────────────
export function Transcript({
    studentId,
    availableYears,
    selectedYear,
    onSelectYear,
    transcript,
    loading,
    error,
    onRetry,
}) {
    const [download, setDownload] = useState({ pending: false, error: null });

    async function savePdf() {
        if (!transcript?.academicYear) return;
        setDownload({ pending: true, error: null });
        try {
            const blob = await downloadTranscript(studentId, transcript.academicYear);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `transcript-${transcript.studentNumber || 'record'}-${transcript.academicYear.replace('/', '-')}.pdf`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setDownload({ pending: false, error: null });
        } catch (err) {
            setDownload({
                pending: false,
                error: err.response?.data?.error?.message || 'Unable to download transcript. Please try again.',
            });
        }
    }

    const hasResults = transcript?.results &&
        Object.values(transcript.results).some((bucket) => bucket.length > 0);

    return (
        <section aria-label="Official Academic Transcript" className="space-y-6">
            {/* ── Control Bar: Academic Year Selector & Download Action ── */}
            <div className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                        Select Academic Year
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                        {availableYears?.length > 0 ? (
                            availableYears.map((y) => (
                                <button
                                    key={y}
                                    type="button"
                                    onClick={() => onSelectYear(y)}
                                    className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                                        selectedYear === y
                                            ? 'bg-primary text-primary-foreground shadow-xs'
                                            : 'bg-muted hover:bg-muted/80 text-foreground border border-border'
                                    }`}
                                >
                                    {y}
                                </button>
                            ))
                        ) : (
                            <p className="text-sm text-muted-foreground">No academic year records on file.</p>
                        )}
                    </div>
                </div>

                {transcript && (
                    <div className="flex flex-col sm:items-end gap-1">
                        <Button
                            type="button"
                            disabled={download.pending}
                            onClick={savePdf}
                            className="inline-flex items-center gap-2"
                        >
                            <Download className="size-4" />
                            <span>{download.pending ? 'Generating PDF…' : 'Download Official Transcript PDF'}</span>
                        </Button>
                        {download.error && <p role="alert" className="text-xs text-destructive">{download.error}</p>}
                    </div>
                )}
            </div>

            {loading && (
                <div className="rounded-xl border border-border bg-card p-12">
                    <PageLoadingFallback />
                </div>
            )}

            {error && (
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <p className="text-sm font-medium text-destructive">Unable to load transcript for {selectedYear}.</p>
                    {onRetry && <Button type="button" variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
                </div>
            )}

            {!loading && !error && !selectedYear && (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center space-y-2">
                    <p className="text-base font-semibold">Choose an Academic Year</p>
                    <p className="text-sm text-muted-foreground">
                        Select one of the attended academic years above to view course grades and download the official PDF transcript.
                    </p>
                </div>
            )}

            {!loading && !error && transcript && (
                <div className="space-y-6">
                    {!hasResults ? (
                        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                            No enrolled course records found for academic year {transcript.academicYear}.
                        </div>
                    ) : (
                        ['WINTER', 'SPRING', 'SUMMER', 'FIRST_MAKEUP', 'SECOND_MAKEUP'].map((bucket) => (
                            <TranscriptTable key={bucket} season={bucket} rows={transcript.results[bucket]} />
                        ))
                    )}
                </div>
            )}
        </section>
    );
}
