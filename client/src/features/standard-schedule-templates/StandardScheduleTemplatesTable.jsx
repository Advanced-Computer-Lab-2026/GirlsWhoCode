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

export default function StandardScheduleTemplatesTable({
  templates,
  onEdit,
  onTogglePublication,
  updatingPublicationId,
}) {
  if (!templates.length) {
    return (
      <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
        No standard schedule templates found for this term.
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Major</TableHead>
            <TableHead>Semester</TableHead>
            <TableHead>Study Group</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Courses</TableHead>
            <TableHead className="text-right">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {templates.map((template) => {
            const isUpdatingPublication =
              updatingPublicationId === template._id;

            const isPublished =
              template.publicationStatus === "PUBLISHED";

            return (
              <TableRow key={template._id}>
                <TableCell className="font-medium">
                  {template.major}
                </TableCell>

                <TableCell>
                  {template.semester}
                </TableCell>

                <TableCell>
                  {template.studyGroupNumber}
                </TableCell>

                <TableCell>
                  <Badge
                    variant={
                      isPublished
                        ? "default"
                        : "secondary"
                    }
                  >
                    {template.publicationStatus}
                  </Badge>
                </TableCell>

                <TableCell>
                  {template.courseAssignments?.length ?? 0}
                </TableCell>

                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => onEdit(template)}
                      disabled={isUpdatingPublication}
                    >
                      Edit
                    </Button>

                    <Button
                      variant={
                        isPublished
                          ? "outline"
                          : "default"
                      }
                      onClick={() =>
                        onTogglePublication(template)
                      }
                      disabled={isUpdatingPublication}
                    >
                      {isUpdatingPublication
                        ? "Updating..."
                        : isPublished
                          ? "Return to Draft"
                          : "Publish"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}