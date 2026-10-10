import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function RegisteredCoursesTable({
  courses,
  onViewDetails,
}) {
  if (!courses.length) {
    return (
      <div className="rounded-md border border-border p-6 text-center text-sm text-muted-foreground">
        No registered courses found for this term.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Course Code</TableHead>
            <TableHead>Course Name</TableHead>
            <TableHead>Credit Hours</TableHead>
            <TableHead className="text-right">
              Action
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {courses.map((course) => (
            <TableRow key={course.courseOfferingId}>
              <TableCell className="font-medium">
                {course.code ?? "—"}
              </TableCell>

              <TableCell>
                {course.name ?? "—"}
              </TableCell>

              <TableCell>
                {course.creditHours ?? "—"}
              </TableCell>

              <TableCell className="text-right">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onViewDetails(course)}
                >
                  View Details
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}