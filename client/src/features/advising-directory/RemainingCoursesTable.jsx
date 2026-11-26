import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import { displayValue } from './presentation.js';

const courseColumns = [
    { key: 'courseCode', label: 'Code', render: (course) => displayValue(course.courseCode) },
    { key: 'name', label: 'Course Title', render: (course) => displayValue(course.name) },
    { key: 'creditHours', label: 'Credits', render: (course) => displayValue(course.creditHours) },
];

const requirementColumns = [
    {
        key: 'prerequisites',
        label: 'Prerequisites',
        render: (course) => course.prerequisites?.length ? (
            <div className="flex flex-wrap justify-center gap-1">
                {course.prerequisites.map((prerequisite) => (
                    <span key={prerequisite.courseCode} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {prerequisite.courseCode}
                    </span>
                ))}
            </div>
        ) : 'None',
    },
    {
        key: 'offeringSeasons',
        label: 'Offered Seasons',
        render: (course) => course.offeringSeasons?.length
            ? course.offeringSeasons.map((season) => season.charAt(0) + season.slice(1).toLowerCase()).join(', ')
            : 'Not available',
    },
];

export function RemainingCoursesTable({ courses, missingSemester = '—', compact = false, pageSize, refined = false }) {
    const columns = [
        ...courseColumns.map((column, index) => compact
            ? { ...column, label: ['Course code', 'Course name', 'Credit hours'][index] }
            : column),
        ...(!compact ? [{
            key: 'recommendedSemester',
            label: 'Semester',
            render: (course) => course.recommendedSemester ? `Sem ${course.recommendedSemester}` : missingSemester,
        }] : []),
        ...requirementColumns,
    ];

    return (
        <PaginatedTable integrated={refined} itemLabel={refined && courses.length === 1 ? "course" : "courses"}
            scrollLabel={refined ? "Remaining courses table" : undefined} pageSize={pageSize ?? (compact ? 10 : undefined)}
            className={compact ? "academic-records-table workspace-requirements-table" : "academic-records-table"}
            columns={columns}
            rows={courses}
            getRowId={(course) => course.courseCode}
        />
    );
}
