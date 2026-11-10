import { useEffect, useState } from "react";
import {
  getBachelorProjectOptions,
  assignBachelorProject,
} from "../../api/bachelorProjects.js";
import { BachelorProjectTermSelector } from
  "./BachelorProjectTermSelector.jsx";

export function BachelorProjectAssignmentForm({ studentId }) {
  const [data, setData] = useState(null);
  const [termId, setTermId] = useState("");
  const [projectOfferingId, setProjectOfferingId] = useState("");
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError("");
    setData(null);

    getBachelorProjectOptions(
      studentId,
      termId || undefined,
      { signal: controller.signal },
    )
      .then(setData)
      .catch((err) => {
        if (err.code !== "ERR_CANCELED") {
          setError(
            err.response?.data?.error?.message ??
              "Unable to load bachelor-project options.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [studentId, termId]);

  function toggleCourse(id) {
    setSelectedCourses((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  const selectedOfferings = (data?.additionalOfferings ?? [])
    .filter((offering) => selectedCourses.includes(offering._id));

  const coreCount = selectedOfferings.filter(
    (offering) => offering.courseType === "CORE",
  ).length;

  const humanitiesCount = selectedOfferings.filter(
    (offering) => offering.courseType === "HUMA",
  ).length;

  const validCounts =
    selectedCourses.length <= 4 &&
    coreCount <= 2 &&
    humanitiesCount <= 2;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!data?.eligible || !termId || !projectOfferingId) {
      setError("Select a term and project for an eligible student.");
      return;
    }

    if (!validCounts) {
      setError("Maximum two core and two humanities courses.");
      return;
    }

    if (selectedCourses.length > 0) {
      setError(
        "Additional courses cannot be submitted until the extra-hours approval and payment workflow is connected.",
      );
      return;
    }

    setSaving(true);

    try {
      const result = await assignBachelorProject(studentId, {
        termId,
        projectOfferingId,
        assignedSlotIds: [],
        additionalCourseOfferingIds: [],
      });

      setSuccess(result.message);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ??
          "Unable to assign bachelor project.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
    return <p>Loading bachelor-project information...</p>;
  }

  if (!data) {
    return <p role="alert">{error || "No data available."}</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section>
        <h2 className="text-xl font-semibold">
          Bachelor Project Assignment
        </h2>

        <p className="mt-2">
          Eligibility:{" "}
          <strong>
            {data.eligible ? "Eligible" : "Not eligible"}
          </strong>
        </p>

        
        <p>{data.eligibilityReason}</p>

        {data.missingEnglishCourses?.length > 0 && (
          <p className="mt-2 text-red-600">
            <strong>Missing English/RPW courses:</strong>{" "}
            {data.missingEnglishCourses.join(", ")}
          </p>
        )}

        {data.missingOtherCourses?.length > 0 && (
          <p className="mt-2 text-red-600">
            <strong>Missing required courses:</strong>{" "}
            {data.missingOtherCourses.join(", ")}
          </p>
        )}
      </section>

      <BachelorProjectTermSelector
        terms={data.terms}
        termId={termId}
        onChange={(value) => {
          setTermId(value);
          setProjectOfferingId("");
          setSelectedCourses([]);
          setSuccess("");
        }}
      />

      {data.eligible && termId && (
        <label className="block">
          <span className="block mb-2 font-medium">
            Bachelor Project
          </span>

          <select
            className="w-full rounded border p-2"
            value={projectOfferingId}
            onChange={(event) =>
              setProjectOfferingId(event.target.value)
            }
            disabled={!data.eligible || saving}
            required
          >
            <option value="">Select project offering</option>

            {data.projectOfferings.map((offering) => (
              <option key={offering._id} value={offering._id}>
                {offering.courseCode} — {offering.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {data.eligible && termId && (
        <section className="space-y-3">
          <h3 className="font-semibold">
            Additional Courses
          </h3>

          <p>
            Selected: {selectedCourses.length}/4 | Core:{" "}
            {coreCount}/2 | Humanities: {humanitiesCount}/2
          </p>

          <p>
            Additional courses require separate extra-hours
            approval and payment. Selection is shown for planning;
            submission is not yet enabled.
          </p>

          {data.additionalOfferings.map((offering) => (
            <label
              key={offering._id}
              className="flex items-center gap-2"
            >
              <input
                type="checkbox"
                checked={selectedCourses.includes(offering._id)}
                onChange={() => toggleCourse(offering._id)}
                disabled={saving}
              />

              <span>
                {offering.courseCode} — {offering.name}
                {" ("}
                {offering.courseType}
                {")"}
              </span>
            </label>
          ))}

          {!validCounts && (
            <p role="alert">
              Course limits exceeded. Select at most two core
              and two humanities courses.
            </p>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}

      {success && (
        <p role="status" className="text-green-700">
          {success}
        </p>
      )}

      <button
        type="submit"
        disabled={
          saving ||
          loading ||
          !data.eligible ||
          !termId ||
          !projectOfferingId ||
          !validCounts ||
          selectedCourses.length > 0 ||
          Boolean(success)
        }
        className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
      >
        {saving ? "Assigning..." : "Add Bachelor Project"}
      </button>
    </form>
  );
}