import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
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
            <div className="flex flex-wrap gap-1">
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

export function RemainingCoursesTable({ courses, missingSemester = '—' }) {
    const columns = [
        ...courseColumns,
        {
            key: 'recommendedSemester',
            label: 'Semester',
            render: (course) => course.recommendedSemester ? `Sem ${course.recommendedSemester}` : missingSemester,
        },
        ...requirementColumns,
    ];

    return (
        <TableWithoutCheckboxes
            className="academic-records-table"
            columns={columns}
            rows={courses}
            getRowId={(course) => course.courseCode}
        />
    );
}
