

import { useId } from "react";
import {
  Search,
  Users,
  ClipboardList,
  GraduationCap,
  Filter,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { toSentenceCase } from "./presentation.js";

const filterFields = [
  ["advisorId", "Advisor"],
  ["major", "Major"],
  ["advisingReason", "Advising Reason"],
  ["workflowStatus", "Schedule Status"],
  ["pendingRequestType", "Pending Request Type"],
];

export function AdvisingDirectoryControls({
  state,
  dispatch,
  options = {},
  studentRequestsCount = 0,
  removalRequestsCount = 0,
}) {
  const id = useId();

  const hasFilters = filterFields.some(
    ([name]) => Boolean(state.criteria[name])
  );

  const hasSearch = Boolean(
    state.searchInput || state.criteria.search
  );

  function clearFilters() {
    dispatch({ type: "criteriaCleared" });
  }

  return (
    <div className="guc-directory-controls">
      {/* Tabs */}
      <div className="guc-directory-tabs">
        <button
          type="button"
          className="guc-directory-tab guc-directory-tab--active"
          aria-current="page"
        >
          <Users size={16} />
          <span>My Students</span>
        </button>

        <button
          type="button"
          className="guc-directory-tab"
        >
          <ClipboardList size={16} />
          <span>Student Requests</span>
          {studentRequestsCount > 0 && (
            <span className="guc-directory-tab-count">
              {studentRequestsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="guc-directory-tab"
        >
          <GraduationCap size={17} />
          <span>Course Removal Requests</span>
          {removalRequestsCount > 0 && (
            <span className="guc-directory-tab-count">
              {removalRequestsCount}
            </span>
          )}
        </button>
      </div>

      {/* Filters */}
      <section
        aria-label="Search and filter advising students"
        className="guc-directory-filter-panel"
      >
        <form
          role="search"
          className="guc-directory-search-form"
          onSubmit={(event) => {
            event.preventDefault();
            dispatch({ type: "searchApplied" });
          }}
        >
          <div className="guc-directory-search-wrap">
            <Search size={15} aria-hidden="true" />

            <input
              id={`${id}-search`}
              type="search"
              maxLength={200}
              placeholder="Search by student ID, full name, or GUC email..."
              value={state.searchInput}
              onChange={(event) =>
                dispatch({
                  type: "searchEdited",
                  value: event.target.value,
                })
              }
            />
          </div>
        </form>

        <div className="guc-directory-filter-row">
          {filterFields.map(([name, label]) => {
            const rawChoices = options[name];

            const choices =
              name === "advisorId" && rawChoices
                ? [...rawChoices].sort((a, b) =>
                    a.label.localeCompare(
                      b.label,
                      undefined,
                      { numeric: true }
                    )
                  )
                : rawChoices;

            const selected = state.criteria[name] ?? "";

            const missingSelection =
              selected &&
              !choices?.some(
                (choice) => choice.value === selected
              );

            return (
              <div
                key={name}
                className="guc-directory-filter-field"
              >
                <label htmlFor={`${id}-${name}`}>
                  {label}
                </label>

                <select
                  id={`${id}-${name}`}
                  value={selected}
                  disabled={!choices && !selected}
                  onChange={(event) =>
                    dispatch({
                      type: "filterChanged",
                      name,
                      value: event.target.value,
                    })
                  }
                >
                  <option value="">
                    {name === "advisorId"
                      ? "All Advisors"
                      : name === "major"
                        ? "All Majors"
                        : name === "advisingReason"
                          ? "All Reasons"
                          : name === "workflowStatus"
                            ? "All Statuses"
                            : "All Types"}
                  </option>

                  {missingSelection && (
                    <option value={selected}>
                      {toSentenceCase(selected)} (unavailable)
                    </option>
                  )}

                  {choices?.map((choice) => (
                    <option
                      key={choice.value}
                      value={choice.value}
                    >
                      {["advisorId", "major"].includes(name)
                        ? choice.label
                        : toSentenceCase(choice.label)}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}

          <div className="guc-directory-filter-actions">
            <button
              type="button"
              className="guc-directory-clear-button"
              onClick={clearFilters}
              disabled={!hasFilters && !hasSearch}
            >
              Clear Filters
            </button>

            <Button
              type="button"
              className="guc-directory-apply-button"
              onClick={() =>
                dispatch({ type: "searchApplied" })
              }
            >
              <Filter size={13} />
              Apply Filters
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
