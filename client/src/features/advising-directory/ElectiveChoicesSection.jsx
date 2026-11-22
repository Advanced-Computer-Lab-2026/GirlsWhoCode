import { groupRemainingCourses } from './courseGrouping.js';
import { RemainingCoursesTable } from './RemainingCoursesTable.jsx';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';

export function ElectiveChoicesSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
    embedded = false,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load elective choices.</AcademicRecordsError>;
    }

    if (!history) return null;

    const groups = groupRemainingCourses(history.remainingCourses);

    return (
        <AcademicRecordsSection
            embedded={embedded}
            title={embedded ? "Elective choices" : "Available Elective Choices"}
            description="Uncompleted catalogue choices, not individually mandatory courses. The supplied curriculum places two elective slots in semester 9 and two in semester 10 for both CS and DMET majors within MET. Elective fulfilment rules are awaiting confirmation."
            count={showCount ? `${groups.electives.length} Choices` : null}
        >
            {!groups.electives.length ? (
                <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    No uncompleted elective choices found for this curriculum. This does not establish that elective requirements are fulfilled.
                </div>
            ) : (
                <RemainingCoursesTable compact={embedded} courses={groups.electives} missingSemester="Not available" />
            )}
        </AcademicRecordsSection>
    );
}
