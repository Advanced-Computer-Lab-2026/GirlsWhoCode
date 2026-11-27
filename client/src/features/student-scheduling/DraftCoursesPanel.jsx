
import { useState } from 'react';
import { BookOpenCheck, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import { RemoveDraftCourseDialog } from './RemoveDraftCourseDialog.jsx';

import { removeDraftCourse, courseRemovalMessage } from './removeDraftCourse.js';

export function DraftCoursesPanel({
  schedule,
  studentId,
  termId,
  actor,
  onRemoved,
  unified = false,
  hiddenCourseCodes = [],
}) {
  const [courseToRemove, setCourseToRemove] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const [error, setError] = useState('');

  if (!schedule) return null;

  const courses = (schedule.courses ?? []).filter(c => !unified || !hiddenCourseCodes.includes(c.courseCode));
  const isDraft = schedule.state === 'DRAFT';

  const editable =
    isDraft && ['advisor', 'coordinator'].includes(actor);

  const isRemoving = pendingId !== null;

  const heading = isDraft
    ? 'Courses in Draft'
    : 'Courses in Schedule';

  const description = isDraft
    ? 'All courses saved in this draft, including courses without assigned slots.'
    : 'Courses registered in this schedule and their assigned slots.';

  function openRemoveDialog(course) {
    if (isRemoving) return;
    setError('');
    setCourseToRemove(course);
  }

  function handleDialogChange(open) {
    if (!open && isRemoving) return;

    if (!open) {
      setCourseToRemove(null);
      setError('');
    }
  }

  async function confirmRemoval(event) {
    event.preventDefault();
    if (!courseToRemove || isRemoving || !editable || courseToRemove.selectionType !== 'NON_MANDATORY') return;

    const course = courseToRemove;
    setError('');
    setPendingId(course.courseOfferingId);

    try {
      await removeDraftCourse(studentId, termId, course);

      setCourseToRemove(null);
      onRemoved?.(course.courseCode);
    } catch (err) {
      setError(courseRemovalMessage(err));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <>
      <Card className={unified ? "unified-flat unified-draft" : "space-y-4 p-5"}>
        {!unified && <div className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-3">
          <BookOpenCheck
            className="size-4 text-primary"
            aria-hidden="true"
          />

          <h2 className="text-base font-semibold">
            {heading}
          </h2>

          <Badge variant="outline">
            {courses.length} courses
          </Badge>
        </div>}

        {!unified && <p className="text-xs text-muted-foreground">
          {description}
        </p>}

        {courses.length === 0 ? (unified ? null :
          <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            No courses have been added to this schedule yet.
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {courses.map((course) => {
              const assignedSlots = course.slots ?? [];

              const canRemove =
                editable &&
                course.selectionType === 'NON_MANDATORY';

              return (
                <div
                  key={course.courseOfferingId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  {unified && <input type="checkbox" checked disabled aria-label="In draft" />}<div className="min-w-0 space-y-1 flex-1">
                    <p className="text-sm font-semibold">
                      {unified ? course.courseName : `${course.courseCode} — ${course.courseName}`} 
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {unified && `${course.courseCode} · `}{course.creditHours} credit hours ·{' '}
                      {course.selectionType === 'MANDATORY'
                        ? 'Mandatory'
                        : course.selectionType === 'NON_MANDATORY'
                          ? 'Non-mandatory'
                          : course.selectionType?.replaceAll('_', ' ') ??
                            'Course'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        assignedSlots.length === 0
                          ? 'border-amber-500/50 text-amber-700 dark:text-amber-300'
                          : ''
                      }
                    >
                      {assignedSlots.length === 0
                        ? 'No slots assigned'
                        : `${assignedSlots.length} assigned slot${
                            assignedSlots.length === 1 ? '' : 's'
                          }`}
                    </Badge>

                    {canRemove && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isRemoving}
                        onClick={() => openRemoveDialog(course)}
                      >
                        <Trash2
                          className="mr-1 size-4"
                          aria-hidden="true"
                        />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <RemoveDraftCourseDialog course={courseToRemove} isRemoving={isRemoving} error={error} onOpenChange={handleDialogChange} onConfirm={confirmRemoval} />
    </>
  );
}
