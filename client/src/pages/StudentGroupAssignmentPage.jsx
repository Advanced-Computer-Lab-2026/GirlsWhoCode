import { useMemo, useState } from "react";

import { Button } from "../components/ui/button.jsx";
import { useStudentDirectory } from "../features/student-management/useStudentDirectory.js";

import { getStandardScheduleTemplates } from "../api/standardScheduleTemplates.js";
import { assignStandardSchedule } from "../api/studentGroupAssignments.js";

export default function StudentGroupAssignmentPage() {
  const {
    students,
    status: studentsStatus,
    error: studentsError,
  } = useStudentDirectory();

  const [selectedStudentId, setSelectedStudentId] =
    useState("");

  const [termId, setTermId] = useState("");
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] =
    useState("");

  const [templatesStatus, setTemplatesStatus] =
    useState("idle");
  const [templatesError, setTemplatesError] =
    useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [result, setResult] = useState(null);

  const normalStudents = useMemo(
    () =>
      students.filter(
        (student) =>
          student.studentType === "NORMAL",
      ),
    [students],
  );

  const selectedStudent = useMemo(
    () =>
      normalStudents.find(
        (student) =>
          String(student.id ?? student._id) ===
          selectedStudentId,
      ),
    [normalStudents, selectedStudentId],
  );

  const eligibleTemplates = useMemo(() => {
    if (!selectedStudent) {
      return templates.filter(
        (template) =>
          template.publicationStatus ===
          "PUBLISHED",
      );
    }

    return templates.filter(
      (template) =>
        template.publicationStatus ===
          "PUBLISHED" &&
        template.major ===
          selectedStudent.major &&
        Number(template.semester) ===
          Number(
            selectedStudent.currentSemester,
          ),
    );
  }, [templates, selectedStudent]);

  function resetAssignmentResult() {
    setSelectedTemplateId("");
    setSuccess("");
    setError("");
    setResult(null);
  }

  function handleStudentChange(event) {
    setSelectedStudentId(event.target.value);
    resetAssignmentResult();
  }

  function handleTermChange(event) {
    setTermId(event.target.value);
    resetAssignmentResult();
  }

  async function handleLoadTemplates() {
    if (!termId.trim()) {
      setTemplatesError(
        "Academic Term ID is required.",
      );
      return;
    }

    try {
      setTemplatesStatus("loading");
      setTemplatesError("");
      setTemplates([]);

      const result =
        await getStandardScheduleTemplates(
          termId.trim(),
          1,
          100,
        );

      setTemplates(result.data ?? []);
      setTemplatesStatus("success");
    } catch (requestError) {
      setTemplates([]);
      setTemplatesStatus("error");

      setTemplatesError(
        requestError?.response?.data?.error
          ?.message ??
          requestError?.message ??
          "Unable to load standard schedule templates.",
      );
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!selectedStudentId) {
      setError(
        "Please select a Normal Student.",
      );
      return;
    }

    if (!termId.trim()) {
      setError(
        "Academic Term ID is required.",
      );
      return;
    }

    if (!selectedTemplateId) {
      setError(
        "Please select a published study group.",
      );
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      setResult(null);

      const response =
        await assignStandardSchedule(
          selectedStudentId,
          termId.trim(),
          selectedTemplateId,
        );

      setResult(response.data);

      setSuccess(
        "Standard schedule assigned successfully.",
      );
    } catch (requestError) {
      setError(
        requestError?.response?.data?.error
          ?.message ??
          requestError?.message ??
          "Unable to assign the standard schedule.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Student Group Assignment
        </h1>

        <p className="mt-1 text-muted-foreground">
          Assign or reassign a Normal Student to a
          published standard schedule group.
        </p>
      </div>

      <div className="max-w-3xl rounded-xl border border-border bg-card p-6">
        <form
          onSubmit={handleSubmit}
          className="space-y-6"
        >
          <div className="space-y-2">
            <label
              htmlFor="studentId"
              className="text-sm font-medium"
            >
              Normal Student
            </label>

            {studentsStatus === "loading" ? (
              <p className="text-sm text-muted-foreground">
                Loading students...
              </p>
            ) : (
              <select
                id="studentId"
                value={selectedStudentId}
                onChange={handleStudentChange}
                required
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="">
                  Select a Normal Student
                </option>

                {normalStudents.map(
                  (student) => {
                    const id =
                      student.id ??
                      student._id;

                    return (
                      <option
                        key={id}
                        value={id}
                      >
                        {student.fullName ??
                          student.studentNumber ??
                          id}
                        {student.studentNumber
                          ? ` - ${student.studentNumber}`
                          : ""}
                      </option>
                    );
                  },
                )}
              </select>
            )}

            {studentsStatus === "error" && (
              <p className="text-sm text-destructive">
                {studentsError}
              </p>
            )}
          </div>

          {selectedStudent && (
            <div className="rounded-md border border-border bg-muted/30 p-4 text-sm">
              <p>
                <span className="font-medium">
                  Major:
                </span>{" "}
                {selectedStudent.major}
              </p>

              <p className="mt-1">
                <span className="font-medium">
                  Semester:
                </span>{" "}
                {selectedStudent.currentSemester}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="termId"
              className="text-sm font-medium"
            >
              Academic Term ID
            </label>

            <div className="flex gap-2">
              <input
                id="termId"
                type="text"
                value={termId}
                onChange={handleTermChange}
                placeholder="Enter Academic Term ID"
                required
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2"
              />

              <Button
                type="button"
                variant="outline"
                onClick={handleLoadTemplates}
                disabled={
                  templatesStatus === "loading"
                }
              >
                {templatesStatus === "loading"
                  ? "Loading..."
                  : "Load Groups"}
              </Button>
            </div>

            {templatesError && (
              <p className="text-sm text-destructive">
                {templatesError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="templateId"
              className="text-sm font-medium"
            >
              Published Study Group
            </label>

            <select
              id="templateId"
              value={selectedTemplateId}
              onChange={(event) =>
                setSelectedTemplateId(
                  event.target.value,
                )
              }
              disabled={
                templatesStatus !== "success"
              }
              required
              className="w-full rounded-md border border-border bg-background px-3 py-2 disabled:opacity-50"
            >
              <option value="">
                Select a study group
              </option>

              {eligibleTemplates.map(
                (template) => (
                  <option
                    key={
                      template._id ??
                      template.id
                    }
                    value={
                      template._id ??
                      template.id
                    }
                  >
                    Group{" "}
                    {
                      template.studyGroupNumber
                    }{" "}
                    — {template.major},
                    Semester{" "}
                    {template.semester}
                  </option>
                ),
              )}
            </select>

            {templatesStatus === "success" &&
              eligibleTemplates.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No published matching groups
                  were found for this student.
                </p>
              )}
          </div>

          {error && (
            <div className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-md border border-border p-3 text-sm">
              {success}
            </div>
          )}

          {result && (
            <div className="rounded-md border border-border bg-muted/30 p-4 text-sm">
              <p>
                <span className="font-medium">
                  Study Group:
                </span>{" "}
                {result.studyGroupNumber}
              </p>

              <p className="mt-1">
                <span className="font-medium">
                  Schedule State:
                </span>{" "}
                {result.state}
              </p>

              <p className="mt-1">
                <span className="font-medium">
                  Version:
                </span>{" "}
                {result.version}
              </p>
            </div>
          )}

          <Button
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : "Assign / Reassign Group"}
          </Button>
        </form>
      </div>
    </main>
  );
}