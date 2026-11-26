import { Link } from 'react-router-dom';

export default function DirectoryTabs({ views, selectedId, onSelect, label, variant, renderSuffix }) {
  const academic = variant === "academic";
  const workspace = variant === "workspace";
  const navigation = views.every(view => view.to);
  const Group = navigation ? 'nav' : 'div';

  return (
    <Group
      className={academic
        ? "academic-records-tabs"
        : `guc-directory-tabs acl-request-tabs${workspace ? " guc-directory-tabs--workspace" : ""}`}
      role={navigation ? undefined : "group"}
      aria-label={label}
    >
      {views.map(({ id, label: title, icon: Icon, count, countTone, countLabel, to, state }) => {
        const selected = selectedId === id;
        const className = academic
          ? `academic-records-tab${selected ? " academic-records-tab--active" : ""}`
          : `guc-directory-tab${selected ? " guc-directory-tab--active" : ""}`;
        const content = (
          <>
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span>{title}</span>
            {academic && Boolean(count) ? (
              <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${
                countTone === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : countTone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-foreground"
              }`}>
                {count}
              </span>
            ) : null}
            {!academic && count != null && (
              <span className="guc-directory-tab-count" aria-label={countLabel}>{count}</span>
            )}
          </>
        );

        const tab = to ? (
          <Link key={id} to={to} state={state} className={className} aria-current={selected ? "page" : undefined}>
            {content}
          </Link>
        ) : (
          <button key={id} type="button" className={className} aria-pressed={selected} onClick={() => onSelect(id)}>
            {content}
          </button>
        );
        const suffix = renderSuffix?.(id);
        return suffix ? <div key={id} className="guc-directory-tab-with-suffix">{tab}{suffix}</div> : tab;
      })}
    </Group>
  );
}
