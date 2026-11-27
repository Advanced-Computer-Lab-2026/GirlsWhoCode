import { useRef, useState } from 'react';
import AdvisorDirectoryPagination from '@/components/advising/AdvisorDirectoryPagination.jsx';
import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import useViewportPageSize, { initialViewportPageSize } from '../shared/useViewportPageSize.js';
import { AcademicRecordsError, AcademicRecordsLoading, AcademicRecordsSection } from './AcademicRecordsSection.jsx';
import { displayValue } from './presentation.js';

function termLabel(term) {
    if (!term) return 'Not available';
    return `${term.academicYear} ${term.season.charAt(0) + term.season.slice(1).toLowerCase()}`;
}

function GradeBadge({ grade, isTransfer }) {
    const g = String(grade ?? '').toUpperCase();
    if (g === 'TR' || isTransfer) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-400"
                title="Transfer credit from prior accredited study"
            >
                TR · Transfer
            </span>
        );
    }
    if (!grade) return <span className="text-muted-foreground">—</span>;
    let colorClass = 'bg-muted text-muted-foreground border-border';
    if (g.startsWith('A')) {
        colorClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    } else if (g.startsWith('B')) {
        colorClass = 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30';
    } else if (g.startsWith('C')) {
        colorClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    } else if (g.startsWith('D')) {
        colorClass = 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30';
    } else if (g.startsWith('F')) {
        colorClass = 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
    }
    return (
        <span className={`inline-flex items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${colorClass}`}>
            {g}
        </span>
    );
}

const columns = [
    { key: 'courseCode', label: 'Code', render: (course) => displayValue(course.courseCode) },
    { key: 'name', label: 'Course Title', render: (course) => displayValue(course.name) },
    { key: 'creditHours', label: 'Credits', render: (course) => displayValue(course.creditHours) },
    {
        key: 'grade',
        label: 'Grade',
        render: (course) => <GradeBadge grade={course.grade} isTransfer={course.isTransferCredit} />,
    },
    { key: 'term', label: 'Term Completed', render: (course) => termLabel(course.term) },
];

function CompletedCoursesViewportTable({ rows, itemLabel, ...table }) {
    const resultsRef = useRef(null);
    const [pageSize, setPageSize] = useState(initialViewportPageSize);
    const [requestedPage, setPage] = useState(1);
    useViewportPageSize({ resultsRef, enabled: true, pageSize, setPageSize, setPage });

    const page = Math.min(requestedPage, Math.ceil(rows.length / pageSize));
    const start = (page - 1) * pageSize;

    return (
        <div ref={resultsRef}>
            <TableWithoutCheckboxes {...table} rows={rows.slice(start, start + pageSize)} />
            <AdvisorDirectoryPagination
                page={page}
                pageSize={pageSize}
                total={rows.length}
                onPageChange={setPage}
                itemLabel={itemLabel}
                ariaLabel="Completed courses pagination"
            />
        </div>
    );
}

export function CompletedCoursesSection({
    history,
    loading = false,
    error = false,
    onRetry,
    showCount = true,
    embedded = false,
    refined = false,
    viewportPagination = false,
}) {
    if (loading) return <AcademicRecordsLoading studentSection="completed" />;
    if (error) {
        return <AcademicRecordsError onRetry={onRetry}>Unable to load completed courses.</AcademicRecordsError>;
    }

    if (!history) return null;

    const completedCourses = history.completedCourses ?? [];
    const table = {
        className: "academic-records-table",
        columns,
        rows: completedCourses.map((course, index) => ({ ...course, rowId: `${course.courseCode}-${index}` })),
        getRowId: (course) => course.rowId,
    };

    return (
        <AcademicRecordsSection
            embedded={embedded}
            title={embedded ? "Completed courses" : "Completed Courses History"}
            description="Official graded courses successfully completed across previous academic terms."
            count={showCount ? `${completedCourses.length} Courses Completed` : null}
        >
            {!completedCourses.length ? (
                <div className="rounded-lg bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    No completed courses on record.
                </div>
            ) : viewportPagination ? (
                <CompletedCoursesViewportTable {...table} itemLabel={completedCourses.length === 1 ? "course" : "courses"} />
            ) : (
                <PaginatedTable integrated={refined} itemLabel={refined && completedCourses.length === 1 ? "course" : "courses"}
                    scrollLabel={refined ? "Completed courses table" : undefined} pageSize={embedded ? 10 : undefined}
                    {...table}
                />
            )}
        </AcademicRecordsSection>
    );
}
