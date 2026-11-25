import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import { useState } from 'react';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import { SkeletonLine } from '@/features/student-scheduling/SchedulingContentSkeleton.jsx';
import { ChevronDown, FileText } from 'lucide-react';
import { Download } from 'lucide-react';
import { downloadTranscript } from '../../api/advisingStudents.js';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AcademicRecordsError, AcademicRecordsLoading } from './AcademicRecordsSection.jsx';
import { displayValue } from './presentation.js';

// ─── helpers ──────────────────────────────────────────────────────────────────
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
    return <span className="text-xs text-muted-foreground whitespace-nowrap">{displayValue(status)}</span>;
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

const columns = [
    { key: 'courseCode', label: 'Course Code', render: (course) => displayValue(course.courseCode) },
    { key: 'name', label: 'Course Title', render: (course) => displayValue(course.name) },
    { key: 'creditHours', label: 'Credits', render: (course) => `${displayValue(course.creditHours)} Cr` },
    { key: 'grade', label: 'Grade', render: (course) => <GradeBadge grade={course.grade} /> },
    { key: 'status', label: 'Attempt Result', render: (course) => <ResultBadge status={course.status} /> },
];

function TranscriptLoading() {
    const labels = ['Course Code', 'Course Title', 'Credits', 'Grade', 'Attempt Result'];
    return <section className="academic-records-transcript-loading rounded-xl border border-border bg-card p-4 space-y-3" role="status" aria-label="Loading transcript" aria-busy="true">
        <span className="sr-only">Loading transcript</span>
        <div className="flex items-center justify-between border-b border-border pb-3" aria-hidden="true">
            <SkeletonLine width="9rem" height={18} />
            <SkeletonLine width="8rem" height={20} />
        </div>
        <div className="academic-records-loading-table" aria-hidden="true">
            <table className="guc-student-table"><thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{Array.from({ length: 4 }, (_, index) => <tr key={index}>
                    <td><SkeletonLine width="5.5rem" /></td>
                    <td><SkeletonLine width="min(19rem, 85%)" /></td>
                    <td><SkeletonLine width="3rem" /></td>
                    <td><SkeletonLine width="2.5rem" height={20} /></td>
                    <td><SkeletonLine width="5rem" height={22} /></td>
                </tr>)}</tbody>
            </table>
        </div>
    </section>;
}

