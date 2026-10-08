import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getAcademicHistory, getTranscript } from '../api/advisingStudents.js';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { AcademicHistory } from '../features/advising-directory/AcademicHistory.jsx';
import { Transcript } from '../features/advising-directory/Transcript.jsx';
import { Button } from '@/components/ui/button';
import { displayStatus, displayValue } from '../features/advising-directory/presentation.js';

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
    const activeTab = params.get('tab') || (year ? 'transcript' : 'audit');

    const history = useDirectoryResource(loadHistory, JSON.stringify({ studentId, termId }), retry);
    const transcript = useDirectoryResource(loadTranscript, year && history.status === 'success' ? JSON.stringify({ studentId, year }) : null, retry);
    const refresh = () => setRetry((value) => value + 1);

    function select(key, value) {
        const next = new URLSearchParams(params);
        if (value) {
            next.set(key, value);
        } else {
            next.delete(key);
        }
        setParams(next);
    }

    function switchTab(tab) {
        const next = new URLSearchParams(params);
        next.set('tab', tab);
        setParams(next);
    }

    const error = history.error || transcript.error;
    const accessDenied = [401, 403].includes(error?.response?.status);
    const student = history.value?.data;

    return (
        <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8 text-foreground">
            {/* ── Top Bar & Breadcrumb ── */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4 text-sm">
                <div>
                    {window.location.pathname.startsWith('/coordinator') ? (
                        <Link
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            to="/coordinator/advisors/assign"
                        >
                            ← Back to coordinator portal
                        </Link>
                    ) : studentId !== 'me' ? (
                        <Link
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            to={`/advisor/students/${encodeURIComponent(studentId)}`}
                        >
                            ← Back to student details
                        </Link>
                    ) : (
                        <Link className="text-muted-foreground hover:underline" to="/login">
                            Back to sign in
                        </Link>
                    )}
                </div>
                <div className="text-xs font-semibold tracking-wider uppercase text-muted-foreground">
                    German University in Cairo · Student Academic System
                </div>
            </div>

            {accessDenied ? (
                <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <h2 className="text-lg font-semibold text-destructive">Access Restricted</h2>
                    <p className="text-sm">{error.response.data?.error?.message || 'Access denied.'}</p>
                    <Button onClick={refresh}>Check access again</Button>
                </div>
            ) : (
                <>
                    {/* ── Student Header Card (GUC Portal Identity Banner) ── */}
                    {student && (
                        <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h1 className="text-2xl font-bold tracking-tight">{displayValue(student.fullName)}</h1>
                                        <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                                            {displayValue(student.studentNumber)}
                                        </span>
                                    </div>
                                    <p className="text-sm text-muted-foreground">{displayValue(student.gucEmail)}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                        Faculty: {displayValue(student.faculty)}
                                    </span>
                                    <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                        Major: {displayValue(student.major)}
                                    </span>
                                </div>
                            </div>

                            {/* KPI Metrics Strip */}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 pt-3 border-t border-border/60 text-sm">
                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">Cumulative GPA</div>
                                    <div className="text-lg font-bold text-primary">{displayValue(student.gpa)}</div>
                                </div>
                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">Completed Hours</div>
                                    <div className="text-lg font-bold">{displayValue(student.completedHours)} Cr</div>
                                </div>
                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">Current Semester</div>
                                    <div className="text-lg font-bold">Sem {displayValue(student.currentSemester)}</div>
                                </div>
                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">Academic Standing</div>
                                    <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 capitalize">
                                        {displayStatus(student.academicStanding)}
                                    </div>
                                </div>
                                <div className="col-span-2 sm:col-span-1 rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">Academic Advisor</div>
                                    <div className="text-sm font-medium truncate">
                                        {student.advisor?.fullName || 'Unassigned'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── Segmented Navigation Tabs (GUC CMS Style) ── */}
                    <div className="flex border-b border-border">
                        <button
                            type="button"
                            onClick={() => switchTab('audit')}
                            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
                                activeTab === 'audit'
                                    ? 'border-primary text-primary font-semibold'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <span>📚</span>
                            <span>Degree Audit & Course History</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => switchTab('transcript')}
                            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
                                activeTab === 'transcript'
                                    ? 'border-primary text-primary font-semibold'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <span>📜</span>
                            <span>Official Academic Transcript</span>
                            {student?.availableYears?.length > 0 && (
                                <span className="ml-1.5 rounded-full bg-muted px-2 py-0.5 text-xs">
                                    {student.availableYears.length} yrs
                                </span>
                            )}
                        </button>
                    </div>

                    {/* ── Tab Content ── */}
                    {activeTab === 'audit' && (
                        <div className="space-y-6">
                            {student && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <label htmlFor="academicTerm" className="text-sm font-medium">
                                            Inspect Registration Term:
                                        </label>
                                        <select
                                            id="academicTerm"
                                            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                            value={termId}
                                            onChange={(e) => select('termId', e.target.value)}
                                        >
                                            <option value="">Select a term to view schedule…</option>
                                            {student.availableTerms?.map((term) => (
                                                <option key={term.id} value={term.id}>
                                                    {term.academicYear} — {term.season}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    {termId && (
                                        <Button variant="ghost" size="sm" onClick={() => select('termId', '')}>
                                            Reset term selection
                                        </Button>
                                    )}
                                </div>
                            )}

                            <AcademicHistory
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                            />
                        </div>
                    )}

                    {activeTab === 'transcript' && (
                        <div className="space-y-6">
                            {history.status === 'success' && (
                                <Transcript
                                    key={`${studentId}-${year}`}
                                    studentId={studentId}
                                    availableYears={student?.availableYears ?? []}
                                    selectedYear={year}
                                    onSelectYear={(val) => select('year', val)}
                                    transcript={transcript.value?.data}
                                    loading={transcript.status === 'loading'}
                                    error={transcript.status === 'error'}
                                    onRetry={refresh}
                                />
                            )}
                        </div>
                    )}
                </>
            )}
        </main>
    );
}
