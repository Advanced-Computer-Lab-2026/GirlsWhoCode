
import { useEffect, useId, useRef, useState } from "react";
import {
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";

import { toSentenceCase } from "../../features/advising-directory/presentation.js";
import {
  toAdvisorView,
  fromAdvisorView,
} from "../../features/advising-directory/advisorView.js";

const defaultFilterFields = [
  ["advisorView", "Advisor", "All advising students"],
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
      name === "advisorView"
        ? toAdvisorView(criteria)
        : (criteria[name] ?? ""),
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
  onOpen,
  loading = false,
  error = false,
  onRetry,
}) {
  const filterFields = fields;
  const generatedId = useId();
  const filterId = id ?? generatedId;

  const [open, setOpen] = useState(false);
  const filtersRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      if (
        filtersRef.current &&
        !filtersRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const [draftFilters, setDraftFilters] = useState(() =>
    getFilterValues(state.criteria, filterFields)
  );

  function handleToggle() {
    if (!open) {
      onOpen?.();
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
  // Apply all filters together.
  // Only the Advisor Directory uses advisorView.
  const { advisorView, ...otherFilters } = draftFilters;

  const filters = filterFields.some(
    ([name]) => name === "advisorView"
  )
    ? {
        ...otherFilters,
        ...fromAdvisorView(advisorView),
      }
    : otherFilters;

  dispatch({
    type: "filtersApplied",
    filters,
  });

  setOpen(false);
}


  function handleClearFilters() {
    setDraftFilters(
      getFilterValues({}, filterFields)
    );

    dispatch({ type: "criteriaCleared" });

    setOpen(false);
  }

  return (
    <div
      ref={filtersRef}
      className="guc-directory-filters-container"
    >
      <button
        type="button"
        className={`guc-directory-filters-button ${
          open ? "guc-directory-filters-button--open" : ""
        }`}
        aria-expanded={open}
        aria-controls={`${filterId}-filters`}
        onClick={handleToggle}
        onPointerEnter={onOpen}
        onFocus={onOpen}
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

          {loading && (
            <p className="acl-filter-loading" role="status">
              Loading filter choices…
            </p>
          )}

          {error && (
            <p className="acl-filter-error" role="alert">
              Filter choices are unavailable.{" "}
              <button type="button" onClick={onRetry}>
                Retry
              </button>
            </p>
          )}

          <div className="guc-directory-filter-fields">
            {filterFields.map(
              ([name, label, defaultLabel]) => {
                const rawChoices =
                  name === "advisorView"
                    ? (options.advisorId ?? []).map((choice) => ({
                        value: `advisor:${choice.value}`,
                        label: choice.label,
                      }))
                    : options[name];

                const choices =
                  name === "advisorView"
                    ? [
                        {
                          value: "mine",
                          label: "My assigned students",
                        },
                        ...rawChoices.sort((a, b) =>
                          a.label.localeCompare(
                            b.label,
                            undefined,
                            { numeric: true }
                          )
                        ),
                      ]
                    : rawChoices;

                const selected = draftFilters[name] ?? "";

                const missingSelection =
                  selected !== "" &&
                  selected !== undefined &&
                  !choices?.some(
                    (choice) => String(choice.value) === String(selected)
                  );

                return (
                  <div
                    key={name}
                    className="guc-directory-filter-row"
                  >
                    <label htmlFor={`${filterId}-${name}`}>
                      {label}
                    </label>

                    <select
                      id={`${filterId}-${name}`}
                      value={selected}
                      disabled={
                        disabled ||
                        (name !== "advisorView" &&
                          !choices &&
                          !selected)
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
                          value={String(choice.value)}
                        >
                          {["advisorView", "major"].includes(name)
                            ? choice.label
                            : toSentenceCase(choice.label)}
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
