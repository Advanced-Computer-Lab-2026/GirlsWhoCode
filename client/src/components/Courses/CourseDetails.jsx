import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { Button } from '../ui/button.jsx';

export function CourseDetails({
  course,
  onBack,
  onEdit,
  onDelete,
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> Back to Catalogue
          </Button>

          <h2 className="mt-6 text-2xl font-semibold tracking-tight">
            {course.courseCode} —{' '}
            {course.name}
          </h2>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </Button>

          <Button
            type="button"
            variant="destructive"
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
          </Button>
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <DetailItem
          label="Course Code"
          value={course.courseCode}
        />

        <DetailItem
          label="Course Name"
          value={course.name}
        />

        <DetailItem
          label="Credit Hours"
          value={course.creditHours}
        />

        <DetailItem
          label="Course Type"
          value={course.courseType}
        />
      </div>

      <div className="mt-6 space-y-6">
        <div>
          <h3 className="font-medium">
            Faculty, Major and Recommended
            Semester
          </h3>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {course
              .curriculumPlacements
              ?.length ? (
              course.curriculumPlacements.map(
                (placement, index) => (
                  <div
                    key={`${placement.faculty}-${placement.major}-${index}`}
                    className="rounded-md border border-border p-4"
                  >
                    <p className="text-sm">
                      <span className="font-medium">
                        Faculty:
                      </span>{' '}
                      {
                        placement.faculty
                      }
                    </p>

                    <p className="mt-2 text-sm">
                      <span className="font-medium">Major:</span>{' '}
                      {placement.major}
                    </p>
                    <p className="mt-2 text-sm">
                      <span className="font-medium">
                        Recommended Semester:
                      </span>{' '}
                      {placement.recommendedSemester ?? 'Not specified'}
                    </p>
                  </div>
                ),
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                No curriculum placement
                information.
              </p>
            )}
          </div>
        </div>

        <div>
          <h3 className="font-medium">
            Offering Seasons
          </h3>

          <p className="mt-2 text-sm">
            {course.offeringSeasons?.length
              ? course.offeringSeasons.join(
                  ', ',
                )
              : 'None'}
          </p>
        </div>

        <div>
          <h3 className="font-medium">
            Prerequisites
          </h3>

          {course.prerequisites?.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {course.prerequisites.map(
                (prerequisite) => (
                  <li
                    key={
                      prerequisite._id ??
                      prerequisite.courseCode ??
                      prerequisite
                    }
                  >
                    {typeof prerequisite ===
                    'string'
                      ? prerequisite
                      : `${prerequisite.courseCode} - ${prerequisite.name}`}
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No prerequisites.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function DetailItem({
  label,
  value,
}) {
  return (
    <div>
      <h3 className="text-sm font-medium">
        {label}
      </h3>

      <p className="mt-1 text-sm">
        {value}
      </p>
    </div>
  );
}