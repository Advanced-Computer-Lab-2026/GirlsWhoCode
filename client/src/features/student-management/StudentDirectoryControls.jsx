import { useId } from "react";

import DirectorySearch from "@/components/advising/DirectorySearch.jsx";
import DirectoryFilters from "@/components/advising/DirectoryFilters.jsx";
import DirectorySort from "@/components/advising/DirectorySort.jsx";

const fields = [
  ["studentType", "Student type", "All Types"],
  ["major", "Major", "All Majors"],
  ["currentSemester", "Semester", "All Semesters"],
  ["advisorId", "Assigned advisor", "All Advisors"],
  [
    "academicStanding",
    "Academic standing",
    "All Standings",
  ],
  ["workflowStatus", "Workflow status", "All Statuses"],
  ["blockingStep", "Blocking step", "All Steps"],
  ["accountStatus", "Account status", "All Statuses"],
];

export function StudentDirectoryControls({
  criteria,
  options,
  optionsStatus,
  updateCriterion,
  resetFilters,
  retryOptions,
  updateCriteria,
}) {
  const id = useId();

  const state = {
    criteria,
    searchInput: criteria.search,
  };

  function dispatch(action) {
    if (action.type === "searchEdited") {
      updateCriterion("search", action.value);
    }

    if (action.type === "filterChanged") {
      updateCriterion(action.name, action.value);
    }

    if (action.type === "filtersApplied") {
      // URL setters do not queue several functional updates like useState does.
      if (updateCriteria) {
        updateCriteria(action.filters);
        return;
      }
      // updateCriterion uses functional state updates, batched by React.
      for (const [name, value] of Object.entries(action.filters)) {
        if (fields.some(([fieldName]) => fieldName === name)) {
          updateCriterion(name, value);
        }
      }
    }

    if (action.type === "criteriaCleared") {
      resetFilters();
    }
  }

  const filterOptions = {
    studentType: options.studentTypes,
    major: options.majors,
    currentSemester: options.semesters,
    advisorId: options.advisors,
    academicStanding: options.academicStandings,
    workflowStatus: options.workflowStatuses,
    blockingStep: options.blockingSteps,
    accountStatus: options.accountStatuses,
  };

  return (
    <section
      aria-label="Search and filter students"
      className="guc-directory-filter-panel"
    >
      <div className="guc-directory-toolbar">
        <DirectorySearch
          id={id}
          state={state}
          dispatch={dispatch}
        />

        <DirectoryFilters
          id={id}
          state={state}
          dispatch={dispatch}
          options={filterOptions}
          fields={fields}
          disabled={optionsStatus !== "success"}
          loading={optionsStatus === "loading"}
          error={optionsStatus === "error"}
          onRetry={retryOptions}
        />

        <DirectorySort
          value={criteria.sort}
          onChange={(value) => updateCriterion("sort", value)}
        />
      </div>
    </section>
  );
}
