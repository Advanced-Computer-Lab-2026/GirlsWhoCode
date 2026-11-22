import { useState } from 'react';
import { Link } from 'react-router-dom';
import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import { Button } from '@/components/ui/button.jsx';
import { formatClassTime } from '@/components/scheduling/weeklyTimetableLayout.js';
import { weekdayLabel } from '@/lib/weekdays.js';
import { getStudentSchedule } from '../../api/studentFeatures.js';
import { useDirectoryResource } from '../advising-directory/useDirectoryResource.js';
import { displayStatus } from '../advising-directory/presentation.js';
import { SkeletonLine } from '../student-scheduling/SchedulingContentSkeleton.jsx';

const loadSchedule = (key, signal) => {
    const [studentId, termId] = JSON.parse(key);
    return getStudentSchedule(studentId, termId, { signal });
};

const columns = [
    { key: 'day', label: 'Day', render: slot => weekdayLabel(slot.day) },
    { key: 'time', label: 'Time (Cairo)', render: slot => `${formatClassTime(slot.startMinute)}–${formatClassTime(slot.endMinute)}` },
    { key: 'course', label: 'Course', render: slot => `${slot.courseCode} · ${displayStatus(slot.type)}` },
    { key: 'room', label: 'Location' },
];

export default function StandardSchedulePreview({ studentId, termId, toSchedule, returnState }) {
    const [attempt, setAttempt] = useState(0);
    const result = useDirectoryResource(loadSchedule, termId ? JSON.stringify([studentId, termId]) : null, attempt);
    const schedule = result.value?.schedule;
    const slots = (schedule?.courses ?? [])
        .flatMap(course => (course.slots ?? []).map(slot => ({
            ...slot, id: slot.slotId, courseCode: course.courseCode,
        })))
        .sort((left, right) => left.day - right.day || left.startMinute - right.startMinute);

    return <section className="student-overview-card student-standard-preview">
        <div className="student-request-detail-heading">
            <div>
                <h2>Weekly schedule preview</h2>
                {schedule?.studyGroupNumber != null && <p>Study Group {schedule.studyGroupNumber}</p>}
            </div>
            <Button variant="outline" nativeButton={false} render={<Link to={toSchedule} state={returnState} />}>View schedule</Button>
        </div>
        {result.status === 'idle' && <p>No active academic term is available.</p>}
        {result.status === 'loading' && <div role="status" aria-label="Loading schedule preview">
            <SkeletonLine height={40} />
        </div>}
        {result.status === 'error' && (result.error?.response?.status === 404
            ? <p>No processed standard schedule is available for this term.</p>
            : <div role="alert">
                <p>The schedule preview could not be loaded.</p>
                <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry preview</Button>
            </div>
        )}
        {schedule && <PaginatedTable rows={slots} columns={columns} itemLabel="classes"
            className="academic-records-table" emptyMessage="No classes are scheduled for this term." />}
    </section>;
}
