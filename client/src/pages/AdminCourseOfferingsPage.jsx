import MatchedTableSkeleton from '@/components/shared/MatchedTableSkeleton.jsx';
import { useEffect, useState } from "react";

import CourseOfferingsTable from "@/features/course-offerings/CourseOfferingsTable";
import {
  getCourseOfferings,
  updateCourseOfferingPublication,
} from "@/api/courseOfferings";

export default function AdminCourseOfferingsPage() {
  const [termId, setTermId] = useState("");
  const [offerings, setOfferings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!termId) return;

    const controller = new AbortController();

    async function loadOfferings() {
      try {
        setLoading(true);
        setError("");

        const result = await getCourseOfferings(
          termId,
          1,
          20,
          { signal: controller.signal },
        );

        setOfferings(result.data ?? []);
      } catch (err) {
        if (err.name === "CanceledError") return;

        setError(
          err?.response?.data?.message ??
            "Failed to load course offerings.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadOfferings();

    return () => controller.abort();
  }, [termId]);

  async function handleTogglePublication(offering) {
    try {
      setUpdatingId(offering._id);
      setError("");

      await updateCourseOfferingPublication(
        offering._id,
        !offering.isPublished,
      );

      setOfferings((current) =>
        current.map((item) =>
          item._id === offering._id
            ? {
                ...item,
                isPublished: !item.isPublished,
              }
            : item,
        ),
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ??
          "Failed to update publication status.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function handleTermChange(event) {
    const value = event.target.value;

    setTermId(value);

    if (!value) {
      setOfferings([]);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          Course Offerings
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Publish or unpublish course offerings for an academic term.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="termId"
          className="text-sm font-medium"
        >
          Academic Term ID
        </label>

        <input
          id="termId"
          type="text"
          value={termId}
          onChange={handleTermChange}
          placeholder="Enter academic term ID"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-md border border-destructive p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {!termId ? (
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          Enter an academic term ID to view its course offerings.
        </div>
      ) : loading ? (
        <MatchedTableSkeleton embedded columns={['Course Code', 'Course Name', 'Credit Hours', 'Status', 'Action'].map((label, index) => ({ key: String(index), label }))} rows={7} showPagination={false} loadingLabel="Loading course offerings" />
      ) : (
        <CourseOfferingsTable
          offerings={offerings}
          updatingId={updatingId}
          onTogglePublication={handleTogglePublication}
        />
      )}
    </div>
  );
}