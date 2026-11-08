import { Link } from 'react-router-dom';

import { Button } from '../components/ui/button.jsx';

import {
  useStaffSlotChangeRequests,
} from '../features/slot-change-requests/useStaffSlotChangeRequests.js';

import {
  StaffSlotChangeRequestsTable,
} from '../features/slot-change-requests/StaffSlotChangeRequestsTable.jsx';

export default function StaffSlotChangeRequestsPage({ role }) {
  const {
    status,
    data,
    meta,
    error,
    page,
    setPage,
    refresh,
  } = useStaffSlotChangeRequests(role);

  const loading = status === 'loading';

  return (
    <main className="space-y-6">
      <Link
        to={`/${role}/students`}
        className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Back to students
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Slot-Change Requests
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            {role === 'advisor'
              ? 'Requests from your currently assigned advising students.'
              : 'Requests from all advising students.'}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={refresh}
          disabled={loading}
        >
          {loading ? 'Loading…' : 'Refresh'}
        </Button>
      </div>

      <section
        aria-label="Slot-change request results"
        aria-busy={loading}
        className="rounded-xl border border-border bg-card"
      >
        {loading && (
          <p
            role="status"
            className="p-6 text-sm text-muted-foreground"
          >
            Loading slot-change requests…
          </p>
        )}

        {status === 'error' && (
          <div className="space-y-3 p-6">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>

            <Button
              type="button"
              variant="outline"
              onClick={refresh}
            >
              Try again
            </Button>
          </div>
        )}

        {status === 'success' && (
          <>
            <div className="border-b border-border p-4">
              <h2 className="font-semibold">
                Submitted Requests
              </h2>

              <p role="status" className="text-sm text-muted-foreground">
                {meta.total} request{meta.total === 1 ? '' : 's'}
                {' · '}Newest first
              </p>
            </div>

            {data.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                {role === 'advisor'
                  ? 'Your assigned advising students have no slot-change requests.'
                  : 'No advising-student slot-change requests have been submitted.'}
              </p>
            ) : (
              <StaffSlotChangeRequestsTable requests={data} />
            )}

            <nav
              aria-label="Request list pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4"
            >
              <p className="text-sm text-muted-foreground">
                Page {meta.page} of {Math.max(meta.totalPages, 1)}
              </p>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          </>
        )}
      </section>
    </main>
  );
}