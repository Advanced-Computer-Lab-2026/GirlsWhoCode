import { RegisteredCoursesSection } from './RegisteredCoursesSection.jsx';
import { CompletedCoursesSection } from './CompletedCoursesSection.jsx';
import { RemainingRequirementsSection } from './RemainingRequirementsSection.jsx';
import { ElectiveChoicesSection } from './ElectiveChoicesSection.jsx';
import { AcademicRecordsLoading } from './AcademicRecordsSection.jsx';
import { Button } from '@/components/ui/button';

export { RegisteredCoursesSection } from './RegisteredCoursesSection.jsx';
export { CompletedCoursesSection } from './CompletedCoursesSection.jsx';
export { RemainingRequirementsSection } from './RemainingRequirementsSection.jsx';
export { ElectiveChoicesSection } from './ElectiveChoicesSection.jsx';

export function AcademicHistory({ history, loading, error, onRetry }) {
    if (loading) {
        return (
            <div className="space-y-6">
                <AcademicRecordsLoading studentSection="registration" />
                <AcademicRecordsLoading studentSection="completed" />
                <AcademicRecordsLoading studentSection="audit" />
                <AcademicRecordsLoading />
            </div>
        );
    }

    if (error) {
        return (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-5 space-y-2">
                <p className="text-sm font-medium text-destructive">Unable to load academic history.</p>
                {onRetry && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                )}
            </div>
        );
    }

    if (!history) return null;

    return (
        <div className="space-y-6">
            <RegisteredCoursesSection history={history} />
            <CompletedCoursesSection history={history} />
            <RemainingRequirementsSection history={history} />
            <ElectiveChoicesSection history={history} />
        </div>
    );
}
