import { AcademicReadSkeleton } from './AcademicReadSkeleton.jsx';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { displayStatus } from './presentation.js';
import { AcademicCourseTable } from './AcademicCourseTable.jsx';

// Parent owns selected year and request cancellation. A download handler is
// supplied only once the protected PDF endpoint is available.
export function AcademicTranscript({ studentId, years = [], selectedYear = '', onYearChange,
    transcript, loading = false, error = false, onRetry, onBack,
    onDownload, downloading = false, downloadError = false }) {
    const id = useId();
    const matches = transcript?.studentId === studentId && transcript?.academicYear === selectedYear;
    const ready = Boolean(selectedYear && matches && !loading && !error);
    return <section className="space-y-5" aria-label="Academic transcript">
        <Button type="button" variant="outline" onClick={onBack} disabled={!onBack}>Back</Button>
        <h1 className="text-2xl font-semibold">Academic transcript</h1>
        <div className="space-y-2">
            <label htmlFor={id} className="block text-sm font-medium">Academic year</label>
            <select id={id} value={selectedYear} disabled={!onYearChange || !years.length || downloading}
                onChange={(event) => onYearChange(event.target.value)}
                className="rounded-lg border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Select an attended year</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
        </div>
        {loading ? <AcademicReadSkeleton transcript /> : error ? <div role="alert">
            <p>Unable to load the transcript.</p>
            {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
        </div> : !years.length ? <p>No academic years are available.</p> : !selectedYear ? <p>Select a year to view its results.</p> : !ready ? <p role="status">The selected transcript is not available.</p> : <>
            <p>Student number: {transcript.studentNumber} · Academic year: {transcript.academicYear}</p>
            {transcript.sections.length ? transcript.sections.map((section) => <AcademicCourseTable
                key={`${section.season}-${section.attemptType}`} mode="attempts" courses={section.courses}
                title={`${displayStatus(section.season)} — ${displayStatus(section.attemptType)}`} />) : <p>No results recorded for this year.</p>}
        </>}
        <Button type="button" disabled={!ready || !onDownload || downloading}
            onClick={() => onDownload({ studentId, academicYear: selectedYear })}>
            {downloading ? 'Preparing PDF…' : 'Download transcript PDF'}
        </Button>
        {!onDownload && <p className="text-sm text-muted-foreground">PDF download is not available yet.</p>}
        {downloading && <p role="status">Preparing the selected transcript for download.</p>}
        {downloadError && <p role="alert">The PDF could not be downloaded. Please try again.</p>}
    </section>;
}
