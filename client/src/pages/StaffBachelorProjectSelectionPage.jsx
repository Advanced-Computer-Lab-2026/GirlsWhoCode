import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { listAdvisingStudents } from "../api/advisingStudents.js";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import { Button } from "../components/ui/button.jsx";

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
    <section className="space-y-6" aria-label="Bachelor Project Assignment">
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
      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white p-6 shadow-sm max-w-2xl">
        <form onSubmit={handleContinue} className="space-y-5">
          <div>
            <label
              htmlFor="student-search"
              className="mb-1.5 block text-sm font-semibold text-[#52494B]"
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
              placeholder="Enter student name or ID..."
              className="w-full rounded-lg border border-[#EADACD] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#52494B] placeholder:text-[#52494B]/50 focus:border-[#7A3E1D] focus:outline-none focus:ring-1 focus:ring-[#7A3E1D]"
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
            <div role="alert" className="rounded-lg border border-[#EACFB2] bg-[#FDF3E7] p-3 text-sm text-[#7A3E1D]">
              {error}
            </div>
          )}

          {!loading && !error && (
            <div>
              <label
                htmlFor="student-select"
                className="mb-1.5 block text-sm font-semibold text-[#52494B]"
              >
                Advising Student
              </label>

              <select
                id="student-select"
                value={selectedId}
                onChange={(event) =>
                  setSelectedId(event.target.value)
                }
                className="w-full rounded-lg border border-[#EADACD] bg-white px-3.5 py-2 text-sm text-[#52494B] focus:border-[#7A3E1D] focus:outline-none focus:ring-1 focus:ring-[#7A3E1D]"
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
                <p className="mt-2 text-xs text-[#52494B]/70">
                  No matching students found.
                </p>
              )}
            </div>
          )}

          <div className="pt-2">
            <Button
              type="submit"
              disabled={!selectedId || loading}
            >
              Continue to Bachelor Project →
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
