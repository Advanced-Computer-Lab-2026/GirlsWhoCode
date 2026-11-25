
import { useState } from 'react';
import { BookOpenCheck, LoaderCircle, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { removeNonMandatoryCourseFromDraft } from '@/api/studentFeatures';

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

  async function confirmRemoval() {
    if (!courseToRemove || isRemoving) return;

    const course = courseToRemove;
    setError('');
    setPendingId(course.courseOfferingId);

    try {
      await removeNonMandatoryCourseFromDraft(
        studentId,
        termId,
        course.courseOfferingId
      );

      setCourseToRemove(null);
      onRemoved?.(course.courseCode);
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ??
          err?.response?.data?.message ??
          err?.message ??
          'Failed to remove course.'
      );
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

      <AlertDialog
        open={courseToRemove !== null}
        onOpenChange={handleDialogChange}
      >
        <AlertDialogContent aria-busy={isRemoving}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove Course
            </AlertDialogTitle>

            <AlertDialogDescription>
              Are you sure you want to remove{' '}
              <strong>
                {courseToRemove?.courseCode} —{' '}
                {courseToRemove?.courseName}
              </strong>{' '}
              from this draft?

              <span className="mt-2 block">
                Any assigned lecture, tutorial, or lab
                reservations for this course will also
                be released. Other courses will remain
                unchanged.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          {error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              type="button"
              variant="destructive"
              disabled={isRemoving}
              onClick={confirmRemoval}
            >
              {isRemoving ? (
                <LoaderCircle
                  className="mr-2 size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Trash2
                  className="mr-2 size-4"
                  aria-hidden="true"
                />
              )}

              {isRemoving
                ? 'Removing...'
                : 'Remove Course'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
