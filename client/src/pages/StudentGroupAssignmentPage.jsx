import { useEffect, useMemo, useState } from "react";
import {
  GraduationCap,
  UserRound,
  UsersRound,
} from "lucide-react";
import { selectActiveAcademicTerm } from "../features/student-scheduling/selectActiveAcademicTerm.js";
import { Button } from "../components/ui/button.jsx";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select.jsx";

import { useAcademicTerms } from "../features/student-scheduling/useAcademicTerms.js";
import { listStudents } from "../api/students.js";
import { getStandardScheduleTemplates } from "../api/standardScheduleTemplates.js";
import { assignStandardSchedule } from "../api/studentGroupAssignments.js";


function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.error?.message ??
    error?.message ??
    fallback
  );
}


export default function StudentGroupAssignmentPage() {
  const [students, setStudents] = useState([]);
const [studentsStatus, setStudentsStatus] = useState("loading");
const [studentsError, setStudentsError] = useState("");

  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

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

useEffect(() => {
  const controller = new AbortController();

  async function loadAllNormalStudents() {
    setStudentsStatus("loading");
    setStudentsError("");

    try {
      const allStudents = [];
      let page = 1;
      let totalPages = 1;

      do {
        const response = await listStudents(
          {
            search: "",
            studentType: "NORMAL",
            page,
            pageSize: 20,
          },
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        allStudents.push(...(response.data ?? []));
        totalPages = response.meta?.totalPages ?? 1;
        page += 1;
      } while (page <= totalPages);

      if (controller.signal.aborted) return;

      setStudents(allStudents);
      setStudentsStatus("success");
    } catch (requestError) {
      if (
        controller.signal.aborted ||
        requestError?.code === "ERR_CANCELED"
      ) {
        return;
      }

      setStudents([]);
      setStudentsStatus("error");
      setStudentsError(
        requestError?.response?.data?.error?.message ??
          requestError?.message ??
          "Unable to load Normal Students.",
      );
    }
  }

  loadAllNormalStudents();

  return () => controller.abort();
}, []);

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


  const activeTerm = selectActiveAcademicTerm(terms);

const selectedTermId =
  termId || String(activeTerm?._id ?? "");


  const selectedTerm = terms.find(
    (term) =>
      String(term._id) === selectedTermId,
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


  useEffect(() => {
    if (!selectedTermId) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadTemplates() {
      try {
        setTemplatesStatus("loading");
        setTemplatesError("");

        const allTemplates = [];
let page = 1;
let totalPages = 1;

do {
  const response = await getStandardScheduleTemplates(
    selectedTermId,
    page,
    20,
    { signal: controller.signal },
  );

  if (controller.signal.aborted) return;

  allTemplates.push(...(response.data ?? []));
  totalPages = response.meta?.totalPages ?? 1;
  page += 1;
} while (page <= totalPages);

if (controller.signal.aborted) return;

setTemplates(allTemplates);
setTemplatesStatus("success");
      } catch (requestError) {
        if (
          controller.signal.aborted ||
          requestError?.name === "CanceledError"
        ) {
          return;
        }

        setTemplates([]);
        setTemplatesStatus("error");

        setTemplatesError(
          getErrorMessage(
            requestError,
            "Unable to load standard schedule templates.",
          ),
        );
      }
    }

    loadTemplates();

    return () => controller.abort();
  }, [selectedTermId]);


  function resetAssignmentResult() {
    setSelectedTemplateId("");
    setSuccess("");
    setError("");
    setResult(null);
  }


  function handleStudentChange(value) {
    setSelectedStudentId(value);
    resetAssignmentResult();
  }


  function handleTermChange(value) {
    setTermId(value);
    resetAssignmentResult();
  }


  async function handleSubmit(event) {
    event.preventDefault();

    if (!selectedStudentId) {
      setError(
        "Please select a Normal Student.",
      );

      return;
    }

    if (!selectedTermId) {
      setError(
        "Please select an academic term.",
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
          selectedTermId,
          selectedTemplateId,
        );

      setResult(response.data);

      setSuccess(
        "Standard schedule assigned successfully.",
      );
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Unable to assign the standard schedule.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }


  return (
    <section className="group-assignment">
      <header className="group-assignment-heading">
        <div className="flex items-center gap-3">
          <div className="group-assignment-icon">
            <UsersRound className="size-5" aria-hidden="true" />
          </div>

          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              Student Group Assignment
            </h1>

            <p className="text-sm text-muted-foreground">
              Assign or reassign a Normal
              Student to a published standard
              schedule group.
            </p>
          </div>
        </div>
      </header>


      <Card className="group-assignment-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="size-5" aria-hidden="true" />
            Assignment Details
          </CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSubmit}
            className="group-assignment-form"
          >
            <div className="group-assignment-fields">
              {/* Student */}
              <div className="space-y-2">
                <label
                  htmlFor="studentId"
                  className="text-sm font-medium"
                >
                  Normal Student
                </label>

                {studentsStatus ===
                "loading" ? (
                  <p
                    role="status"
                    className="text-sm text-muted-foreground"
                  >
                    Loading students...
                  </p>
                ) : studentsStatus ===
                  "error" ? (
                  <p
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {studentsError}
                  </p>
                ) : normalStudents.length ===
                  0 ? (
                  <p className="text-sm text-muted-foreground">
                    No Normal Students were
                    found.
                  </p>
                ) : (
                  <Select
                    value={selectedStudentId}
                    onValueChange={
                      handleStudentChange
                    }
                  >
                    <SelectTrigger
                      id="studentId"
                      className="w-full"
                    >
                      <SelectValue>
                        {selectedStudent
                          ? `${
                              selectedStudent.fullName ??
                              selectedStudent.studentNumber ??
                              "Normal Student"
                            }${
                              selectedStudent.studentNumber
                                ? ` · ${selectedStudent.studentNumber}`
                                : ""
                            }`
                          : "Select a Normal Student"}
                      </SelectValue>
                    </SelectTrigger>

                    <SelectContent>
                      {normalStudents.map(
                        (student) => {
                          const id = String(
                            student.id ??
                              student._id,
                          );

                          return (
                            <SelectItem
                              key={id}
                              value={id}
                            >
                              {student.fullName ??
                                student.studentNumber ??
                                "Normal Student"}

                              {student.studentNumber
                                ? ` · ${student.studentNumber}`
                                : ""}
                            </SelectItem>
                          );
                        },
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>


              {/* Term */}
              <div className="space-y-2">
                <label
                  htmlFor="group-term"
                  className="text-sm font-medium"
                >
                  Academic Term
                </label>

                {termsStatus === "loading" ? (
                  <p
                    role="status"
                    className="text-sm text-muted-foreground"
                  >
                    Loading academic terms...
                  </p>
                ) : termsStatus === "error" ? (
                  <p
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {termsError}
                  </p>
                ) : terms.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No academic terms are
                    available.
                  </p>
                ) : (
                  <Select
                    value={selectedTermId}
                    onValueChange={
                      handleTermChange
                    }
                  >
                    <SelectTrigger
                      id="group-term"
                      className="w-full"
                    >
                      <SelectValue>
                        {selectedTerm
                          ? `${selectedTerm.academicYear} · ${selectedTerm.season}`
                          : "Select an academic term"}
                      </SelectValue>
                    </SelectTrigger>

                    <SelectContent>
                      {terms.map((term) => (
                        <SelectItem
                          key={term._id}
                          value={String(
                            term._id,
                          )}
                        >
                          {term.academicYear} ·{" "}
                          {term.season}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {templatesError && (
                  <p
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {templatesError}
                  </p>
                )}
              </div>
            </div>

            {selectedStudent && (
              <dl className="group-assignment-summary">
                <div>
                  <dt>Major</dt>
                  <dd>{selectedStudent.major ?? "—"}</dd>
                </div>
                <div>
                  <dt>Current Semester</dt>
                  <dd>{selectedStudent.currentSemester ?? "—"}</dd>
                </div>
              </dl>
            )}

            {/* Published group */}
            <div className="space-y-2">
              <label
                htmlFor="templateId"
                className="text-sm font-medium"
              >
                Published Study Group
              </label>

              {templatesStatus ===
              "loading" ? (
                <p
                  role="status"
                  className="text-sm text-muted-foreground"
                >
                  Loading published groups...
                </p>
              ) : (
                <Select
                  value={selectedTemplateId}
                  onValueChange={
                    setSelectedTemplateId
                  }
                  disabled={
                    !selectedStudent ||
                    templatesStatus !==
                      "success" ||
                    eligibleTemplates.length ===
                      0
                  }
                >
                  <SelectTrigger
                    id="templateId"
                    className="w-full"
                  >
                    <SelectValue>
                      {selectedTemplateId
                        ? (() => {
                            const template =
                              eligibleTemplates.find(
                                (item) =>
                                  String(
                                    item._id ??
                                      item.id,
                                  ) ===
                                  selectedTemplateId,
                              );

                            return template
                              ? `Group ${template.studyGroupNumber} · ${template.major} · Semester ${template.semester}`
                              : "Select a published study group";
                          })()
                        : "Select a published study group"}
                    </SelectValue>
                  </SelectTrigger>

                  <SelectContent>
                    {eligibleTemplates.map(
                      (template) => {
                        const id = String(
                          template._id ??
                            template.id,
                        );

                        return (
                          <SelectItem
                            key={id}
                            value={id}
                          >
                            Group{" "}
                            {
                              template.studyGroupNumber
                            }{" "}
                            · {template.major} ·
                            Semester{" "}
                            {template.semester}
                          </SelectItem>
                        );
                      },
                    )}
                  </SelectContent>
                </Select>
              )}

              {templatesStatus ===
                "success" &&
                selectedStudent &&
                eligibleTemplates.length ===
                  0 && (
                  <p className="text-sm text-muted-foreground">
                    No published matching
                    groups were found for
                    this student's major and
                    semester.
                  </p>
                )}
            </div>


            {/* Feedback */}
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            {success && (
              <div
                role="status"
                className="rounded-lg border border-border bg-card p-4 text-sm"
              >
                {success}
              </div>
            )}


            {/* Result */}
            {result && (
              <Card className="bg-muted/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <GraduationCap className="size-5" />
                    Assignment Result
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Study Group
                      </p>

                      <p className="font-medium">
                        {result.studyGroupNumber ??
                          "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-muted-foreground">
                        Schedule State
                      </p>

                      <p className="font-medium">
                        {result.state ?? "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-muted-foreground">
                        Version
                      </p>

                      <p className="font-medium">
                        {result.version ?? "—"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}


            <div className="group-assignment-footer">
              <Button
                type="submit"
                className="group-assignment-submit"
                disabled={
                  saving ||
                  !selectedStudentId ||
                  !selectedTermId ||
                  !selectedTemplateId
                }
              >
                {saving
                  ? "Saving..."
                  : "Assign / Reassign Group"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}