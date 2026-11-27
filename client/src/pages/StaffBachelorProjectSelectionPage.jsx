import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { listAdvisingStudents } from "../api/advisingStudents.js";

export function StaffBachelorProjectSelectionPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const rolePrefix = location.pathname.startsWith("/coordinator")
    ? "/coordinator"
    : "/advisor";

  useEffect(() => {
    const controller = new AbortController();

    async function loadStudents() {
      try {
        setLoading(true);
        setError("");

        const response = await listAdvisingStudents(
          {},
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        const data = response.data;
        const records = Array.isArray(data)
          ? data
          : data?.students ??
            data?.items ??
            data?.results ??
            [];

        setStudents(records);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.message ??
              "Could not load advising students."
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadStudents();

    return () => controller.abort();
  }, []);

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return students;

    return students.filter((student) => {
      const name =
        student.fullName ??
        student.name ??
        student.studentName ??
        "";

      const number = student.studentNumber ?? "";

      return `${name} ${number}`.toLowerCase().includes(query);
    });
  }, [students, search]);

  function handleContinue(event) {
    event.preventDefault();

    if (!selectedId) return;

    navigate(
      `${rolePrefix}/students/${encodeURIComponent(selectedId)}/bachelor-project`
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      {rolePrefix === "/coordinator" ? (
        <AdvisorPageHeader
          eyebrow=""
          title="Bachelor Project"
          description="Select an advising student to assign their bachelor project for Winter or Spring."
        />
      ) : (
        <>
          <h1 className="text-2xl font-bold">Bachelor Project</h1>
          <p className="mt-2 text-gray-600">
            Select an advising student to assign their bachelor project for Winter or Spring.
          </p>
        </>
      )}

      <form
        onSubmit={handleContinue}
        className="mt-6 space-y-5 rounded-lg border p-5"
      >
        <div>
          <label
            htmlFor="student-search"
            className="mb-2 block font-medium"
          >
            Search Student
          </label>

          <input
            id="student-search"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedId("");
            }}
            placeholder="Enter student name or ID"
            className="w-full rounded-md border px-3 py-2"
          />
        </div>

        {loading && (
          <div
            className="space-y-3 py-2"
            role="status"
            aria-label="Loading advising students"
            aria-busy="true"
          >
            <span className="sr-only">Loading advising students</span>
            <div className="space-y-2">
              <span
                className="acl-skeleton-line"
                style={{ width: "130px", height: "14px" }}
              />
              <span
                className="acl-skeleton-line"
                style={{ width: "100%", height: "40px", borderRadius: "8px" }}
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}

        {!loading && !error && (
          <div>
            <label
              htmlFor="student-select"
              className="mb-2 block font-medium"
            >
              Advising Student
            </label>

            <select
              id="student-select"
              value={selectedId}
              onChange={(event) =>
                setSelectedId(event.target.value)
              }
              className="w-full rounded-md border px-3 py-2"
              required
            >
              <option value="">Select a student</option>

              {filteredStudents.map((student) => {
                const id = student._id ?? student.id;
                const name =
                  student.fullName ??
                  student.name ??
                  student.studentName ??
                  "Student";

                return (
                  <option key={id} value={id}>
                    {student.studentNumber
                      ? `${student.studentNumber} — `
                      : ""}
                    {name}
                  </option>
                );
              })}
            </select>

            {filteredStudents.length === 0 && (
              <p className="mt-2 text-sm text-gray-500">
                No matching students found.
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={!selectedId || loading}
          className="rounded-md bg-black px-5 py-2 text-white disabled:opacity-50"
        >
          Continue to Bachelor Project
        </button>
      </form>
    </main>
  );
}
