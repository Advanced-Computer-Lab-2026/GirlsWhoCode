import { useEffect, useState } from "react";

import {
  getRegisteredCourses,
  getRegisteredCourseDetails,
} from "@/api/studentSchedules";

import RegisteredCoursesTable from "@/features/registered-courses/RegisteredCoursesTable";
import RegisteredCourseDetails from "@/features/registered-courses/RegisteredCourseDetails";

export default function StudentRegisteredCoursesPage() {
  const [studentId, setStudentId] = useState("");
  const [termId, setTermId] = useState("");

  const [courses, setCourses] = useState([]);
  const [totalCreditHours, setTotalCreditHours] = useState(0);

  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseDetails, setCourseDetails] = useState(null);

  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    if (!studentId || !termId) return;

    const controller = new AbortController();

    async function loadCourses() {
      try {
        setLoadingCourses(true);
        setError("");

        const result = await getRegisteredCourses(
          studentId,
          termId,
          { signal: controller.signal },
        );

        setCourses(result.data?.courses ?? []);
        setTotalCreditHours(
          result.data?.totalRegisteredCreditHours ?? 0,
        );
      } catch (err) {
        if (err.name === "CanceledError") return;

        setError(
          err?.response?.data?.error?.message ??
            "Failed to load registered courses.",
        );
      } finally {
        setLoadingCourses(false);
      }
    }

    loadCourses();

    return () => controller.abort();
  }, [studentId, termId]);

  function resetCourseData() {
    setCourses([]);
    setTotalCreditHours(0);
    setSelectedCourse(null);
    setCourseDetails(null);
  }

  function handleStudentIdChange(event) {
    const value = event.target.value;

    setStudentId(value);

    if (!value || !termId) {
      resetCourseData();
    }
  }

  function handleTermIdChange(event) {
    const value = event.target.value;

    setTermId(value);

    if (!studentId || !value) {
      resetCourseData();
    }
  }

  async function handleViewDetails(course) {
    try {
      setSelectedCourse(course);
      setCourseDetails(null);
      setLoadingDetails(true);
      setError("");

      const result = await getRegisteredCourseDetails(
        studentId,
        course.courseOfferingId,
        termId,
      );

      setCourseDetails(result.data);
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ??
          "Failed to load course details.",
      );
    } finally {
      setLoadingDetails(false);
    }
  }

  function handleCloseDetails() {
    setSelectedCourse(null);
    setCourseDetails(null);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          Registered Courses
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          View your registered courses, credit hours, and
          assigned lecture, tutorial, and lab slots.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label
            htmlFor="studentId"
            className="text-sm font-medium"
          >
            Student ID
          </label>

          <input
            id="studentId"
            type="text"
            value={studentId}
            onChange={handleStudentIdChange}
            placeholder="Enter student MongoDB ID"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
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
            onChange={handleTermIdChange}
            placeholder="Enter academic term ID"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-destructive p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {!studentId || !termId ? (
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          Enter the student ID and academic term ID to view
          registered courses.
        </div>
      ) : loadingCourses ? (
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          Loading registered courses...
        </div>
      ) : (
        <>
          <div className="rounded-md border p-4">
            <p className="text-sm text-muted-foreground">
              Total Registered Credit Hours
            </p>

            <p className="mt-1 text-2xl font-semibold">
              {totalCreditHours}
            </p>
          </div>

          <RegisteredCoursesTable
            courses={courses}
            onViewDetails={handleViewDetails}
          />
        </>
      )}

      {selectedCourse && (
        <RegisteredCourseDetails
          courseDetails={courseDetails}
          loading={loadingDetails}
          onClose={handleCloseDetails}
        />
      )}
    </div>
  );
}