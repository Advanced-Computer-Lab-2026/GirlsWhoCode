import { groupRemainingCourses } from '../advising-directory/courseGrouping.js';
import { RemainingCoursesTable } from '../advising-directory/RemainingCoursesTable.jsx';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from '../advising-directory/AcademicRecordsSection.jsx';

// Only for the advising student's consolidated Academic Records view.
// Electives are catalogue choices, not a count of mandatory uncompleted courses.
export default function StudentRemainingCoursesSection({ history, loading, error, onRetry, refined }) {
    if (loading) return <AcademicRecordsLoading studentSection="audit" />;
    if (error) return <AcademicRecordsError onRetry={onRetry}>Unable to load remaining courses.</AcademicRecordsError>;
    if (!history) return null;

    const { nonElectives } = groupRemainingCourses(history.remainingCourses);

    return (
        <div className="academic-records-remaining-workspace space-y-4">
            <AcademicRecordsSection
                title="Remaining required courses"
                description="Uncompleted core and humanities courses, with credit hours, prerequisites and offering seasons."
            >
                {nonElectives.length ? (
                    <RemainingCoursesTable courses={nonElectives} pageSize={8} refined={refined} />
                ) : (
                    <p className="text-sm text-muted-foreground">No outstanding non-elective courses found.</p>
                )}
            </AcademicRecordsSection>
        </div>
    );
}
