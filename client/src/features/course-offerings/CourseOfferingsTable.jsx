import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function CourseOfferingsTable({
  offerings,
  updatingId,
  onTogglePublication,
}) {
  if (!offerings.length) {
    return (
      <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
        No course offerings found for this term.
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Course Code</TableHead>
            <TableHead>Course Name</TableHead>
            <TableHead>Credit Hours</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {offerings.map((offering) => (
            <TableRow key={offering._id}>
              <TableCell className="font-medium">
                {offering.courseId?.courseCode ?? "—"}
              </TableCell>

              <TableCell>
                {offering.courseId?.name ?? "—"}
              </TableCell>

              <TableCell>
                {offering.courseId?.creditHours ?? "—"}
              </TableCell>

              <TableCell>
                <Badge
                  variant={offering.isPublished ? "default" : "secondary"}
                >
                  {offering.isPublished ? "Published" : "Unpublished"}
                </Badge>
              </TableCell>

              <TableCell className="text-right">
                <Button
                  variant={offering.isPublished ? "outline" : "default"}
                  disabled={updatingId === offering._id}
                  onClick={() => onTogglePublication(offering)}
                >
                  {updatingId === offering._id
                    ? "Updating..."
                    : offering.isPublished
                      ? "Unpublish"
                      : "Publish"}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}