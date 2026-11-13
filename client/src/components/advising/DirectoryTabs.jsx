export default function DirectoryTabs({ views, selectedId, onSelect, label, variant }) {
  const academic = variant === "academic";
  return (
    <div className={academic
      ? "flex flex-wrap gap-1 border-b border-border sm:gap-2"
      : "guc-directory-tabs acl-request-tabs"} role="group" aria-label={label}>
      {views.map(({ id, label: title, icon: Icon, count, countTone }) => {
        const selected = selectedId === id;
        return (
          <button
            key={id}
            type="button"
            className={academic
              ? `-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                selected ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              }`
              : `guc-directory-tab${selected ? " guc-directory-tab--active" : ""}`}
            aria-pressed={selected}
            onClick={() => onSelect(id)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span>{title}</span>
            {academic && Boolean(count) ? (
              <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                countTone === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : countTone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-foreground"
              }`}>
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
