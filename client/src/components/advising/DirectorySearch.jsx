import { Search } from "lucide-react";

export default function DirectorySearch({
  state,
  dispatch,
  id,
  placeholder = "Search by student ID, full name, or GUC email...",
  ariaLabel = "Search students",
  maxLength = 200,
  submitAction,
}) {
  return (
    <form
      role="search"
      className="guc-directory-search-form"
      onSubmit={(event) => {
        event.preventDefault();
        dispatch({ type: "searchApplied" });
      }}
    >
      <div className="guc-directory-search-wrap">
        <Search size={18} aria-hidden="true" />

        <input
          id={`${id}-search`}
          type="search"
          aria-label={ariaLabel}
          maxLength={maxLength}
          placeholder={placeholder}
          value={state.searchInput ?? ""}
          onChange={(event) =>
            dispatch({
              type: "searchEdited",
              value: event.target.value,
            })
          }
        />
      </div>
      {submitAction}
    </form>
  );
}