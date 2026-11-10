import { Search } from "lucide-react";

export default function DirectorySearch({
  state,
  dispatch,
  id,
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
          aria-label="Search students"
          maxLength={200}
          placeholder="Search by student ID, full name, or GUC email..."
          value={state.searchInput ?? ""}
          onChange={(event) =>
            dispatch({
              type: "searchEdited",
              value: event.target.value,
            })
          }
        />
      </div>
    </form>
  );
}