function TranscriptTable({ season, rows, pageSize, collapsible = false, refined = false }) {
    const [expanded, setExpanded] = useState(true);
    if (!rows?.length) return null;
    const totalCredits = rows.reduce((total, course) => total + (Number(course.creditHours) || 0), 0);
    const totals = refined ? `${rows.length} ${rows.length === 1 ? 'Course' : 'Courses'} · ${totalCredits} ${totalCredits === 1 ? 'Credit' : 'Credits'}` : `${rows.length} Courses · ${totalCredits} Credits`;
    const semesterId = `transcript-${season.toLowerCase()}`;
    const table = collapsible ?
        <TableWithoutCheckboxes className="academic-records-table transcript-records-table"
            scrollLabel={refined ? `${BUCKET_LABELS[season]} courses table` : undefined}
            columns={columns} rows={rows.map((course, index) => ({ ...course, rowId: `${course.courseCode}-${index}` }))}
            getRowId={course => course.rowId} /> :
        <PaginatedTable integrated={refined} itemLabel="courses" pageSize={pageSize}
            className="academic-records-table transcript-records-table"
            scrollLabel={refined ? `${BUCKET_LABELS[season]} courses table` : undefined}
            columns={columns} rows={rows.map((course, index) => ({ ...course, rowId: `${course.courseCode}-${index}` }))}
            getRowId={course => course.rowId} />;

    return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        {collapsible ? (
            <button type="button" className="academic-records-semester-toggle" aria-expanded={expanded}
                aria-controls={semesterId} onClick={() => setExpanded(open => !open)}>
                <span className="text-base font-semibold text-foreground">{BUCKET_LABELS[season]}</span>
                <span className="academic-records-semester-meta">
                    <span className="rounded-full bg-muted border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{totals}</span>
                    <ChevronDown size={18} aria-hidden="true" className={expanded ? 'academic-records-chevron--open' : ''}/>
                </span>
            </button>
        ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <h3 className="text-base font-semibold text-foreground">{BUCKET_LABELS[season]}</h3>
                <span className="rounded-full bg-muted border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{totals}</span>
            </div>
        )}
        <div id={collapsible ? semesterId : undefined} hidden={collapsible && !expanded}>{table}</div>
    </section>;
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
    pageSize,
    studentConsolidated = false,
    refined = false,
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
        <section aria-label="Official Academic Transcript" className="transcript-content space-y-3">
            {/* ── Control Bar: Academic Year Selector & Download Action ── */}
            <div className="academic-records-transcript-controls rounded-xl border border-border bg-card p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className={studentConsolidated ? "space-y-2 w-full sm:max-w-sm" : "space-y-2"}>
                    <label htmlFor={studentConsolidated ? "advising-transcript-year" : undefined} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                        Select Academic Year
                    </label>
                    {studentConsolidated ? (
                        availableYears?.length ? (
                            <Select value={selectedYear || undefined} onValueChange={onSelectYear}>
                                <SelectTrigger id="advising-transcript-year" aria-label="Academic year" className="w-full">
                                    <SelectValue>{selectedYear || 'Select an academic year'}</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {availableYears.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        ) : <p className="text-sm text-muted-foreground">No academic year records on file.</p>
                    ) : (
                    <div className="flex flex-wrap items-center gap-2">
                        {availableYears?.length > 0 ? (
                            availableYears.map((y) => (
                                <button
                                    key={y}
                                    type="button"
                                    aria-pressed={selectedYear === y}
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
                    )}
                </div>

                {studentConsolidated && !loading && !error && !selectedYear && (
                    <div className="academic-records-transcript-prompt" role="status">
                        <FileText size={20} aria-hidden="true" />
                        <div>
                            <h3 className="text-sm font-semibold">{availableYears?.length ? 'Choose an academic year' : 'No transcript years available'}</h3>
                            <p className="text-sm text-muted-foreground">
                                {availableYears?.length
                                    ? 'Select an attended year to view your results.'
                                    : 'Your academic transcript will appear here when results are recorded.'}
                            </p>
                        </div>
                    </div>
                )}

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

            {loading && (studentConsolidated ? <TranscriptLoading /> : <AcademicRecordsLoading />)}

            {error && (
                <AcademicRecordsError onRetry={onRetry}>
                    Unable to load transcript for {selectedYear}.
                </AcademicRecordsError>
            )}

            {!studentConsolidated && !loading && !error && !selectedYear && (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center space-y-2">
                    {studentConsolidated && <FileText size={24} aria-hidden="true" />}
                    <h3 className="text-base font-semibold">Choose an academic year</h3>
                    <p className="text-sm text-muted-foreground">Select an attended year above to view your results by semester and download the official transcript.</p>
                </div>
            )}

            {!loading && !error && transcript && (
                <div className="transcript-content space-y-3">
                    {!hasResults ? (
                        <div className={studentConsolidated ? 'academic-records-empty' : 'rounded-xl border border-border bg-card p-4 text-center text-sm text-muted-foreground'}>
                            {studentConsolidated && <FileText size={24} aria-hidden="true" />}
                            <h3 className="text-base font-semibold">No transcript results for {transcript.academicYear}</h3>
                            <p className="text-sm text-muted-foreground">No course attempts are recorded for this academic year. Try another attended year.</p>
                        </div>
                    ) : (
                        Object.keys(BUCKET_LABELS).map((bucket) => (
                            <TranscriptTable key={bucket} season={bucket} rows={transcript.results[bucket]} pageSize={pageSize} collapsible={studentConsolidated} refined={refined} />
                        ))
                    )}
                </div>
            )}
        </section>
    );
}
