import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function RegisteredCourseDetails({
  courseDetails,
  loading,
  onClose,
  inline = false,
}) {
  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          <span role="status">Loading course details...</span>
        </CardContent>
      </Card>
    );
  }

  if (!courseDetails) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle>
              {courseDetails.course?.code ?? "Course Details"}
            </CardTitle>

            <p className="mt-1 text-sm text-muted-foreground">
              {courseDetails.course?.name ?? ""}
            </p>
          </div>

          {!inline && <Button
            type="button"
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {courseDetails.assignedSlots?.length ? (
          courseDetails.assignedSlots.map((slot) => (
            <div
              key={slot._id}
              className="rounded-md border p-4"
            >
              <div className="font-medium">
                {slot.type
                  ? String(slot.type)
                      .split(/[_\s]+/)
                      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                      .join(' ')
                  : 'Slot'}
              </div>

              <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
                <p>
                  <span className="font-medium">
                    Group:
                  </span>{" "}
                  {slot.groupNumber}
                </p>

                <p>
                  <span className="font-medium">
                    Day:
                  </span>{" "}
                  {slot.day}
                </p>

                <p>
                  <span className="font-medium">
                    Time:
                  </span>{" "}
                  {slot.startTime} - {slot.endTime}
                </p>

                <p>
                  <span className="font-medium">
                    Room:
                  </span>{" "}
                  {slot.room}
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            No assigned lecture, tutorial, or lab slots found.
          </p>
        )}
      </CardContent>
    </Card>
  );
}