import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '../components/ui/button.jsx';

import {
  useStaffSlotChangeRequests,
} from '../features/slot-change-requests/useStaffSlotChangeRequests.js';

import {
  StaffSlotChangeRequestsTable,
} from '../features/slot-change-requests/StaffSlotChangeRequestsTable.jsx';

import {
  StaffSlotChangeRequestFilters,
} from '../features/slot-change-requests/StaffSlotChangeRequestFilters.jsx';

import {
  StaffSlotChangeRequestDetails,
} from '../features/slot-change-requests/StaffSlotChangeRequestDetails.jsx';

export default function StaffSlotChangeRequestsPage({ role }) {
  const [searchInput, setSearchInput] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(null);

  const {
    status,
    data,
    meta,
    error,
    page,
    search,
    filters,
    filterError,
    options,
    setFilter,
    clearFilters,
    setPage,
    refresh,
  } = useStaffSlotChangeRequests(role, searchInput);

  const loading = status === 'loading';
  const hasFilters = Object.values(filters).some(Boolean);

  function clearSearch() {
    setSearchInput('');
  }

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
        role="search"
        aria-label="Search slot-change requests"
        className="space-y-3 rounded-xl border border-border bg-card p-4"
      >
        <label
          htmlFor="slot-change-search"
          className="text-sm font-medium"
        >
          Search by student ID, student name, or course code
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <input
            id="slot-change-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            maxLength={100}
            placeholder="For example: 64-20005, Tarek, or CSEN501"
            aria-describedby="slot-change-search-help"
            className="h-9 min-w-0 flex-1 basis-64 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />

          <Button
            type="button"
            variant="outline"
            onClick={clearSearch}
            disabled={!searchInput && !search}
          >
            Clear
          </Button>
        </div>

        <p
          id="slot-change-search-help"
          className="text-sm text-muted-foreground"
        >
          Results update automatically as you type.
          Capitalization does not matter.
        </p>
      </section>

      <StaffSlotChangeRequestFilters
        filters={filters}
        filterError={filterError}
        options={options}
        onChange={setFilter}
        onClear={clearFilters}
        onRetry={refresh}
      />

      <section
        aria-label="Slot-change request results"
        hidden={Boolean(filterError)}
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
                {search && <> · Search: “{search}”</>}
              </p>
            </div>

            {data.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                {search || hasFilters
                  ? 'No requests match your search and filters. Change or clear them to see more results.'
                  : role === 'advisor'
                    ? 'Your assigned advising students have no slot-change requests.'
                    : 'No advising-student slot-change requests have been submitted.'}
              </p>
            ) : (
             <StaffSlotChangeRequestsTable
                requests={data}
                onViewDetails={setSelectedRequestId}
              />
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
              {selectedRequestId && (
        <StaffSlotChangeRequestDetails
          key={selectedRequestId}
          requestId={selectedRequestId}
          onChanged={refresh}
          onClose={() => setSelectedRequestId(null)}
        />
      )}
    </main>
  );
}