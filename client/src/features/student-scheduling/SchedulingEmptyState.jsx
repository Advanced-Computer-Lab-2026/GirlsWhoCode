const badges = {
  mandatory: (
    <>
      <rect x="40" y="36" width="19" height="17" rx="3" />
      <path d="M40 42h19m-14-9v6m9-6v6m-9 8h1m4 0h1m4 0h1" />
    </>
  ),
  eligible: <><circle cx="48" cy="44" r="9" /><path d="m55 51 6 6" /></>,
  optional: <><circle cx="49" cy="45" r="10" /><path d="M44 45h10m-5-5v10" /></>,
};

export function SchedulingEmptyState({ kind, title, children }) {
  return (
    <div className="scheduling-empty-state">
      <div className="scheduling-empty-state__icon" aria-hidden="true">
        <svg viewBox="0 0 64 64">
          <path d="M32 18c-6-5-17-6-25-2v28c8-4 19-3 25 2 6-5 17-6 25-2V16c-8-4-19-3-25 2v28" />
          <path className="scheduling-empty-state__page" d="M32 18q11-7 22-4v28q-11-1-22 4z" />
          <g className="scheduling-empty-state__badge">{badges[kind]}</g>
        </svg>
      </div>
      <h4 className="scheduling-empty-state__title">{title}</h4>
      <p className="scheduling-empty-state__description">{children}</p>
    </div>
  );
}
