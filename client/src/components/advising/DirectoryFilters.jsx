import { useId, useState } from "react";
import {
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";

import { toSentenceCase } from "../../features/advising-directory/presentation.js";

const defaultFilterFields = [
  ["advisorId", "Advisor", "All Advisors"],
  ["major", "Major", "All Majors"],
  ["advisingReason", "Advising Reason", "All Reasons"],
  ["workflowStatus", "Schedule Status", "All Statuses"],
  ["pendingRequestType", "Pending Request Type", "All Types"],
];

function getFilterValues(
  criteria = {},
  filterFields = defaultFilterFields
) {
  return Object.fromEntries(
    filterFields.map(([name]) => [
      name,
      criteria[name] ?? "",
    ])
  );
}

export default function DirectoryFilters({
  state,
  dispatch,
  options = {},
  id,
  fields = defaultFilterFields,
  disabled = false,
}) {
  const filterFields = fields;
  const generatedId = useId();
  const filterId = id ?? generatedId;

  const [open, setOpen] = useState(false);

  const [draftFilters, setDraftFilters] = useState(() =>
    getFilterValues(state.criteria, filterFields)
  );

  function handleToggle() {
    if (!open) {
      setDraftFilters(
        getFilterValues(state.criteria, filterFields)
      );
    }

    setOpen((current) => !current);
  }

  function handleFilterChange(name, value) {
    setDraftFilters((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handleApplyFilters() {
    filterFields.forEach(([name]) => {
      const nextValue = draftFilters[name] ?? "";
      const currentValue = state.criteria[name] ?? "";

      if (nextValue !== currentValue) {
        dispatch({
          type: "filterChanged",
          name,
          value: nextValue,
        });
      }
    });

    setOpen(false);
  }

  function handleClearFilters() {
    setDraftFilters(
      getFilterValues({}, filterFields)
    );

    dispatch({
      type: "criteriaCleared",
    });

    setOpen(false);
  }

  return (
    <div className="guc-directory-filters-container">
      <button
        type="button"
        className={`guc-directory-filters-button ${
          open ? "guc-directory-filters-button--open" : ""
        }`}
        aria-expanded={open}
        aria-controls={`${filterId}-filters`}
        onClick={handleToggle}
      >
        <SlidersHorizontal
          size={19}
          strokeWidth={2.2}
          aria-hidden="true"
        />

        <span>Filters</span>

        <ChevronDown
          size={18}
          strokeWidth={2.2}
          className={
            open
              ? "guc-directory-filters-chevron--open"
              : ""
          }
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={`${filterId}-filters`}
          className="guc-directory-filters-popover"
        >
          <span
            className="guc-directory-filters-pointer"
            aria-hidden="true"
          />

          <div className="guc-directory-filter-fields">
            {filterFields.map(
              ([name, label, defaultLabel]) => {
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

                const selected =
                  draftFilters[name] ?? "";

                const missingSelection =
                  selected &&
                  !choices?.some(
                    (choice) => choice.value === selected
                  );

                return (
                  <div
                    key={name}
                    className="guc-directory-filter-row"
                  >
                    <label
                      htmlFor={`${filterId}-${name}`}
                    >
                      {label}
                    </label>

                    <select
                      id={`${filterId}-${name}`}
                      value={selected}
                      disabled={
                        disabled ||
                        (!choices && !selected)
                      }
                      onChange={(event) =>
                        handleFilterChange(
                          name,
                          event.target.value
                        )
                      }
                    >
                      <option value="">
                        {defaultLabel}
                      </option>

                      {missingSelection && (
                        <option value={selected}>
                          {toSentenceCase(selected)}{" "}
                          (unavailable)
                        </option>
                      )}

                      {choices?.map((choice) => (
                        <option
                          key={choice.value}
                          value={choice.value}
                        >
                          {["advisorId", "major"].includes(
                            name
                          )
                            ? choice.label
                            : toSentenceCase(
                                choice.label
                              )}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }
            )}
          </div>

          <div className="guc-directory-filters-footer">
            <button
              type="button"
              className="guc-directory-clear-filters"
              onClick={handleClearFilters}
            >
              Clear Filters
            </button>

            <button
              type="button"
              className="guc-directory-apply-filters"
              onClick={handleApplyFilters}
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}