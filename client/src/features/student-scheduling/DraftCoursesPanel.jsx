
import { useState } from 'react';
import { BookOpenCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import { removeNonMandatoryCourseFromDraft } from '@/api/studentFeatures';

export function DraftCoursesPanel({
  schedule,
  studentId,
  termId,
  actor,
  onRemoved,
}) {
  const [pendingId, setPendingId] = useState(null);
  const [error, setError] = useState('');

  if (!schedule) return null;

  const courses = schedule.courses ?? [];
  const isDraft = schedule.state === 'DRAFT';
  const editable =
    isDraft && ['advisor', 'coordinator'].includes(actor);

  const heading = isDraft
    ? 'Courses in Draft'
    : 'Courses in Schedule';

  const description = isDraft
    ? 'All courses saved in this draft, including courses without assigned slots.'
    : 'Courses registered in this schedule and their assigned slots.';

  async function handleRemove(course) {
    if (pendingId) return;

    const confirmed = window.confirm(
      `Remove ${course.courseCode} — ${course.courseName} from this draft?\n\nAny assigned slot reservations will also be released.`
    );

    if (!confirmed) return;

    setError('');
    setPendingId(course.courseOfferingId);

    try {
      await removeNonMandatoryCourseFromDraft(
        studentId,
        termId,
        course.courseOfferingId
      );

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
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-3">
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
      </div>

      <p className="text-xs text-muted-foreground">
        {description}
      </p>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {courses.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No courses have been added to this schedule yet.
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {courses.map((course) => {
            const assignedSlots = course.slots ?? [];

            return (
              <div
                key={course.courseOfferingId}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold">
                    {course.courseCode} — {course.courseName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {course.creditHours} credit hours ·{' '}
                    {course.selectionType === 'MANDATORY'
                      ? 'Mandatory'
                      : course.selectionType === 'NON_MANDATORY'
                        ? 'Non-mandatory'
                        : course.selectionType?.replaceAll('_', ' ') ?? 'Course'}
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
                      : `${assignedSlots.length} assigned slot${assignedSlots.length === 1 ? '' : 's'}`}
                  </Badge>

                  {editable && course.selectionType === 'NON_MANDATORY' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pendingId !== null}
                      onClick={() => handleRemove(course)}
                    >
                      {pendingId === course.courseOfferingId
                        ? 'Removing...'
                        : 'Remove'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
