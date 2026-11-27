import { AcademicReadSkeleton } from './AcademicReadSkeleton.jsx';
import { Button } from '@/components/ui/button';
import { displayAdvisor, displayValue } from './presentation.js';
import { AcademicCourseTable } from './AcademicCourseTable.jsx';

export function AcademicHistory({ history, loading = false, error = false, onRetry, onBack }) {
    return <section className="space-y-6" aria-label="Academic history">
        <Button type="button" variant="outline" onClick={onBack} disabled={!onBack}>Back</Button>
        <h1 className="text-2xl font-semibold">Academic history</h1>
        {loading ? <AcademicReadSkeleton /> : error ? <div role="alert">
            <p>Unable to load academic history.</p>
            {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
        </div> : !history ? <p role="status">Academic history is not available.</p> : <>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                    ['Student', displayValue(history.fullName)], ['Student number', displayValue(history.studentNumber)],
                    ['Advisor', displayAdvisor(history)], ['Major', displayValue(history.major)],
                    ['GPA', displayValue(history.gpa)], ['Completed hours', displayValue(history.completedHours)],
                    ['Current semester', displayValue(history.currentSemester)],
                ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}
            </dl>
            <AcademicCourseTable title="Completed course attempts" courses={history.completedCourses} mode="attempts" />
            <AcademicCourseTable title="Current courses" courses={history.currentCourses} />
            <AcademicCourseTable title="Remaining courses" courses={history.remainingCourses} mode="remaining" />
        </>}
    </section>;
}
