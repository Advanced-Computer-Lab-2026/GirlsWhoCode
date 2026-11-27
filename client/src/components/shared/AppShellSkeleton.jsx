import { SkeletonLine, SkeletonRows } from './ApprovedSkeletons.jsx';

export default function AppShellSkeleton() {
  return (
    <div
      className="guc-app-layout"
      data-workspace-theme="winter-light"
      data-workspace-variant="storybook"
      role="status"
      aria-busy="true"
      aria-label="Loading workspace"
    >
      <span className="sr-only">Loading workspace</span>

      <aside
        aria-hidden="true"
        className="hidden sm:flex w-16 shrink-0 flex-col items-center gap-8 bg-sidebar p-4"
      >
        <SkeletonLine width={36} height={36} />
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonLine key={i} width={22} height={22} />
        ))}
      </aside>

      <div className="guc-shell-content min-w-0 flex-1">
        <header className="guc-shell-topbar" aria-hidden="true">
          <SkeletonLine width="min(220px, 40%)" height={18} />

          <div className="guc-shell-topbar-actions flex items-center gap-4">
            <SkeletonLine width={22} height={22} />
            <SkeletonLine width={36} height={36}
              style={{ borderRadius: '50%' }} />
            <div className="hidden sm:block space-y-2 w-28">
              <SkeletonLine width="100%" />
              <SkeletonLine width="65%" height={10} />
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden">
          <div className="guc-shell-page w-full p-4 sm:px-6 sm:py-8">
            <div className="space-y-6" aria-hidden="true">
              <SkeletonLine width="min(240px, 65%)" height={28} />

              <div className="rounded-xl border border-border bg-card p-5">
                <SkeletonRows count={5} label="Loading workspace content" />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}