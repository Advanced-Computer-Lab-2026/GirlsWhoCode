import { useEffect, useState } from 'react';

import { Button } from '../ui/button.jsx';

const INITIAL_FORM = {
  courseCode: '',
  name: '',
  creditHours: '',
  courseType: 'CORE',
  curriculumPlacements: [
    {
      facultyOrMajor: '',
      recommendedSemester: '',
    },
  ],
  offeringSeasons: [],
  prerequisites: '',
};

export function CourseForm({
  title,
  submitLabel,
  onSubmit,
  initialValues = INITIAL_FORM,
}) {
  const [formData, setFormData] =
    useState(initialValues);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFormData(initialValues);
  }, [initialValues]);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((current) => ({
      ...current,
      [name]: value,
    }));

    clearMessages();
  }

  function handlePlacementChange(
    index,
    field,
    value,
  ) {
    setFormData((current) => {
      const placements = [
        ...current.curriculumPlacements,
      ];

      placements[index] = {
        ...placements[index],
        [field]: value,
      };

      return {
        ...current,
        curriculumPlacements: placements,
      };
    });

    clearMessages();
  }

  function addPlacement() {
    setFormData((current) => ({
      ...current,
      curriculumPlacements: [
        ...current.curriculumPlacements,
        {
          facultyOrMajor: '',
          recommendedSemester: '',
        },
      ],
    }));
  }

  function removePlacement(index) {
    setFormData((current) => ({
      ...current,
      curriculumPlacements:
        current.curriculumPlacements.filter(
          (_, placementIndex) =>
            placementIndex !== index,
        ),
    }));
  }

  function handleSeasonChange(season) {
    setFormData((current) => {
      const alreadySelected =
        current.offeringSeasons.includes(season);

      return {
        ...current,
        offeringSeasons: alreadySelected
          ? current.offeringSeasons.filter(
              (item) => item !== season,
            )
          : [...current.offeringSeasons, season],
      };
    });

    clearMessages();
  }

  function clearMessages() {
    setError('');
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();

    clearMessages();

    if (formData.offeringSeasons.length === 0) {
      setError(
        'Please select at least one offering season.',
      );
      return;
    }

    if (
      formData.curriculumPlacements.length === 0
    ) {
      setError(
        'Please provide at least one curriculum placement.',
      );
      return;
    }

    const courseData = {
      courseCode: formData.courseCode,
      name: formData.name,

      creditHours: Number(
        formData.creditHours,
      ),

      courseType: formData.courseType,

      curriculumPlacements:
        formData.curriculumPlacements.map(
          (placement) => ({
            facultyOrMajor:
              placement.facultyOrMajor,

            recommendedSemester: Number(
              placement.recommendedSemester,
            ),
          }),
        ),

      offeringSeasons:
        formData.offeringSeasons,

      prerequisites: formData.prerequisites
        .split(',')
        .map((courseCode) =>
          courseCode.trim(),
        )
        .filter(Boolean),
    };

    setLoading(true);

    try {
      await onSubmit(courseData);

      setSuccess(
        'Course saved successfully.',
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-background p-6">
      <h3 className="text-xl font-semibold">
        {title}
      </h3>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-5"
      >
        <div className="space-y-2">
          <label
            htmlFor={`${title}-courseCode`}
            className="text-sm font-medium"
          >
            Course Code
          </label>

          <input
            id={`${title}-courseCode`}
            name="courseCode"
            type="text"
            value={formData.courseCode}
            onChange={handleChange}
            placeholder="CSEN401"
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`${title}-name`}
            className="text-sm font-medium"
          >
            Course Name
          </label>

          <input
            id={`${title}-name`}
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`${title}-creditHours`}
            className="text-sm font-medium"
          >
            Credit Hours
          </label>

          <input
            id={`${title}-creditHours`}
            name="creditHours"
            type="number"
            min="0"
            value={formData.creditHours}
            onChange={handleChange}
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`${title}-courseType`}
            className="text-sm font-medium"
          >
            Course Type
          </label>

          <select
            id={`${title}-courseType`}
            name="courseType"
            value={formData.courseType}
            onChange={handleChange}
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          >
            <option value="CORE">
              Core
            </option>

            <option value="ELECTIVE">
              Elective
            </option>

            <option value="HUMA">
              HUMA
            </option>
          </select>
        </div>

        <div className="space-y-4">
          <div>
            <h4 className="font-medium">
              Curriculum Placements
            </h4>

            <p className="mt-1 text-sm text-muted-foreground">
              Add each faculty or major in
              which this course appears.
            </p>
          </div>

          {formData.curriculumPlacements.map(
            (placement, index) => (
              <div
                key={index}
                className="rounded-md border border-border p-4"
              >
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label
                      htmlFor={`${title}-facultyOrMajor-${index}`}
                      className="text-sm font-medium"
                    >
                      Faculty / Major
                    </label>

                    <input
                      id={`${title}-facultyOrMajor-${index}`}
                      type="text"
                      value={
                        placement.facultyOrMajor
                      }
                      onChange={(event) =>
                        handlePlacementChange(
                          index,
                          'facultyOrMajor',
                          event.target.value,
                        )
                      }
                      required
                      className="w-full rounded-md border border-border bg-background px-3 py-2"
                    />
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor={`${title}-semester-${index}`}
                      className="text-sm font-medium"
                    >
                      Recommended Semester
                    </label>

                    <input
                      id={`${title}-semester-${index}`}
                      type="number"
                      min="1"
                      value={
                        placement.recommendedSemester
                      }
                      onChange={(event) =>
                        handlePlacementChange(
                          index,
                          'recommendedSemester',
                          event.target.value,
                        )
                      }
                      required
                      className="w-full rounded-md border border-border bg-background px-3 py-2"
                    />
                  </div>

                  {formData
                    .curriculumPlacements
                    .length > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        removePlacement(index)
                      }
                    >
                      Remove Placement
                    </Button>
                  )}
                </div>
              </div>
            ),
          )}

          <Button
            type="button"
            variant="outline"
            onClick={addPlacement}
          >
            Add Placement
          </Button>
        </div>

        <div className="space-y-3">
          <h4 className="font-medium">
            Offering Seasons
          </h4>

          {[
            'WINTER',
            'SPRING',
            'SUMMER',
          ].map((season) => (
            <label
              key={season}
              className="flex items-center gap-2"
            >
              <input
                type="checkbox"
                checked={formData.offeringSeasons.includes(
                  season,
                )}
                onChange={() =>
                  handleSeasonChange(season)
                }
              />

              <span className="text-sm">
                {season}
              </span>
            </label>
          ))}
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`${title}-prerequisites`}
            className="text-sm font-medium"
          >
            Prerequisites
          </label>

          <input
            id={`${title}-prerequisites`}
            name="prerequisites"
            type="text"
            value={formData.prerequisites}
            onChange={handleChange}
            placeholder="CSEN401, MATH301"
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />

          <p className="text-sm text-muted-foreground">
            Enter course codes separated by
            commas. Leave empty if there are
            no prerequisites.
          </p>
        </div>

        <Button
          type="submit"
          disabled={loading}
        >
          {loading
            ? 'Saving...'
            : submitLabel}
        </Button>
      </form>

      {error && (
        <p className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {success && (
        <p className="mt-4 text-sm text-foreground">
          {success}
        </p>
      )}
    </section>
  );
}