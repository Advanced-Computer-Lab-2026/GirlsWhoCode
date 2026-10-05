import { Button } from '@/components/ui/button';
import { displayAdvisor, displayStatus, displayValue } from './presentation.js';

// Only a summary shell. Restricted schedules, requests and private plans must
// be fetched through their own authorized resource APIs when integrated.
export function AdvisingStudentSummary({ student, onBack, loading = false, error = false, onRetry }) {
    return (
        <section className="space-y-4" aria-label="Advising-student summary">
            <Button type="button" variant="outline" onClick={onBack} disabled={!onBack}>Back to students</Button>
            {loading ? <p role="status">Loading student details…</p> : error ? <div role="alert" className="space-y-2">
                <p>Unable to load student details.</p>
                {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
            </div> : !student ? <p role="status">Student details are not available.</p> : <>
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
                    ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}
                </dl>
            </>}
        </section>
    );
}
