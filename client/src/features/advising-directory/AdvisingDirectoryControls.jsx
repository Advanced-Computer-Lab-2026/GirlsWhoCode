


import { useId, useState } from "react";

import {
  Users,
  ClipboardList,
  GraduationCap,
} from "lucide-react";

import DirectorySearch from "@/components/advising/DirectorySearch.jsx";
import DirectoryFilters from "@/components/advising/DirectoryFilters.jsx";
import DirectorySort from "@/components/advising/DirectorySort.jsx";

export function AdvisingDirectoryControls({
  state,
  dispatch,
  options = {},
  studentRequestsCount = 0,
  removalRequestsCount = 0,
}) {
  const id = useId();

  // Sort state must be inside the component
  const [sortValue, setSortValue] = useState("name-asc");

  return (
    <div className="guc-directory-controls">
      {/* TABS */}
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

      {/* SEARCH, FILTER AND SORT */}
      <section
        aria-label="Search and filter advising students"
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
            options={options}
          />

          <DirectorySort
            value={sortValue}
            onChange={setSortValue}
          />
        </div>
      </section>
    </div>
  );
}
