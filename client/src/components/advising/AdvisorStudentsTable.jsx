
import { Users, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import ScheduleStatusBadge from "./ScheduleStatusBadge";

export default function AdvisorStudentsTable({
  students = [],
  total,
  loading = false,
  onViewStudent,
  onRetry,
  error,
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_8px_24px_rgba(45,30,32,0.06)]">
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <Users
          size={20}
          className="text-guc-crimson"
          aria-hidden="true"
        />

        <div>
          <h2 className="font-semibold text-guc-espresso">
            Students
            {total != null ? ` (${total})` : ""}
          </h2>
          <p className="text-xs text-muted-foreground">
            Select a student to view details
          </p>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <Table className="min-w-[950px]">
          <TableHeader className="bg-guc-canvas">
            <TableRow>
              <TableHead>Student ID</TableHead>
              <TableHead>Student Name</TableHead>
              <TableHead>GUC Email</TableHead>
              <TableHead>Advisor</TableHead>
              <TableHead>Schedule Status</TableHead>
              <TableHead>Blocking Step</TableHead>
              <TableHead>Last Update</TableHead>
              <TableHead className="text-right">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center">
                  Loading students...
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center">
                  <p className="mb-3 text-guc-error">
                    Could not load advising students.
                  </p>
                  {onRetry && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onRetry}
                    >
                      Retry
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ) : students.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  No students match the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              students.map((student) => (
                <TableRow
                  key={student.id}
                  className="hover:bg-guc-canvas/60"
                >
                  <TableCell className="font-medium">
                    {student.studentNumber}
                  </TableCell>

                  <TableCell className="font-semibold text-guc-espresso">
                    {student.fullName}
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    {student.gucEmail}
                  </TableCell>

                  <TableCell>
                    {student.advisorName || "—"}
                  </TableCell>

                  <TableCell>
                    <ScheduleStatusBadge
                      status={student.workflowStatus}
                    />
                  </TableCell>

                  <TableCell>
                    {student.blockingStep || "—"}
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    {student.lastUpdate || "—"}
                  </TableCell>

                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label={`Actions for ${student.fullName}`}
                        >
                          <MoreHorizontal size={17} />
                        </Button>
                      </DropdownMenuTrigger>

                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => onViewStudent(student)}
                        >
                          View Student Details
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
