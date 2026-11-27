import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import "./registeredCoursesTable.css";

export default function RegisteredCoursesTable({
  courses,
  onViewDetails,
  selectedCourseOfferingId,
}) {
  if (!courses.length) {
    return (
      <div className="rounded-md border border-border p-6 text-center text-sm text-muted-foreground">
        No registered courses found for this term.
      </div>
    );
  }

  return (
    <div
      className="min-w-0 overflow-hidden rounded-md border border-border min-[1051px]:data-[course-selected=true]:[&_[data-slot=table-container]]:h-full min-[1051px]:data-[course-selected=true]:[&_[data-slot=table]]:h-full min-[1051px]:data-[course-selected=true]:[&_[data-slot=table-body]]:h-full"
      data-course-selected={selectedCourseOfferingId != null}
    >
      <Table className="normal-student-registered-courses-table min-w-104 table-fixed [&_:is(th,td)]:whitespace-normal [&_:is(th,td)]:[overflow-wrap:anywhere]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[23%]">Course Code</TableHead>
            <TableHead className="w-[62%]">Course Name</TableHead>
            <TableHead className="w-[15%]">Credit Hours</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {courses.map((course) => (
            <TableRow
              key={course.courseOfferingId}
              className="h-12 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=true]:[&>td]:bg-[color-mix(in_srgb,var(--foreground)_7%,var(--card))] aria-[current=true]:[&>td:first-child]:shadow-[inset_3px_0_0_#f47735]"
              tabIndex={0}
              aria-label={`View ${course.name ?? course.code} details`}
              aria-current={selectedCourseOfferingId != null && String(course.courseOfferingId) === String(selectedCourseOfferingId) ? true : undefined}
              onClick={() => onViewDetails(course)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;

                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onViewDetails(course);
                }
              }}
            >
              <TableCell className="font-medium">
                {course.code ?? "—"}
              </TableCell>

              <TableCell>
                {course.name ?? "—"}
              </TableCell>

              <TableCell>
                {course.creditHours ?? "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
