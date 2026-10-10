import { LoaderCircle, AlertCircle, Eye, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../ui/button.jsx';

export function CourseTable({
  courses,
  loading,
  error,
  page,
  totalPages,
  onPreviousPage,
  onNextPage,
  onSelectCourse,
}) {
  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Loading courses...
      </p>
    );
  }

  if (error) {
    return (
      <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive p-4 text-sm text-destructive">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
        {error}
      </p>
    );
  }

  if (courses.length === 0) {
    return (
      <p role="status" className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No courses found.
      </p>
    );
  }

  return (
    <section className="space-y-4">
      <div className="overflow-x-auto rounded-md border border-border" role="region" aria-label="Course catalogue" tabIndex={0}>
        <table className="w-full border-collapse">
          <caption className="sr-only">Course catalogue. Select a course code to view its details.</caption>
          <thead>
            <tr className="border-b border-border text-left">
              <th scope="col" className="px-4 py-3 text-sm font-medium">
                Code
              </th>

              <th scope="col" className="px-4 py-3 text-sm font-medium">
                Name
              </th>

              <th scope="col" className="px-4 py-3 text-sm font-medium">
                Type
              </th>

              <th scope="col" className="px-4 py-3 text-sm font-medium">
                Credit Hours
              </th>
            </tr>
          </thead>

          <tbody>
            {courses.map((course) => (
              <tr
                key={course._id}
                onClick={() => onSelectCourse(course)}
                className="cursor-pointer border-b border-border transition-colors hover:bg-accent"
              >
                <td className="px-4 py-3 text-sm">
                  <Button type="button" variant="link" className="h-auto px-0"
                    aria-label={`View ${course.courseCode} details`}
                    onClick={(event) => { event.stopPropagation(); onSelectCourse(course); }}>
                    <Eye aria-hidden="true" className="size-4" />
                    {course.courseCode}
                  </Button>
                </td>

                <td className="px-4 py-3 text-sm">
                  {course.name}
                </td>

                <td className="px-4 py-3 text-sm">
                  {course.courseType}
                </td>

                <td className="px-4 py-3 text-sm">
                  {course.creditHours}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onPreviousPage}
          disabled={page <= 1}
        >
          <ChevronLeft aria-hidden="true" className="size-4" /> Previous
        </Button>

        <p className="text-sm text-muted-foreground">
          Page {page} of {totalPages || 1}
        </p>

        <Button
          type="button"
          variant="outline"
          onClick={onNextPage}
          disabled={
            totalPages === 0 ||
            page >= totalPages
          }
        >
          Next <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </section>
  );
}