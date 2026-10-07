import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getAcademicHistory, getTranscript } from '../api/advisingStudents.js';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { AcademicHistory } from '../features/advising-directory/AcademicHistory.jsx';
import { Transcript } from '../features/advising-directory/Transcript.jsx';
import { Button } from '@/components/ui/button';

const loadHistory = (key, signal) => {
    const { studentId, termId } = JSON.parse(key);
    return getAcademicHistory(studentId, { termId: termId || undefined, signal });
};
const loadTranscript = (key, signal) => {
    const { studentId, year } = JSON.parse(key);
    return getTranscript(studentId, year, { signal });
};

export function AcademicRecordsPage() {
    const { studentId = 'me' } = useParams();
    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);
    const termId = params.get('termId') || '';
    const year = params.get('year') || '';
    const history = useDirectoryResource(loadHistory, JSON.stringify({ studentId, termId }), retry);
    const transcript = useDirectoryResource(loadTranscript, year && history.status === 'success' ? JSON.stringify({ studentId, year }) : null, retry);
    const refresh = () => setRetry((value) => value + 1);
    function select(key, value) {
        const next = new URLSearchParams(params);
        next.set(key, value);
        setParams(next);
    }
    const error = history.error || transcript.error;
    const accessDenied = [401, 403].includes(error?.response?.status);
    return (
        <main className="mx-auto max-w-7xl space-y-5 p-6 text-foreground">
            <div className="flex flex-wrap items-center gap-4 text-sm">
                {studentId !== 'me' && (
                    <Link className="underline font-medium" to={`/advisor/students/${encodeURIComponent(studentId)}`}>
                        ← Back to student details
                    </Link>
                )}
                <Link className="underline text-muted-foreground" to="/login">Back to sign in</Link>
            </div>
            <h1 className="text-2xl font-semibold">Academic records</h1>
            {(termId || year) && <Button variant="outline" onClick={() => setParams({})}>Clear term and year selection</Button>}
            {accessDenied ? <div role="alert"><p>{error.response.data?.error?.message || 'Access denied.'}</p><Button onClick={refresh}>Check access again</Button></div> : <>
                {history.value?.data && <>
                    <p>{history.value.data.fullName} · {history.value.data.studentNumber}</p>
                    <label className="block" htmlFor="academicTerm">Registration term</label>
                    <select id="academicTerm" className="rounded border bg-background p-2" value={termId} onChange={(event) => select('termId', event.target.value)}>
                        <option value="">Choose a term</option>
                        {history.value.data.availableTerms.map((term) => <option key={term.id} value={term.id}>{term.academicYear} — {term.season}</option>)}
                    </select>
                </>}
                <AcademicHistory history={history.value?.data} loading={history.status === 'loading'} error={history.status === 'error'} onRetry={refresh} />
                {history.status === 'success' && <Transcript key={`${studentId}-${year}`} studentId={studentId} availableYears={history.value.data.availableYears} selectedYear={year} onSelectYear={(value) => select('year', value)} transcript={transcript.value?.data} loading={transcript.status === 'loading'} error={transcript.status === 'error'} onRetry={refresh} />}
            </>}
        </main>
    );
}
