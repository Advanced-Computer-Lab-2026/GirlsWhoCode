import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import RegisteredCourseDetails from '@/features/registered-courses/RegisteredCourseDetails.jsx';
import { AcademicRecordsError, AcademicRecordsLoading } from '@/features/advising-directory/AcademicRecordsSection.jsx';
import { useDirectoryResource } from '@/features/advising-directory/useDirectoryResource.js';
import { getStudentSchedule } from '@/api/studentFeatures.js';

// Reuse the Coordinator's read-only schedule endpoint for BOTH Standard (Normal)
// and Advising schedules. Student-only registration routes remain untouched.
function loadSchedule(key, signal) {
    const { studentId, termId } = JSON.parse(key);
    return getStudentSchedule(studentId, termId, { signal });
}

const columns = [
    { key: 'code', label: 'Course Code', render: (course) => course.code ?? '—' },
    { key: 'name', label: 'Course Name', render: (course) => course.name ?? '—' },
    { key: 'creditHours', label: 'Credit Hours', render: (course) => course.creditHours ?? '—' },
];

function toClockTime(minutes) {
    if (minutes == null || !Number.isFinite(Number(minutes))) return '—';
    const value = Number(minutes);
    return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function toCourseDetails(course) {
    return {
        course: { code: course.code, name: course.name, creditHours: course.creditHours },
        assignedSlots: (course.slots ?? []).map((slot, index) => ({
            _id: slot.slotId ?? `${course.courseOfferingId}-${index}`,
            type: slot.type,
            groupNumber: slot.groupNumber,
            day: slot.day,
            startTime: toClockTime(slot.startMinute),
            endTime: toClockTime(slot.endMinute),
            room: slot.room,
        })),
    };
}

export default function CoordinatorAdvisingCurrentCoursesSection({ studentId, history, selectedTermId, onSelectTerm }) {
    const [selectedCourseId, setSelectedCourseId] = useState(null);
    const [retry, setRetry] = useState(0);
    const terms = history?.availableTerms ?? [];
    const termId = selectedTermId || history?.selectedTermId || terms[0]?.id || '';
    const scheduleResult = useDirectoryResource(loadSchedule,
        termId ? JSON.stringify({ studentId, termId }) : null, retry);
    const schedule = scheduleResult.value?.schedule;
    const courses = (schedule?.courses ?? []).map((course) => ({
        ...course, code: course.courseCode, name: course.courseName,
    }));
    const selectedCourse = courses.find((course) => String(course.courseOfferingId) === selectedCourseId);
    const totalHours = courses.reduce((sum, course) => sum + (Number(course.creditHours) || 0), 0);
    const planned = schedule?.state !== 'PROCESSED';
    const selectedTerm = terms.find((term) => term.id === termId);
    const noSchedule = scheduleResult.status === 'error' && scheduleResult.error?.response?.status === 404;
    const normalNotProcessed = history?.studentType === 'NORMAL' && scheduleResult.status === 'error'
        && scheduleResult.error?.response?.data?.error?.code === 'SCHEDULE_NOT_VISIBLE';

    return <section className="academic-records-current-section space-y-4" aria-label="Current courses">
        <Card>
            <CardHeader className="academic-records-current-heading">
                <div className="academic-records-current-heading-main">
                    <div className="space-y-2 academic-records-term-control">
                        <label htmlFor="coordinator-academic-term" className="text-sm font-medium">Academic Term</label>
                        {terms.length ? <Select value={termId || undefined} onValueChange={(id) => {
                            setSelectedCourseId(null);
                            onSelectTerm(id);
                        }}>
                            <SelectTrigger id="coordinator-academic-term" className="w-full">
                                <SelectValue>{selectedTerm ? `${selectedTerm.academicYear} · ${selectedTerm.season}` : 'Select an academic term'}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>{terms.map((term) => <SelectItem key={term.id} value={term.id}>
                                {term.academicYear} · {term.season}
                            </SelectItem>)}</SelectContent>
                        </Select> : <p className="text-sm text-muted-foreground">No academic terms available.</p>}
                    </div>
                </div>
                {scheduleResult.status === 'success' && <div className="academic-records-current-summary" aria-live="polite">
                    <span className="academic-records-current-credit-label">{planned ? 'Planned credits' : 'Registered credits'}</span>
                    <strong className="academic-records-current-credit-total">{totalHours}</strong>
                </div>}
            </CardHeader>
        </Card>

        {scheduleResult.status === 'loading' && <AcademicRecordsLoading studentSection="registration" includeControls={false} />}
        {scheduleResult.status === 'error' && !noSchedule && !normalNotProcessed && <AcademicRecordsError onRetry={() => setRetry((n) => n + 1)}>
            {scheduleResult.error?.response?.data?.error?.message || 'Unable to load courses for this term.'}
        </AcademicRecordsError>}
        {normalNotProcessed && <div className="academic-records-empty" role="status">
            <BookOpen size={24} aria-hidden="true" />
            <h3>Registration not processed yet</h3>
            <p>Current courses will appear after the standard schedule has been processed.</p>
        </div>}
        {noSchedule && <div className="academic-records-empty" role="status">
            <BookOpen size={24} aria-hidden="true" />
            <h3>No courses for this term yet</h3>
            <p>No schedule exists for the selected term. Select a different term to view its courses.</p>
        </div>}
        {scheduleResult.status === 'success' && !courses.length && <div className="academic-records-empty" role="status">
            <BookOpen size={24} aria-hidden="true" />
            <h3>No courses for this term</h3>
            <p>No courses have been assigned for the selected academic term.</p>
        </div>}
        {scheduleResult.status === 'success' && courses.length > 0 && <div className="academic-records-current-master-detail">
            <div className="academic-records-current-results">
                <TableWithoutCheckboxes rows={courses} columns={columns}
                    className="academic-records-table academic-records-current-table"
                    getRowId={(course) => String(course.courseOfferingId)}
                    onRowClick={(course) => setSelectedCourseId(String(course.courseOfferingId))}
                    getRowLabel={(course) => `View ${course.name ?? course.code} details`}
                    getRowClassName={(course) => String(course.courseOfferingId) === selectedCourseId ? 'academic-records-course-selected' : ''}
                    scrollLabel="Current courses; select a row to view assigned sessions" />
            </div>
            <aside className="academic-records-current-detail-panel" aria-label="Selected course details" aria-live="polite">
                {!selectedCourse ? <div className="academic-records-course-detail-empty">
                    <BookOpen size={22} aria-hidden="true" />
                    <p className="font-medium">Course details</p>
                    <p className="text-sm text-muted-foreground">Select a course to view its assigned lecture, tutorial and lab sessions.</p>
                </div> : <RegisteredCourseDetails courseDetails={toCourseDetails(selectedCourse)} loading={false} inline />}
            </aside>
        </div>}
    </section>;
}
