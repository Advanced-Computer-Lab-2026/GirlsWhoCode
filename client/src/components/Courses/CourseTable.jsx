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
      <p className="text-sm text-muted-foreground">
        Loading courses...
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (courses.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No courses found.
      </p>
    );
  }

  return (
    <section className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-4 py-3 text-sm font-medium">
                Code
              </th>

              <th className="px-4 py-3 text-sm font-medium">
                Name
              </th>

              <th className="px-4 py-3 text-sm font-medium">
                Type
              </th>

              <th className="px-4 py-3 text-sm font-medium">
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
                  {course.courseCode}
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

      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onPreviousPage}
          disabled={page <= 1}
        >
          Previous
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
          Next
        </Button>
      </div>
    </section>
  );
}