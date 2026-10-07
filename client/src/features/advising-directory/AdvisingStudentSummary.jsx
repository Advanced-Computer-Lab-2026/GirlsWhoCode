import { Button } from '@/components/ui/button';
import { displayAdvisor, displayStatus, displayValue, displayUpdatedAt } from './presentation.js';
import { AcademicHistory } from './AcademicHistory.jsx';
import { Transcript } from './Transcript.jsx';

export function AdvisingStudentSummary({
    student,
    onBack,
    loading = false,
    error = false,
    onRetry,
    academicHistory,
    onRetryHistory,
    transcriptProps,
}) {
    return (
        <section className="space-y-4" aria-label="Advising-student details">
            <Button type="button" variant="outline" onClick={onBack} disabled={!onBack}>
                ← Back to students
            </Button>

            {/* ── Summary panel ── */}
            {loading ? (
                <p role="status">Loading student details…</p>
            ) : error ? (
                <div role="alert" className="space-y-2">
                    <p>Unable to load student details.</p>
                    {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
                </div>
            ) : !student ? (
                <p role="status">Student details are not available.</p>
            ) : (
                <>
                    <h2 className="text-xl font-semibold">{displayValue(student.fullName)}</h2>
                    <dl className="grid gap-4 sm:grid-cols-2">
                        {[
                            ['Student number', displayValue(student.studentNumber)],
                            ['GUC email', displayValue(student.gucEmail)],
                            ['Major', displayValue(student.major)],
                            ['Faculty', displayValue(student.faculty)],
                            ['Current semester', displayValue(student.currentSemester)],
                            ['Academic standing', displayStatus(student.academicStanding)],
                            ['GPA', displayValue(student.gpa)],
                            ['Completed hours', displayValue(student.completedHours)],
                            ['Advisor', displayAdvisor(student)],
                            ['Enrollment status', displayStatus(student.enrollmentStatus)],
                            ['Advising reason', displayStatus(student.advisingReason)],
                            ['Schedule status', displayStatus(student.workflowStatus)],
                            ['Blocking step', student.blockingStep === null ? 'None' : displayValue(student.blockingStep)],
                            ['Last updated', displayUpdatedAt(student.workflowLastUpdatedAt)],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-sm text-muted-foreground">{label}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                </>
            )}

            {/* ── Academic history (req 54) ── */}
            {student && (
                <AcademicHistory
                    history={academicHistory?.status === 'success' ? academicHistory.data : null}
                    loading={academicHistory?.status === 'loading'}
                    error={academicHistory?.error}
                    onRetry={onRetryHistory}
                />
            )}

            {/* ── Transcript (req 55) ── */}
            {student && transcriptProps && (
                <Transcript
                    key={`${student.id}-${transcriptProps.selectedYear}`}
                    studentId={student.id}
                    availableYears={transcriptProps.availableYears}
                    selectedYear={transcriptProps.selectedYear}
                    onSelectYear={transcriptProps.onSelectYear}
                    transcript={transcriptProps.transcript}
                    loading={transcriptProps.loading}
                    error={transcriptProps.error}
                    onRetry={transcriptProps.onRetry}
                />
            )}
        </section>
    );
}
