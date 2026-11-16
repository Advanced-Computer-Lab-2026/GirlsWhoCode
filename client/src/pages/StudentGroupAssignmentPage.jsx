import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  RefreshCw,
  Search,
  UserCheck,
  UserRound,
  UsersRound,
} from "lucide-react";

import { selectActiveAcademicTerm } from "../features/student-scheduling/selectActiveAcademicTerm.js";
import { useAcademicTerms } from "../features/student-scheduling/useAcademicTerms.js";
import { listStudents } from "../api/students.js";
import { getStandardScheduleTemplates } from "../api/standardScheduleTemplates.js";
import { getCourseOfferings } from "../api/courseOfferings.js";
import { getStudentSchedule } from "../api/studentFeatures.js";
import { assignStandardSchedule } from "../api/studentGroupAssignments.js";
import { weekdayLabel } from "../lib/weekdays.js";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select.jsx";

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
  const [studentSearch, setStudentSearch] = useState("");

  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [termId, setTermId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");

  const [currentSchedule, setCurrentSchedule] = useState(null);
  const [currentScheduleLoading, setCurrentScheduleLoading] = useState(false);

  const [templates, setTemplates] = useState([]);
  const [templatesStatus, setTemplatesStatus] = useState("idle");
  const [templatesError, setTemplatesError] = useState("");

  const [offerings, setOfferings] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [result, setResult] = useState(null);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // Active term determination
  const activeTerm = selectActiveAcademicTerm(terms);
  const selectedTermId = termId || String(activeTerm?._id ?? terms[0]?._id ?? "");

  const selectedTerm = useMemo(
    () => terms.find((term) => String(term._id) === selectedTermId),
    [terms, selectedTermId],
  );

  // Load Normal Students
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
              pageSize: 50,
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
  }, [reloadTrigger]);

  const normalStudents = useMemo(
    () => students.filter((student) => student.studentType === "NORMAL"),
    [students],
  );

  // Filter normal students for picker search
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return normalStudents;
    return normalStudents.filter((student) => {
      const name = (student.fullName ?? "").toLowerCase();
      const number = (student.studentNumber ?? "").toLowerCase();
      const email = (student.gucEmail ?? "").toLowerCase();
      const major = (student.major ?? "").toLowerCase();
      return (
        name.includes(q) ||
        number.includes(q) ||
        email.includes(q) ||
        major.includes(q)
      );
    });
  }, [normalStudents, studentSearch]);

  const selectedStudent = useMemo(
    () =>
      normalStudents.find(
        (student) =>
          String(student.id ?? student._id) === selectedStudentId,
      ),
    [normalStudents, selectedStudentId],
  );

  // Load Templates & Offerings for selected term
  useEffect(() => {
    if (!selectedTermId) return undefined;

    const controller = new AbortController();

    async function loadTermData() {
      try {
        setTemplatesStatus("loading");
        setTemplatesError("");

        const [templatesResult, offeringsResult] = await Promise.allSettled([
          (async () => {
            const allTemplates = [];
            let page = 1;
            let totalPages = 1;

            do {
              const response = await getStandardScheduleTemplates(
                selectedTermId,
                page,
                50,
                { signal: controller.signal },
              );

              if (controller.signal.aborted) return [];

              allTemplates.push(...(response.data ?? []));
              totalPages = response.meta?.totalPages ?? 1;
              page += 1;
            } while (page <= totalPages);

            return allTemplates;
          })(),
          getCourseOfferings(selectedTermId, 1, 100, {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        if (templatesResult.status === "fulfilled") {
          setTemplates(templatesResult.value);
          setTemplatesStatus("success");
        } else {
          setTemplates([]);
          setTemplatesStatus("error");
          setTemplatesError(
            getErrorMessage(
              templatesResult.reason,
              "Unable to load standard schedule templates.",
            ),
          );
        }

        if (offeringsResult.status === "fulfilled") {
          setOfferings(offeringsResult.value?.data ?? []);
        } else {
          setOfferings([]);
        }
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

    loadTermData();

    return () => controller.abort();
  }, [selectedTermId, reloadTrigger]);

  // Load current student schedule for selected term
  useEffect(() => {
    if (!selectedStudentId || !selectedTermId) {
      setCurrentSchedule(null);
      return undefined;
    }

    const controller = new AbortController();

    async function loadStudentSchedule() {
      try {
        setCurrentScheduleLoading(true);
        const data = await getStudentSchedule(
          selectedStudentId,
          selectedTermId,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setCurrentSchedule(data?.schedule ?? data ?? null);
      } catch {
        if (controller.signal.aborted) return;
        setCurrentSchedule(null);
      } finally {
        if (!controller.signal.aborted) {
          setCurrentScheduleLoading(false);
        }
      }
    }

    loadStudentSchedule();

    return () => controller.abort();
  }, [selectedStudentId, selectedTermId, reloadTrigger]);

  // Filter templates matching student major and current semester
  const eligibleTemplates = useMemo(() => {
    const published = templates.filter(
      (template) => template.publicationStatus === "PUBLISHED",
    );

    if (!selectedStudent) {
      return published;
    }

    return published.filter(
      (template) =>
        template.major === selectedStudent.major &&
        Number(template.semester) === Number(selectedStudent.currentSemester),
    );
  }, [templates, selectedStudent]);

  const selectedTemplate = useMemo(
    () =>
      eligibleTemplates.find(
        (template) =>
          String(template._id ?? template.id) === selectedTemplateId,
      ),
    [eligibleTemplates, selectedTemplateId],
  );

  // Map offerings for curriculum breakdown
  const offeringsMap = useMemo(() => {
    const map = new Map();
    for (const offering of offerings) {
      map.set(String(offering._id), offering);
    }
    return map;
  }, [offerings]);

  // Template curriculum details
  const templateCurriculum = useMemo(() => {
    if (!selectedTemplate || !selectedTemplate.courseAssignments) return [];

    return selectedTemplate.courseAssignments.map((assignment) => {
      const offering = offeringsMap.get(String(assignment.courseOfferingId));
      const course = offering?.courseId;
      const slotsById = new Map(
        (offering?.slots ?? []).map((slot) => [String(slot._id), slot]),
      );

      const slots = (assignment.assignedSlotIds ?? [])
        .map((slotId) => slotsById.get(String(slotId)))
        .filter(Boolean);

      return {
        courseOfferingId: assignment.courseOfferingId,
        courseCode: course?.courseCode ?? "Code unavailable",
        courseName: course?.name ?? "Course details unavailable",
        creditHours: course?.creditHours,
        slots,
      };
    });
  }, [selectedTemplate, offeringsMap]);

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

  async function handleRefresh() {
    setRefreshing(true);
    setError("");
    setSuccess("");
    setReloadTrigger((v) => v + 1);
    setTimeout(() => setRefreshing(false), 600);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!selectedStudentId) {
      setError("Please select a Normal Student.");
      return;
    }

    if (!selectedTermId) {
      setError("Please select an academic term.");
      return;
    }

    if (!selectedTemplateId) {
      setError("Please select a published study group.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      setResult(null);

      const response = await assignStandardSchedule(
        selectedStudentId,
        selectedTermId,
        selectedTemplateId,
      );

      setResult(response.data);
      setSuccess(
        `Standard schedule successfully assigned to Study Group ${
          selectedTemplate?.studyGroupNumber ?? response.data?.studyGroupNumber ?? ""
        }.`,
      );

      // Refresh current schedule
      try {
        const scheduleData = await getStudentSchedule(
          selectedStudentId,
          selectedTermId,
        );
        setCurrentSchedule(scheduleData?.schedule ?? scheduleData ?? null);
      } catch {
        // Ignore schedule refresh error
      }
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

  const isReassignment = Boolean(currentSchedule?.standardTemplateId);

  return (
    <section
      className="space-y-6"
      aria-labelledby="group-assignment-heading"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Student Group Assignment"
        description="Assign or reassign Normal Students to published standard schedule groups for an academic term."
        action={
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing || studentsStatus === "loading"}
            onClick={handleRefresh}
            className="border-[#EADACD] text-[#364B62] hover:bg-[#F4EBE1]/40"
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
      />

      {/* FEEDBACK BANNERS */}
      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-[#2D5A43]/20 bg-[#EAF3ED] p-4 text-sm text-[#2D5A43] shadow-sm"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#2D5A43]" />
          <div>
            <strong className="font-semibold">Assignment Successful</strong>
            <p className="mt-0.5 text-xs text-[#2D5A43]/90">{success}</p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#9B2226]/20 bg-[#FDF2F2] p-4 text-sm text-[#9B2226] shadow-sm"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#9B2226]" />
          <div>
            <strong className="font-semibold">Assignment Error</strong>
            <p className="mt-0.5 text-xs text-[#9B2226]/90">{error}</p>
          </div>
        </div>
      )}

      {/* RESULT CARD */}
      {result && (
        <div className="overflow-hidden rounded-xl border border-[#2D5A43]/30 bg-[#F4F9F6] p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-[#2D5A43]">
            <GraduationCap className="h-5 w-5" />
            <span>Assignment Result Confirmation</span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-white p-3 border border-[#2D5A43]/15">
              <p className="text-xs text-[#52494B]">Assigned Study Group</p>
              <p className="text-lg font-bold text-[#364B62]">
                Group {result.studyGroupNumber ?? selectedTemplate?.studyGroupNumber ?? "—"}
              </p>
            </div>

            <div className="rounded-lg bg-white p-3 border border-[#2D5A43]/15">
              <p className="text-xs text-[#52494B]">Schedule State</p>
              <span className="inline-flex mt-1 items-center rounded-full bg-[#EAF3ED] px-2.5 py-0.5 text-xs font-semibold text-[#2D5A43]">
                {result.state ?? "PROCESSED"}
              </span>
            </div>

            <div className="rounded-lg bg-white p-3 border border-[#2D5A43]/15">
              <p className="text-xs text-[#52494B]">Schedule Version</p>
              <p className="text-lg font-bold text-[#364B62]">
                v{result.version ?? "1"}
              </p>
            </div>

            <div className="rounded-lg bg-white p-3 border border-[#2D5A43]/15">
              <p className="text-xs text-[#52494B]">Student Profile Status</p>
              <span className="inline-flex mt-1 items-center rounded-full bg-[#E1EEFB] px-2.5 py-0.5 text-xs font-semibold text-[#364B62]">
                schedule_assigned
              </span>
            </div>
          </div>
        </div>
      )}

      {/* MAIN ASSIGNMENT CARD */}
      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        {/* CARD HEADER */}
        <div className="border-b border-[#EADACD] bg-[#FDFBF7] px-6 py-4">
          <h2
            id="group-assignment-heading"
            className="flex items-center gap-2 text-base font-semibold text-[#364B62]"
          >
            <UsersRound className="h-5 w-5 text-[#364B62]" aria-hidden="true" />
            Standard Schedule Group Assignment
          </h2>
          <p className="mt-1 text-xs text-[#52494B]">
            Assign or reassign a Normal Student to an officially published study group matching their major and semester.
          </p>
        </div>

        {/* CARD FORM */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* TOP SELECTORS: TERM & STUDENT */}
          <div className="grid gap-6 sm:grid-cols-2">
            {/* Academic Term */}
            <div className="space-y-2">
              <label
                htmlFor="group-term"
                className="text-sm font-medium text-[#1E293B]"
              >
                Academic Term <span className="text-[#9B2226]">*</span>
              </label>

              {termsStatus === "loading" ? (
                <p role="status" className="text-xs text-[#52494B] py-2">
                  Loading academic terms...
                </p>
              ) : termsStatus === "error" ? (
                <p role="alert" className="text-xs text-[#9B2226] py-2">
                  {termsError}
                </p>
              ) : terms.length === 0 ? (
                <p className="text-xs text-[#52494B] py-2">
                  No academic terms available.
                </p>
              ) : (
                <Select
                  value={selectedTermId}
                  onValueChange={handleTermChange}
                >
                  <SelectTrigger
                    id="group-term"
                    className="w-full border-[#EADACD] bg-white hover:border-[#364B62] focus:ring-1 focus:ring-[#364B62]"
                  >
                    <SelectValue>
                      {selectedTerm
                        ? `${selectedTerm.academicYear} · ${selectedTerm.season}${
                            selectedTerm.isCurrent ? " (Current)" : ""
                          }`
                        : "Select an academic term"}
                    </SelectValue>
                  </SelectTrigger>

                  <SelectContent>
                    {terms.map((term) => (
                      <SelectItem
                        key={term._id}
                        value={String(term._id)}
                      >
                        {term.academicYear} · {term.season}
                        {term.isCurrent ? " (Current)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Normal Student Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="studentId"
                  className="text-sm font-medium text-[#1E293B]"
                >
                  Normal Student <span className="text-[#9B2226]">*</span>
                </label>
                {normalStudents.length > 0 && (
                  <span className="text-xs text-[#52494B]">
                    {normalStudents.length} Normal Students
                  </span>
                )}
              </div>

              {studentsStatus === "loading" ? (
                <p role="status" className="text-xs text-[#52494B] py-2">
                  Loading Normal Students...
                </p>
              ) : studentsStatus === "error" ? (
                <p role="alert" className="text-xs text-[#9B2226] py-2">
                  {studentsError}
                </p>
              ) : normalStudents.length === 0 ? (
                <p className="text-xs text-[#52494B] py-2">
                  No Normal Students found.
                </p>
              ) : (
                <div className="space-y-2">
                  {/* Search box to filter students */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#52494B]" />
                    <input
                      type="text"
                      className="w-full rounded-md border border-[#EADACD] bg-[#FDFBF7] py-1.5 pl-8 pr-3 text-xs text-[#1E293B] placeholder-[#52494B]/70 focus:border-[#364B62] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#364B62]"
                      placeholder="Filter student list by name or ID..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                    />
                  </div>

                  <Select
                    value={selectedStudentId}
                    onValueChange={handleStudentChange}
                  >
                    <SelectTrigger
                      id="studentId"
                      className="w-full border-[#EADACD] bg-white hover:border-[#364B62] focus:ring-1 focus:ring-[#364B62]"
                    >
                      <SelectValue>
                        {selectedStudent
                          ? `${selectedStudent.fullName ?? "Student"} (${
                              selectedStudent.studentNumber ?? "—"
                            }) · ${selectedStudent.major ?? "—"} Sem ${
                              selectedStudent.currentSemester ?? "—"
                            }`
                          : "Select a Normal Student"}
                      </SelectValue>
                    </SelectTrigger>

                    <SelectContent className="max-h-64">
                      {filteredStudents.length === 0 ? (
                        <div className="p-3 text-xs text-[#52494B] text-center">
                          No matching Normal Students found for "{studentSearch}".
                        </div>
                      ) : (
                        filteredStudents.map((student) => {
                          const id = String(student.id ?? student._id);
                          return (
                            <SelectItem key={id} value={id}>
                              <span className="font-medium">
                                {student.fullName ?? "Student"}
                              </span>{" "}
                              <span className="text-[#52494B]">
                                ({student.studentNumber ?? "—"})
                              </span>{" "}
                              <span className="text-xs text-[#364B62] font-semibold">
                                · {student.major} S{student.currentSemester}
                              </span>
                            </SelectItem>
                          );
                        })
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          {/* STUDENT SUMMARY BADGE */}
          {selectedStudent && (
            <div className="rounded-xl border border-[#EADACD] bg-[#FDFBF7] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADACD]/60 pb-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-[#364B62]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#364B62]">
                      {selectedStudent.fullName ?? "Normal Student"}
                    </h3>
                    <p className="text-xs text-[#52494B]">
                      ID: <span className="font-mono font-semibold">{selectedStudent.studentNumber ?? "—"}</span> · {selectedStudent.gucEmail ?? "No email"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#EAF3ED] px-2.5 py-0.5 text-xs font-semibold text-[#2D5A43]">
                    NORMAL STUDENT
                  </span>
                  {selectedStudent.academicStanding && (
                    <span className="inline-flex items-center rounded-full bg-[#E1EEFB] px-2.5 py-0.5 text-xs font-semibold text-[#364B62]">
                      Standing: {selectedStudent.academicStanding}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-4 text-xs">
                <div>
                  <span className="text-[#52494B]">Major:</span>
                  <p className="font-semibold text-[#1E293B] mt-0.5">
                    {selectedStudent.major ?? "—"}
                  </p>
                </div>

                <div>
                  <span className="text-[#52494B]">Current Semester:</span>
                  <p className="font-semibold text-[#1E293B] mt-0.5">
                    Semester {selectedStudent.currentSemester ?? "—"}
                  </p>
                </div>

                <div>
                  <span className="text-[#52494B]">Current Schedule:</span>
                  <div className="mt-0.5">
                    {currentScheduleLoading ? (
                      <span className="text-[#52494B]">Checking...</span>
                    ) : currentSchedule?.standardTemplateId ? (
                      <span className="inline-flex items-center rounded-full bg-[#FFF3D7] px-2 py-0.5 text-xs font-semibold text-[#B45309]">
                        Group {currentSchedule.studyGroupNumber ?? "Assigned"} ({currentSchedule.state})
                      </span>
                    ) : (
                      <span className="text-[#52494B] italic">No group assigned yet</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[#52494B]">Target Criteria:</span>
                  <p className="font-semibold text-[#364B62] mt-0.5">
                    {selectedStudent.major} · Semester {selectedStudent.currentSemester}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* PUBLISHED STUDY GROUP SELECTOR */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="templateId"
                className="text-sm font-medium text-[#1E293B]"
              >
                Published Study Group <span className="text-[#9B2226]">*</span>
              </label>

              {selectedStudent && (
                <span className="text-xs text-[#52494B]">
                  {eligibleTemplates.length} matching published{" "}
                  {eligibleTemplates.length === 1 ? "group" : "groups"}
                </span>
              )}
            </div>

            {templatesStatus === "loading" ? (
              <p role="status" className="text-xs text-[#52494B] py-2">
                Loading published study groups...
              </p>
            ) : (
              <Select
                value={selectedTemplateId}
                onValueChange={setSelectedTemplateId}
                disabled={
                  !selectedStudent ||
                  templatesStatus !== "success" ||
                  eligibleTemplates.length === 0
                }
              >
                <SelectTrigger
                  id="templateId"
                  className="w-full border-[#EADACD] bg-white hover:border-[#364B62] focus:ring-1 focus:ring-[#364B62] disabled:bg-[#FDFBF7] disabled:opacity-60"
                >
                  <SelectValue>
                    {selectedTemplateId
                      ? (() => {
                          const template = eligibleTemplates.find(
                            (item) =>
                              String(item._id ?? item.id) === selectedTemplateId,
                          );
                          return template
                            ? `Study Group ${template.studyGroupNumber} · ${template.major} · Semester ${template.semester} (${template.courseAssignments?.length ?? 0} courses)`
                            : "Select a published study group";
                        })()
                      : !selectedStudent
                      ? "Select a Normal Student above first"
                      : eligibleTemplates.length === 0
                      ? "No published matching groups available"
                      : "Select a published study group"}
                  </SelectValue>
                </SelectTrigger>

                <SelectContent>
                  {eligibleTemplates.map((template) => {
                    const id = String(template._id ?? template.id);
                    return (
                      <SelectItem key={id} value={id}>
                        <span className="font-semibold">
                          Study Group {template.studyGroupNumber}
                        </span>{" "}
                        · {template.major} · Semester {template.semester} (
                        {template.courseAssignments?.length ?? 0} courses)
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}

            {templatesStatus === "success" &&
              selectedStudent &&
              eligibleTemplates.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-[#B45309]/30 bg-[#FFF3D7]/60 p-3 text-xs text-[#B45309]">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>
                    No published standard schedule templates found for{" "}
                    <strong>{selectedStudent.major}</strong> Semester{" "}
                    <strong>{selectedStudent.currentSemester}</strong> in the selected term.
                  </span>
                </div>
              )}
          </div>

          {/* GROUP CURRICULUM BREAKDOWN PREVIEW */}
          {selectedTemplate && (
            <div className="rounded-xl border border-[#EADACD] bg-[#FDFBF7] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EADACD]/60 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-[#364B62]" />
                  <h3 className="text-sm font-bold text-[#364B62]">
                    Curriculum & Slots Preview: Study Group {selectedTemplate.studyGroupNumber}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#E1EEFB] px-2.5 py-0.5 text-xs font-semibold text-[#364B62]">
                    {templateCurriculum.length} Courses
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#EAF3ED] px-2.5 py-0.5 text-xs font-semibold text-[#2D5A43]">
                    PUBLISHED TEMPLATE
                  </span>
                </div>
              </div>

              {templateCurriculum.length === 0 ? (
                <p className="text-xs text-[#52494B] italic">
                  This template does not contain course assignments.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {templateCurriculum.map((course, idx) => (
                    <div
                      key={course.courseOfferingId ?? idx}
                      className="rounded-lg border border-[#EADACD] bg-white p-3 space-y-2 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <strong className="text-xs font-bold text-[#364B62]">
                            {course.courseCode}
                          </strong>
                          <p className="text-xs text-[#1E293B]">
                            {course.courseName}
                          </p>
                        </div>
                        {course.creditHours && (
                          <span className="text-[11px] font-medium text-[#52494B]">
                            {course.creditHours} Cr
                          </span>
                        )}
                      </div>

                      {course.slots.length === 0 ? (
                        <p className="text-[11px] text-[#52494B] italic">
                          No slot details available
                        </p>
                      ) : (
                        <ul className="space-y-1 border-t border-[#EADACD]/40 pt-2 text-[11px]">
                          {course.slots.map((slot) => {
                            const isNearCapacity =
                              slot.capacity &&
                              slot.assignedStudentCount >= slot.capacity;

                            return (
                              <li
                                key={slot._id}
                                className="flex items-center justify-between text-[#52494B]"
                              >
                                <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
                                  <Clock className="h-3 w-3 text-[#364B62]" />
                                  {slot.type} (G{slot.groupNumber}): {weekdayLabel(slot.day)}{" "}
                                  {slot.startTime}–{slot.endTime}
                                </span>

                                {slot.capacity !== undefined && (
                                  <span
                                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                                      isNearCapacity
                                        ? "bg-[#FFF3D7] text-[#B45309] font-bold"
                                        : "bg-[#EAF3ED] text-[#2D5A43]"
                                    }`}
                                  >
                                    {slot.assignedStudentCount ?? 0}/{slot.capacity}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ACTION BUTTON & SUBMIT BAR */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EADACD] pt-5">
            <div className="text-xs text-[#52494B]">
              {!selectedStudentId ? (
                <span>Step 1: Choose a Normal Student to proceed.</span>
              ) : !selectedTemplateId ? (
                <span>Step 2: Choose an eligible study group for assignment.</span>
              ) : isReassignment ? (
                <span className="text-[#B45309] font-medium">
                  Warning: Reassigning will replace the student's current schedule and transfer slot reservations atomically.
                </span>
              ) : (
                <span className="text-[#2D5A43] font-medium">
                  Ready to assign student to Study Group {selectedTemplate?.studyGroupNumber}.
                </span>
              )}
            </div>

            <Button
              type="submit"
              disabled={
                saving ||
                !selectedStudentId ||
                !selectedTermId ||
                !selectedTemplateId
              }
              className="group-assignment-submit bg-[#364B62] text-white hover:bg-[#27384A] px-6 py-2.5 rounded-lg font-medium shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Processing Assignment...
                </>
              ) : isReassignment ? (
                "Reassign Student Group"
              ) : (
                "Assign Student Group"
              )}
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
