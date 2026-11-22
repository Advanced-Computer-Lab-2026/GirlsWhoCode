import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';
import { displayValue } from './presentation.js';


function statusLabel(s) {
    if (!s) return 'Not available';
    return String(s)
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
}

const columns = [
    { key: 'courseCode', label: 'Code', render: (course) => displayValue(course.courseCode) },
    { key: 'name', label: 'Course Title', render: (course) => displayValue(course.name) },
    { key: 'creditHours', label: 'Credit Hours', render: (course) => `${displayValue(course.creditHours)} Cr` },
    { key: 'courseType', label: 'Type', render: (course) => statusLabel(course.courseType?.toLowerCase()) },
    {
        key: 'status',
        label: 'Status',
        render: () => (
            <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium">
                Enrolled
            </Badge>
        ),
    },
];

export function RegisteredCoursesSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
    embedded = false,
    scheduleReviewPath = null,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load registered courses.</AcademicRecordsError>;
    }

    if (!history) return null;

    const isNormalStudent = history.studentType === 'NORMAL';
    const isScheduleInRevision = !isNormalStudent && history.scheduleState && history.scheduleState !== 'PROCESSED';
    const showPreview = Boolean(isScheduleInRevision && Array.isArray(history.plannedCourses));
    const displayedCourses = showPreview ? history.plannedCourses : history.currentCourses;
    const selectedTerm = history.availableTerms?.find((term) => term.id === history.selectedTermId) ?? history.activeTerm;

    const term = selectedTerm && `${statusLabel(selectedTerm.season)} ${selectedTerm.academicYear}`;
    const title = showPreview ? 'Planned courses' : 'Registered courses';

    return (
        <AcademicRecordsSection
            embedded={embedded}
            title={embedded ? (term ? `${title} · ${term}` : title) : selectedTerm
                ? `Registered Courses — ${selectedTerm.academicYear} (${statusLabel(selectedTerm.season)})`
                : 'Currently Registered Courses'}
            description={showPreview ? "Courses in the advising schedule awaiting final processing." : isNormalStudent
                ? "Enrolled courses from the student's processed standard schedule."
                : "Active enrolled courses from the student's processed advising schedule."}
            count={showCount && displayedCourses?.length > 0 ? `${displayedCourses.length} courses` : null}
        >
            {isScheduleInRevision && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5 text-sm">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                            <Info className="size-4 shrink-0" />
                            {showPreview && history.scheduleState === 'READY_FOR_STUDENT_REVIEW'
                                ? 'Awaiting final processing' : 'Advising schedule under revision'}
                        </span>
                        <Badge variant="outline" className="border-amber-500/30 bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                            {statusLabel(history.scheduleState)}
                        </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {history.currentCoursesNote}
                    </p>
                    {scheduleReviewPath && (
                        <Button
                            variant="outline"
                            size="sm"
                            nativeButton={false}
                            render={<Link to={scheduleReviewPath} />}
                            className="mt-2"
                        >
                            Review advising schedule
                        </Button>
                    )}
                </div>
            )}
            {!isScheduleInRevision && history.currentCoursesNote && (
                <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground flex items-center gap-2">
                    <Info className="size-4 shrink-0 text-muted-foreground" />
                    <span>{history.currentCoursesNote}</span>
                </div>
            )}
            {(showPreview || (!isScheduleInRevision && !history.currentCoursesNote)) && (
                <PaginatedTable key={selectedTerm?.id} itemLabel="courses" pageSize={embedded ? 10 : undefined}
                    className="academic-records-table"
                    columns={showPreview ? columns.filter(column => column.key !== 'status') : columns}
                    rows={displayedCourses ?? []}
                    emptyMessage={showPreview ? 'No courses have been added to this schedule yet.' : 'No registered courses found for the selected term.'}
                    getRowId={(course) => course.courseCode}
                />
            )}
        </AcademicRecordsSection>
    );
}
