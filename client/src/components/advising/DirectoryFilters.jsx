import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useMatch } from "react-router-dom";
import AdminDatePicker from "../shared/AdminDatePicker.jsx";
import { SlidersHorizontal, ChevronDown } from "lucide-react";

import SearchableDropdown from "@/components/shared/SearchableDropdown";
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

const DATE_FIELDS = ["dateFrom", "dateTo"];

function localToday() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

function isValidDate(value, restrictDateRange) {
  if (!value) return true;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const minimumDate = "2020-01-01";
  const now = new Date();

  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);

  const calendarDateIsValid =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;

  return (
    calendarDateIsValid &&
    (!restrictDateRange || (value >= minimumDate && value <= today))
  );
}

function getFilterValues(criteria = {}, filterFields = defaultFilterFields) {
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
  restrictDateRange = true,
}) {
  const isAdminRoute = Boolean(useMatch("/admin/*"));
  const DateInput = AdminDatePicker;
  const filterFields = fields;
  const generatedId = useId();
  const filterId = id ?? generatedId;

  const [open, setOpen] = useState(false);
  const filtersRef = useRef(null);
  const fieldsRef = useRef(null);
  const dateInputRefs = useRef({});

  const [draftFilters, setDraftFilters] = useState(() =>
    getFilterValues(state.criteria, filterFields)
  );

  const [nativeDateErrors, setNativeDateErrors] = useState({});

  useLayoutEffect(() => {
    const fieldList = fieldsRef.current;
    if (!open || !fieldList) return;

    const preview = fieldList.parentElement;
    const previewRow = fieldList.children[4];

    function updateScrollCue() {
      const remaining =
        fieldList.scrollHeight - fieldList.clientHeight - fieldList.scrollTop;

      preview.toggleAttribute("data-more-filters", remaining > 1);
    }

        function updatePreviewHeight() {
  if (previewRow) {
    const label = previewRow.querySelector("label");
    const labelBounds = (label ?? previewRow).getBoundingClientRect();
    const listTop = fieldList.getBoundingClientRect().top;

    // Show only the top 70% of the next filter's label.
    const previewBottom = labelBounds.top + labelBounds.height * 0.7;
    const previewHeight = previewBottom - listTop + fieldList.scrollTop;

    fieldList.style.setProperty(
      "--filter-preview-height",
      `${Math.ceil(previewHeight)}px`
    );
  }

  updateScrollCue();
}
    updatePreviewHeight();

    const observer = new ResizeObserver(updatePreviewHeight);
    observer.observe(fieldList);

    for (const row of fieldList.children) {
      observer.observe(row);
    }

    fieldList.addEventListener("scroll", updateScrollCue, { passive: true });

    return () => {
      observer.disconnect();
      fieldList.removeEventListener("scroll", updateScrollCue);
      fieldList.style.removeProperty("--filter-preview-height");
      preview.removeAttribute("data-more-filters");
    };
  }, [open, filterFields.length]);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event) {
      const clickedInsideFilters =
        filtersRef.current?.contains(event.target);

      const clickedInsideDropdown =
        event.target instanceof Element &&
        Boolean(event.target.closest("[data-filter-dropdown-portal]"));

      if (!clickedInsideFilters && !clickedInsideDropdown) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape" && !event.defaultPrevented &&
          !document.querySelector(".admin-date-picker-popup[data-open]")) {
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

  const dateFrom = draftFilters.dateFrom ?? "";
  const dateTo = draftFilters.dateTo ?? "";

  const hasDateFrom = filterFields.some(([name]) => name === "dateFrom");
  const hasDateTo = filterFields.some(([name]) => name === "dateTo");

  const invalidDateFrom =
    hasDateFrom &&
    (Boolean(nativeDateErrors.dateFrom) ||
      !isValidDate(dateFrom, restrictDateRange));

  const invalidDateTo =
    hasDateTo &&
    (Boolean(nativeDateErrors.dateTo) ||
      !isValidDate(dateTo, restrictDateRange));

  const invalidDateRange =
    hasDateFrom &&
    hasDateTo &&
    !invalidDateFrom &&
    !invalidDateTo &&
    Boolean(dateFrom && dateTo) &&
    dateFrom > dateTo;

  const hasDateError = invalidDateFrom || invalidDateTo || invalidDateRange;

  function handleToggle() {
    if (!open) {
      onOpen?.();
      setDraftFilters(getFilterValues(state.criteria, filterFields));
      setNativeDateErrors({});
    }

    setOpen((current) => !current);
  }

  function handleFilterChange(name, value) {
    setDraftFilters((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function validateNativeDate(name, input) {
    if (!input) return;

    const invalid =
      input.validity.badInput ||
      input.validity.typeMismatch ||
      Boolean(input.value && !isValidDate(input.value, restrictDateRange));

    setNativeDateErrors((current) => {
      if (current[name] === invalid) {
        return current;
      }

      return {
        ...current,
        [name]: invalid,
      };
    });
  }

  function handleDateInput(name, event) {
    const input = event.currentTarget;

    handleFilterChange(name, input.value);
    validateNativeDate(name, input);
  }

  function handleApplyFilters() {
    const nativeErrors = {};

    for (const name of DATE_FIELDS) {
      const input = dateInputRefs.current[name];

      if (!input) continue;

      nativeErrors[name] =
        input.validity.badInput ||
        input.validity.typeMismatch ||
        Boolean(input.value && !isValidDate(input.value, restrictDateRange));
    }

    if (Object.values(nativeErrors).some(Boolean)) {
      setNativeDateErrors(nativeErrors);
      return;
    }

    if (hasDateError) {
      return;
    }

    const { advisorView, ...otherFilters } = draftFilters;

    const filters = filterFields.some(([name]) => name === "advisorView")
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
    setDraftFilters(getFilterValues({}, filterFields));
    setNativeDateErrors({});

    for (const name of DATE_FIELDS) {
      const input = dateInputRefs.current[name];

      if (input) {
        input.value = "";
      }
    }

    dispatch({
      type: "criteriaCleared",
    });

    setOpen(false);
  }

  function getDateError(name) {
    const value = draftFilters[name] ?? "";

    if (nativeDateErrors[name] || !isValidDate(value, restrictDateRange)) {
      return restrictDateRange
        ? "Please enter a valid submission date."
        : "Please enter a valid date.";
    }

    if (name === "dateFrom" && invalidDateRange) {
      return "Start date cannot be after end date.";
    }

    return "";
  }

  return (
    <div ref={filtersRef} className="guc-directory-filters-container">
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
        <SlidersHorizontal size={19} strokeWidth={2.2} aria-hidden="true" />
        <span>Filters</span>
        <ChevronDown
          size={18}
          strokeWidth={2.2}
          className={open ? "guc-directory-filters-chevron--open" : ""}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={`${filterId}-filters`}
          className="guc-directory-filters-popover"
        >
          <span className="guc-directory-filters-pointer" aria-hidden="true" />

          {loading && (
            <div className="acl-filter-loading space-y-2" role="status" aria-busy="true" aria-label="Loading filter choices"><SkeletonLine width="70%" height={28} /><SkeletonLine width="90%" height={28} /></div>
          )}

          {error && (
            <p className="acl-filter-error" role="alert">
              Filter choices are unavailable.{" "}
              <button type="button" onClick={onRetry}>
                Retry
              </button>
            </p>
          )}

          <div className="guc-directory-filter-preview">
            <div ref={fieldsRef} className="guc-directory-filter-fields">
              {filterFields.map(([name, label, defaultLabel]) => {
                const isDateField = DATE_FIELDS.includes(name);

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
                        { value: "mine", label: "My assigned students" },
                        ...rawChoices.sort((a, b) =>
                          a.label.localeCompare(b.label, undefined, {
                            numeric: true,
                          })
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

                const dateError = isDateField ? getDateError(name) : "";
                const errorId = `${filterId}-${name}-error`;

                const dropdownChoices = [
                  ...(missingSelection
                    ? [
                        {
                          value: selected,
                          label: `${toSentenceCase(selected)} (unavailable)`,
                        },
                      ]
                    : []),
                  ...(choices ?? []).map((choice) => ({
                    value: choice.value,
                    label: ["advisorView", "major", "courseCode"].includes(name)
                      ? choice.label
                      : toSentenceCase(choice.label),
                  })),
                ];

                return (
                  <div
                    key={name}
                    className={`guc-directory-filter-row ${
                      dateError ? "guc-directory-filter-row--invalid" : ""
                    }`}
                  >
                    <label htmlFor={`${filterId}-${name}`}>{label}</label>

                    {isDateField ? (
                      <div className="guc-directory-filter-control">
                        <DateInput
                          ref={(element) => {
                            dateInputRefs.current[name] = element;
                          }}
                          id={`${filterId}-${name}`}
                          type="date"
                          value={selected}
                          disabled={disabled}
                          aria-invalid={Boolean(dateError)}
                          aria-describedby={dateError ? errorId : undefined}
                          className={`guc-directory-filter-date ${
                            dateError ? "guc-directory-filter-date--invalid" : ""
                          }`}
                          min={isAdminRoute && restrictDateRange ? "2020-01-01" : undefined}
                          max={isAdminRoute && restrictDateRange ? localToday() : undefined}
                          onInput={(event) => handleDateInput(name, event)}
                          onChange={(event) => handleDateInput(name, event)}
                          onBlur={(event) =>
                            validateNativeDate(name, event.currentTarget)
                          }
                        />

                        {dateError && (
                          <p
                            id={errorId}
                            className="guc-directory-filter-error"
                            role="alert"
                          >
                            {dateError}
                          </p>
                        )}
                      </div>
                    ) : (
                      <SearchableDropdown
                        id={`${filterId}-${name}`}
                        value={selected}
                        options={dropdownChoices}
                        onChange={(value) => handleFilterChange(name, value)}
                        disabled={
                          disabled ||
                          (name !== "advisorView" && !choices && !selected)
                        }
                        placeholder={defaultLabel}
                        searchableThreshold={6}
                      />
                    )}
                  </div>
                );
              })}
            </div>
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
              disabled={disabled || hasDateError}
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}