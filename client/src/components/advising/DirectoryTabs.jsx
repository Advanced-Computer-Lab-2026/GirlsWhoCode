export default function DirectoryTabs({ views, selectedId, onSelect, label }) {
  return (
    <div className="guc-directory-tabs acl-request-tabs" role="group" aria-label={label}>
      {views.map(({ id, label: title, icon: Icon }) => {
        const selected = selectedId === id;
        return (
          <button
            key={id}
            type="button"
            className={`guc-directory-tab${selected ? " guc-directory-tab--active" : ""}`}
            aria-pressed={selected}
            onClick={() => onSelect(id)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span>{title}</span>
          </button>
        );
      })}
    </div>
  );
}
