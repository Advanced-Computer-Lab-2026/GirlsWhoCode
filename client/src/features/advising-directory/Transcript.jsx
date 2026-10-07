import { useState } from 'react';
import { downloadTranscript } from '../../api/advisingStudents.js';
import { Button } from '@/components/ui/button';

// ─── helpers ──────────────────────────────────────────────────────────────────
function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}
function statusLabel(s) {
    if (!s) return 'Not available';
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
}

const BUCKET_LABELS = {
    WINTER: 'Winter',
    SPRING: 'Spring',
    SUMMER: 'Summer',
    FIRST_MAKEUP: 'First Makeup',
    SECOND_MAKEUP: 'Second Makeup',
};

// ─── sub-components ───────────────────────────────────────────────────────────
function TranscriptTable({ season, rows }) {
    if (!rows?.length) return null;
    return (
        <section aria-label={`${BUCKET_LABELS[season]} results`} className="mt-4">
            <h4 className="font-medium mb-2">{BUCKET_LABELS[season]}</h4>
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <caption className="sr-only">{BUCKET_LABELS[season]} transcript results</caption>
                    <thead>
                        <tr className="border-b border-border text-muted-foreground">
                            <th scope="col" className="pb-2 pr-4 font-medium">Code</th>
                            <th scope="col" className="pb-2 pr-4 font-medium">Name</th>
                            <th scope="col" className="pb-2 pr-4 font-medium text-center">Credits</th>
                            <th scope="col" className="pb-2 pr-4 font-medium text-center">Grade</th>
                            <th scope="col" className="pb-2 font-medium">Result</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={`${r.courseCode}-${i}`} className="border-b border-border last:border-0">
                                <td className="py-2 pr-4 font-mono text-sm">{val(r.courseCode)}</td>
                                <td className="py-2 pr-4 text-sm">{val(r.name)}</td>
                                <td className="py-2 pr-4 text-sm text-center">{val(r.creditHours)}</td>
                                <td className="py-2 pr-4 text-sm text-center">{val(r.grade)}</td>
                                <td className="py-2 text-sm">{statusLabel(r.status)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

// ─── year picker ──────────────────────────────────────────────────────────────
function YearPicker({ availableYears, selectedYear, onSelect }) {
    if (!availableYears?.length) {
        return <p className="text-sm text-muted-foreground">No academic year records found.</p>;
    }
    return (
        <div className="space-y-1">
            <label htmlFor="transcriptYear" className="text-sm font-medium">Select academic year</label>
            <select
                id="transcriptYear"
                value={selectedYear ?? ''}
                onChange={(e) => onSelect(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
                <option value="" disabled>Choose a year…</option>
                {availableYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                ))}
            </select>
        </div>
    );
}

// ─── main component ───────────────────────────────────────────────────────────
// Props:
//   availableYears  – string[] from the first transcript load or the history endpoint
//   selectedYear    – currently selected year string or null
//   onSelectYear    – (year: string) => void
//   transcript      – data from GET /:studentId/transcript?academicYear=...
//   loading         – bool
//   error           – bool
//   onRetry         – fn
export function Transcript({ studentId, availableYears, selectedYear, onSelectYear, transcript, loading, error, onRetry }) {
    const [download, setDownload] = useState({ pending: false, error: null });
    async function savePdf() {
        setDownload({ pending: true, error: null });
        try {
            const blob = await downloadTranscript(studentId, transcript.academicYear);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `transcript-${transcript.studentNumber}-${transcript.academicYear.replace('/', '-')}.pdf`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setDownload({ pending: false, error: null });
        } catch (error) {
            setDownload({ pending: false, error: error.response?.data?.error?.message || 'Unable to download transcript. Try again.' });
        }
    }
    const hasResults = transcript?.results &&
        Object.values(transcript.results).some((bucket) => bucket.length > 0);

    return (
        <section aria-label="Transcript" className="space-y-4 mt-6">
            <h2 className="text-xl font-semibold">Transcript</h2>

            <YearPicker
                availableYears={availableYears}
                selectedYear={selectedYear}
                onSelect={onSelectYear}
            />

            {loading && <p role="status" className="text-muted-foreground">Loading transcript…</p>}

            {error && (
                <div role="alert" className="space-y-2">
                    <p className="text-destructive">Unable to load transcript.</p>
                    {onRetry && <Button type="button" variant="outline" onClick={onRetry}>Try again</Button>}
                </div>
            )}

            {!loading && !error && transcript && (
                <>
                    {studentId && <Button type="button" disabled={download.pending} onClick={savePdf}>{download.pending ? 'Preparing PDF…' : 'Download PDF'}</Button>}
                    {download.error && <p role="alert">{download.error}</p>}
                    {!hasResults ? (
                        <p className="text-sm text-muted-foreground">No records found for {transcript.academicYear}.</p>
                    ) : (
                        <div className="space-y-2">
                            {['WINTER', 'SPRING', 'SUMMER', 'FIRST_MAKEUP', 'SECOND_MAKEUP'].map((bucket) => (
                                <TranscriptTable key={bucket} season={bucket} rows={transcript.results[bucket]} />
                            ))}
                        </div>
                    )}
                </>
            )}

            {!loading && !error && !transcript && selectedYear && (
                <p role="status" className="text-muted-foreground">Select a year to view the transcript.</p>
            )}
        </section>
    );
}
