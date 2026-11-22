import { AlertTriangle } from 'lucide-react';
import { groupRemainingCourses } from './courseGrouping.js';
import { RemainingCoursesTable } from './RemainingCoursesTable.jsx';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

export function RemainingRequirementsSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
    embedded = false,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load degree requirements.</AcademicRecordsError>;
    }

    if (!history) return null;

    const groups = groupRemainingCourses(history.remainingCourses);

    return (
        <div className="space-y-3">
            {/* Undeclared Major Warning */}
            {history.isMajorUndeclared && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-300 text-sm space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>Undeclared Major (General {val(history.faculty)})</span>
                    </div>
                    <p className="text-xs opacity-90">
                        Curriculum selection for undeclared majors is awaiting confirmation. The catalogue shown reflects the stored faculty and major information.
                    </p>
                </div>
            )}

            <AcademicRecordsSection
                embedded={embedded}
                title={embedded ? "Remaining courses" : "Remaining Non-Elective Courses"}
                description={`Uncompleted core and humanities requirements for ${val(history.major || history.faculty)}.`}
                count={showCount ? `${groups.nonElectives.length} Courses` : null}
            >
                {!groups.nonElectives.length ? (
                    <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                        No uncompleted non-elective courses found in the curriculum.
                    </div>
                ) : (
                    <RemainingCoursesTable compact={embedded} courses={groups.nonElectives} />
                )}
            </AcademicRecordsSection>

            <p className="text-xs text-muted-foreground">
                Transfer credit is counted only when explicitly recorded as a completed course. Curriculum selection for undeclared majors remains subject to confirmation.
            </p>
        </div>
    );
}
