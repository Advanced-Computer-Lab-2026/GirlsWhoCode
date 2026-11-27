import { LoaderCircle } from 'lucide-react';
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

export function RemoveDraftCourseDialog({ course, isRemoving, error, onOpenChange, onConfirm }) {
  return (
      <AlertDialog
        open={Boolean(course)}
        onOpenChange={onOpenChange}
      >
        <AlertDialogContent className="mai-course-remove-dialog" aria-busy={isRemoving}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove this course?
            </AlertDialogTitle>

            <AlertDialogDescription>
              Remove{' '}
              <strong>
                {course?.courseCode} —{' '}
                {(course?.courseName ?? course?.name)}
              </strong>{' '}
              from this draft?

              <span>{' '}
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
              onClick={event => { event.preventDefault(); onConfirm(event); }}
            >
              {isRemoving ? (
                <LoaderCircle
                  className="mr-2 size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}

              {isRemoving
                ? 'Removing...'
                : 'Remove course'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  );
}
