import { Info, GraduationCap, CircleX } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip.jsx";
import { SchedulingEmptyState } from '@/features/student-scheduling/SchedulingEmptyState.jsx';

import { useEffect, useState } from "react";
import { ExtraHoursGuidedCreate } from "../extra-hours/ExtraHoursGuidedCreate.jsx";

import {
  getBachelorProjectOptions,
  assignBachelorProject,
} from "../../api/bachelorProjects.js";

import { BachelorProjectTermSelector } from
  "./BachelorProjectTermSelector.jsx";
import { SkeletonEligibility, SkeletonCourseCounters, SkeletonLine, SkeletonRows } from "../student-scheduling/SchedulingContentSkeleton.jsx";

const offeringId = (offering) =>
  String(offering._id ?? offering.id ?? "");

export function BachelorProjectAssignmentForm({ studentId, useSharedTermSelector = false, embedded = false, unified = false, initialTermId = "", onChanged, onExtraHoursSubmitted, projectAssigned = false, onOptions, sharedSelection = [] }) {
  const [requestPrefill, setRequestPrefill] = useState(null);


  const [data, setData] = useState(null);
  const [termId, setTermId] = useState(initialTermId);
  const [selectedCourses, setSelectedCourses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedTermId = embedded ? initialTermId : termId;

  useEffect(() => {
    if (!studentId) {
      setData(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    setLoading(true);
    setData(null);
    setError("");

    getBachelorProjectOptions(
      studentId,
      selectedTermId || undefined,
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.error?.message ??
              "Unable to load Bachelor Project options.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [studentId, selectedTermId]);

  useEffect(() => { if (unified) onOptions?.(data); }, [unified, onOptions, data]);
  const additionalOfferings = data?.additionalOfferings ?? [];

  const selectedOfferings = additionalOfferings.filter(
    (offering) => selectedCourses.includes(offeringId(offering)),
  );

  const coreCount = selectedOfferings.filter(
    (offering) => offering.courseType === "CORE",
  ).length;

  const humanitiesCount = selectedOfferings.filter(
    (offering) =>
      ["HUMA", "HUMANITIES"].includes(offering.courseType),
  ).length;

  const validCounts =
    selectedCourses.length <= 4 &&
    selectedCourses.length === selectedOfferings.length &&
    coreCount <= 2 &&
    humanitiesCount <= 2 &&
    coreCount + humanitiesCount === selectedCourses.length;

  const totalExtraHours = selectedOfferings.reduce(
    (total, offering) =>
      total + Number(offering.creditHours ?? 0),
    0,
  );

  // Resolve the existing project offering internally,
  // without displaying an offering dropdown.
  const projectOfferings = data?.projectOfferings ?? [];

  const projectOfferingId =
    projectOfferings.length === 1
      ? offeringId(projectOfferings[0])
      : "";

  function toggleCourse(offering) {
    const id = offeringId(offering);

    setError("");

    setSelectedCourses((current) => {
      if (current.includes(id)) {
        return current.filter((value) => value !== id);
      }

      const next = [...current, id];

      const selected = additionalOfferings.filter((item) =>
        next.includes(offeringId(item)),
      );

      const cores = selected.filter(
        (item) => item.courseType === "CORE",
      ).length;

      const humanities = selected.filter(
        (item) =>
          ["HUMA", "HUMANITIES"].includes(item.courseType),
      ).length;

      if (
        next.length > 4 ||
        cores > 2 ||
        humanities > 2 ||
        cores + humanities !== next.length
      ) {
        return current;
      }

      return next;
    });
  }

  function openExtraHoursRequest() {
    setError("");

    if (!studentId || !selectedTermId || !data?.eligible) {
      setError("Select an eligible student and term.");
      return;
    }

    if (!validCounts || selectedOfferings.length === 0) {
      setError("Select valid additional courses first.");
      return;
    }

    setRequestPrefill({
      studentId: String(studentId),
      termId: String(selectedTermId),
      courses: selectedOfferings.map((offering) => ({
        offeringId: offeringId(offering),
        courseCode: offering.courseCode,
        name: offering.name,
        creditHours: offering.creditHours,
        courseCategory: offering.courseCategory,
        pricePerHourPiasters: offering.costPerHour == null ? null : Math.round(offering.costPerHour * 100),
      })),
    });
  }

  function handleExtraHoursSubmitted() {
    setRequestPrefill(null);
    setSelectedCourses([]);
    onChanged?.();
    onExtraHoursSubmitted?.();
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!data?.eligible) {
      setError("Student is not eligible for Bachelor Project.");
      return;
    }

    if (!selectedTermId) {
      setError("Please select Winter or Spring.");
      return;
    }

    if (!validCounts) {
      setError(
        "Maximum 2 Core and 2 Humanities courses are allowed.",
      );
      return;
    }

    setSaving(true);

    try {
      // Additional courses are NOT submitted here.
      // They are requested through the extra-hours panel.
      const payload = {
        termId: selectedTermId,
        assignedSlotIds: [],
        additionalCourseOfferingIds: [],
      };

      if (projectOfferingId) {
        payload.projectOfferingId = projectOfferingId;
      }

      const result = await assignBachelorProject(
        studentId,
        payload,
      );

      onChanged?.();
      setSuccess(
        result.message ??
          "Bachelor Project assigned successfully.",
      );
    } catch (err) {
      setError(
        err.response?.data?.error?.message ??
          "Unable to assign Bachelor Project.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!studentId) {
    return <p>Please select a student first.</p>;
  }

  if (loading && !data && unified) return <div className="mai-bachelor-context" aria-busy="true"><SkeletonLine width="65%" height={20}/><SkeletonLine width="40%" height={14}/></div>;

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <SkeletonEligibility />
        <section className="space-y-4">
          <SkeletonLine width={195} height={22} />
          <SkeletonCourseCounters />
          <SkeletonLine width="min(460px, 90%)" height={14} />
          <SkeletonRows count={3} />
          <SkeletonLine width={195} height={42} />
        </section>
      </div>
    );
  }

  if (!data) {
    return (
      <p role="alert" className="text-red-600">
        {error || "No data available."}
      </p>
    );
  }

  if (unified) {
    const assigned = projectAssigned || Boolean(success);
    return <section className="mai-bachelor-context" aria-label="Bachelor Project">
      <div className="mai-bachelor-heading">
        <GraduationCap size={24} aria-hidden="true" />
        <div className="mai-bachelor-identity">
          <strong>Bachelor Project</strong>
          <span>{assigned ? 'Included in draft' : data.eligible ? 'Eligible · Not assigned' : 'Not eligible'}</span>
        </div>
        {!data.eligible ? (
          <TooltipProvider delay={150}>
            <Tooltip>
              <TooltipTrigger type="button" className="mai-bachelor-link">
                <Info size={16} aria-hidden="true" /> View reason
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end" sideOffset={8} className="bachelor-eligibility-tooltip mai-bachelor-reason-tooltip">
                <div className="mai-bachelor-reason-body">
                  <strong>Eligibility not satisfied</strong>
                  {[
                    ['Required courses', data.missingOtherCourses],
                    ['English & RPW', data.missingEnglishCourses],
                  ].map(([label, courses]) => courses?.length > 0 && (
                    <div key={label} className="mai-bachelor-reason-group">
                      <CircleX size={15} aria-hidden="true" />
                      <div className="mai-bachelor-reason-detail">
                        <strong>{label}</strong>
                        <span>{courses.length} {courses.length === 1 ? 'course' : 'courses'} remaining</span>
                        <p>{courses.join(', ')}</p>
                      </div>
                    </div>
                  ))}
                  {!data.missingOtherCourses?.length && !data.missingEnglishCourses?.length && (
                    <p>{data.eligibilityReason || 'Eligibility requirements not met.'}</p>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : <>
          {!assigned && <button type="button" className="mai-bachelor-action" disabled={saving || !selectedTermId || !validCounts} onClick={handleSubmit}>{saving ? 'Assigning…' : 'Include project'}</button>}
        </>}
      </div>
      {assigned && <div className="mai-bachelor-options">
        {data.allowance ? <>
          <div className="mai-bachelor-counts">{[['Total', data.allowance.total + sharedSelection.length, 4], ['Core', data.allowance.core + sharedSelection.filter(c => c.courseType === 'CORE').length, 2], ['Humanities', data.allowance.humanities + sharedSelection.filter(c => c.courseType === 'HUMA').length, 2]].map(([label,count,max]) => <div key={label}><span>{label}</span><strong>{count}/{max}</strong><progress value={count} max={max} aria-label={label}/></div>)}</div>
          <p className="mai-bachelor-note">Mandatory courses and existing requests reserve places. Select additional courses in the Non-mandatory tab.</p>
          {!data.allowance.valid && <p role="alert">{data.allowance.errors?.join(' ')}</p>}
        </> : <p role="alert">Shared allowance unavailable. Refresh before requesting courses.</p>}
      </div>}
      {error && <p role="alert" className="mai-bachelor-note">{error}</p>}
      {success && <p role="status" className="mai-bachelor-note">{success}</p>}
      {requestPrefill && <ExtraHoursGuidedCreate open onOpenChange={open => { if (!open) setRequestPrefill(null); }} initialStudentId={requestPrefill.studentId} initialTermId={requestPrefill.termId} bachelorCourses={requestPrefill.courses} onBachelorSubmitted={handleExtraHoursSubmitted}/>}
    </section>;
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        {unified ? (!data.eligible ? (
          <div className="bachelor-eligibility-empty">
            <div className="bachelor-eligibility-icon" aria-hidden="true">
              <GraduationCap size={32} strokeWidth={1.5} />
            </div>
            <h3>Bachelor Project unavailable</h3>
            <p>This student is not currently eligible for project assignment.</p>
            <TooltipProvider delay={150}>
              <Tooltip>
                <TooltipTrigger type="button" className="bachelor-eligibility-trigger">
                  <Info size={15} aria-hidden="true" />
                  <span>Why not eligible?</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={10} className="bachelor-eligibility-tooltip">
                  <div className="bachelor-eligibility-tooltip-body">
                    <strong>Eligibility requirements</strong>
                    {data.eligibilityReason && <p>{data.eligibilityReason}</p>}
                    {data.missingEnglishCourses?.length > 0 && (
                      <p><strong>Missing English / RPW courses</strong>{data.missingEnglishCourses.join(", ")}</p>
                    )}
                    {data.missingOtherCourses?.length > 0 && (
                      <p><strong>Missing required courses</strong>{data.missingOtherCourses.join(", ")}</p>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        ) : (<div className="unified-row"><input type="checkbox" checked={Boolean(success)} disabled={!data.eligible || saving || loading || !selectedTermId || !validCounts || Boolean(success)} onChange={handleSubmit} aria-label="Bachelor Project" /> <div className="flex-1"><strong>Bachelor Project</strong><p>{data.eligible ? 'Eligible' : 'Not eligible'}</p></div></div>)) : (<section className="space-y-2">
          <h2 className="text-xl font-semibold">
            Bachelor Project Assignment
          </h2>

          <p>
            Eligibility:{" "}
            <strong>
              {data.eligible ? "Eligible" : "Not Eligible"}
            </strong>
          </p>

          {data.eligibilityReason && (
            <p>{data.eligibilityReason}</p>
          )}

          {data.missingEnglishCourses?.length > 0 && (
            <p className="text-red-600">
              <strong>Missing English/RPW courses:</strong>{" "}
              {data.missingEnglishCourses.join(", ")}
            </p>
          )}

          {data.missingOtherCourses?.length > 0 && (
            <p className="text-red-600">
              <strong>Missing required courses:</strong>{" "}
              {data.missingOtherCourses.join(", ")}
            </p>
          )}
        </section>)}
        {!embedded && (<BachelorProjectTermSelector
          useSharedSelector={useSharedTermSelector}
          terms={data.terms ?? []}
          termId={termId}
          onChange={(value) => {
            setTermId(value);
            setSelectedCourses([]);
            setSuccess("");
            setError("");
          }}
        />)}

        {data.eligible && selectedTermId && (
          <section className="space-y-4">
            <h3 className="text-lg font-semibold">
              Additional Courses
            </h3>

            {additionalOfferings.length === 0 ? (
              <SchedulingEmptyState kind="optional" title="No optional courses available">
                There are no eligible Core or Humanities courses to add for this term.
              </SchedulingEmptyState>
            ) : (
              <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-2xl font-bold">
                        {selectedCourses.length}/4
                      </p>
                      <p className="text-sm">Total</p>
                    </div>

                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-2xl font-bold">
                        {coreCount}/2
                      </p>
                      <p className="text-sm">Core</p>
                    </div>

                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-2xl font-bold">
                        {humanitiesCount}/2
                      </p>
                      <p className="text-sm">Humanities</p>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600">
                    Select up to 2 Core and 2 Humanities courses.
                    Additional courses require a separate Extra Hours
                    Request, coordinator approval and payment.
                  </p>

                  <div className="space-y-2">
                    {additionalOfferings.map((offering) => {
                      const id = offeringId(offering);
                      const checked = selectedCourses.includes(id);
                      const restriction = !checked && (offering.courseType === 'CORE' && coreCount >= 2 ? 'You cannot add more than 2 core courses.' : ['HUMA','HUMANITIES'].includes(offering.courseType) && humanitiesCount >= 2 ? 'You cannot add more than 2 humanities courses.' : selectedCourses.length >= 4 ? 'You cannot add more than 4 additional courses.' : '');

                      return (
                        <label
                          key={id}
                          className={unified ? "unified-row" : "flex items-center gap-3 rounded border p-3"}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCourse(offering)}
                            disabled={saving || Boolean(unified && restriction)}
                          />

                          <span>
                            <strong>{offering.courseCode}</strong>
                            {" — "}
                            {offering.name}
                            {" ("}
                            {offering.courseType === "CORE"
                              ? "Core"
                              : "Humanities"}
                            {", "}
                            {offering.creditHours} credit hours
                            {")"}
                          </span>
                          {unified && restriction && <span className="unified-tip" tabIndex={0}><Info size={16}/><span role="tooltip">{restriction}</span></span>}
                        </label>
                      );
                    })}
                  </div>

                  {!validCounts && (
                    <p role="alert" className="text-red-600">
                      Maximum 2 Core and 2 Humanities courses.
                    </p>
                  )}

                  {/* Clickable Extra Hours summary */}
                  <button
                    type="button"
                    onClick={openExtraHoursRequest}
                    disabled={
                      saving ||
                      loading ||
                      !validCounts ||
                      selectedCourses.length === 0
                    }
                    className="
                      w-full max-w-sm rounded-xl border
                      border-blue-200 bg-blue-50 p-4
                      text-left transition
                      hover:border-blue-400 hover:bg-blue-100
                      disabled:cursor-not-allowed
                      disabled:opacity-50
                    "
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-blue-900">
                        Extra Hours Request
                      </span>
                      <span className="text-blue-700">→</span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-blue-900">
                        {totalExtraHours}
                      </span>
                      <span className="text-sm text-blue-700">
                        credit hours
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-blue-700">
                      {selectedCourses.length} courses selected
                    </p>

                    <p className="mt-3 text-sm font-medium text-blue-800">
                      Open pre-filled Extra Hours Request →
                    </p>
                  </button>
            </>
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

      {(!unified || data.eligible) && <button
        type="submit"
        disabled={
          saving ||
          loading ||
          !data.eligible ||
          !selectedTermId ||
          !validCounts ||
          Boolean(success)
        }
        className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
      >
        {saving ? "Assigning..." : "Add Bachelor Project"}
      </button>}
    </form>
    {requestPrefill && (
      <ExtraHoursGuidedCreate
        open
        onOpenChange={(open) => { if (!open) setRequestPrefill(null); }}
        initialStudentId={requestPrefill.studentId}
        initialTermId={requestPrefill.termId}
        bachelorCourses={requestPrefill.courses}
        onBachelorSubmitted={handleExtraHoursSubmitted}
      />
    )}
    </>
  );
}
