import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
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
    scheduleReviewPath = null,
}) {
    if (loading) return <AcademicRecordsLoading />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load registered courses.</AcademicRecordsError>;
    }

    if (!history) return null;

    const isNormalStudent = history.studentType === 'NORMAL';
    const isScheduleInRevision = !isNormalStudent && history.scheduleState && history.scheduleState !== 'PROCESSED';
    const selectedTerm = history.availableTerms?.find((term) => term.id === history.selectedTermId) ?? history.activeTerm;

    return (
        <AcademicRecordsSection
            title={selectedTerm
                ? `Registered Courses — ${selectedTerm.academicYear} (${statusLabel(selectedTerm.season)})`
                : 'Currently Registered Courses'}
            description={isNormalStudent
                ? "Enrolled courses from the student's processed standard schedule."
                : "Active enrolled courses from the student's processed advising schedule."}
            count={showCount && history.currentCourses?.length > 0 ? `${history.currentCourses.length} Registered` : null}
        >
            {isScheduleInRevision ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5 text-sm">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                            <Info className="size-4 shrink-0" />
                            Advising Schedule Under Revision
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
            ) : history.currentCoursesNote ? (
                <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground flex items-center gap-2">
                    <Info className="size-4 shrink-0 text-muted-foreground" />
                    <span>{history.currentCoursesNote}</span>
                </div>
            ) : !history.currentCourses?.length ? (
                <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    No registered courses found for the selected term.
                </div>
            ) : (
                <TableWithoutCheckboxes
                    className="academic-records-table"
                    columns={columns}
                    rows={history.currentCourses}
                    getRowId={(course) => course.courseCode}
                />
            )}
        </AcademicRecordsSection>
    );
}
