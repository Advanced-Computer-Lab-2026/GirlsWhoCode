import './coordinator-advisor-workspace.css';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { useEffect, useMemo, useState } from 'react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import DirectorySearch from '../components/advising/DirectorySearch.jsx';
import DirectoryFilters from '../components/advising/DirectoryFilters.jsx';
import DirectorySort from '../components/advising/DirectorySort.jsx';
import TableWithoutCheckboxes from '../components/advising/TableWithoutCheckboxes.jsx';
import MatchedTableSkeleton from '../components/shared/MatchedTableSkeleton.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import { getPendingWork } from '../api/pendingWork.js';
import { getStudentDirectoryOptions } from '../api/students.js';
import { notifyStudentWorkflowUpdated } from '../api/studentWorkflowUpdates.js';
import { addAdvisor, removeAdvisor } from '../services/advisorService.js';

const PAGE_SIZE = 10;

const FILTER_FIELDS = [
  ['committeeStatus', 'Committee Status', 'All Statuses'],
  ['workloadStatus', 'Outstanding Requests', 'All Advisors'],
];

const FILTER_OPTIONS = {
  committeeStatus: [
    { value: 'ACTIVE', label: 'Active Advisor' },
    { value: 'INACTIVE', label: 'Inactive Advisor' },
  ],
  workloadStatus: [
    { value: 'PENDING', label: 'Has Pending Requests' },
    { value: 'NONE', label: 'No Pending Requests' },
  ],
};

const SORT_OPTIONS = [
  { value: 'name-asc', label: 'Advisor Name (A–Z)' },
  { value: 'name-desc', label: 'Advisor Name (Z–A)' },
  { value: 'students-desc', label: 'Assigned Students (High–Low)' },
  { value: 'requests-desc', label: 'Outstanding Requests (High–Low)' },
];

const EMPTY_CRITERIA = {
  committeeStatus: '',
  workloadStatus: '',
};

export default function CoordinatorAdvisorManagementPage() {
  const workflowRevision = useStudentWorkflowRevision();

  const [advisorSearch, setAdvisorSearch] = useState('');
  const [criteria, setCriteria] = useState({ ...EMPTY_CRITERIA });
  const [sortBy, setSortBy] = useState('name-asc');
  const [page, setPage] = useState(1);

  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] = useState(true);
  const [advisorsError, setAdvisorsError] = useState('');
  const [groups, setGroups] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  const [processingEmail, setProcessingEmail] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!actionSuccess) return;
    const timer = setTimeout(() => setActionSuccess(''), 5000);
    return () => clearTimeout(timer);
  }, [actionSuccess]);

  useEffect(() => {
    if (!actionError) return;
    const timer = setTimeout(() => setActionError(''), 5000);
    return () => clearTimeout(timer);
  }, [actionError]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setAdvisorsLoading(true);
      setAdvisorsError('');

      try {
        const [dirOptions, pendingResult] = await Promise.all([
          getStudentDirectoryOptions({ signal: controller.signal }),
          getPendingWork({}, { signal: controller.signal }).catch(() => null),
        ]);

        if (controller.signal.aborted) return;

        const advisorList = dirOptions?.data?.advisors ?? dirOptions?.advisors ?? [];
        setAdvisors(advisorList);
        if (pendingResult?.groups) {
          setGroups(pendingResult.groups);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setAdvisorsError(
          err?.response?.data?.error?.message ?? err?.message ?? 'Unable to load advising committee data.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setAdvisorsLoading(false);
        }
      }
    }

    loadData();

    return () => controller.abort();
  }, [retryKey, workflowRevision]);

  async function handleToggleAdvisorStatus(task, item) {
    const email =
      item.gucEmail ||
      `${item.label.toLowerCase().replace(/[^a-z0-9]/g, '.')}@guc.edu.eg`;

    if (processingEmail) return;

    setProcessingEmail(email);
    setActionError('');
    setActionSuccess('');

    try {
      if (task === 'remove') {
        await removeAdvisor(email);
        setAdvisors((current) =>
          current.map((adv) =>
            (adv.gucEmail || adv.value) === (item.gucEmail || item.value)
              ? { ...adv, advisorMembershipActive: false }
              : adv
          )
        );
        setActionSuccess(`${item.label} is now an Inactive Advisor.`);
      } else {
        await addAdvisor(email);
        setAdvisors((current) =>
          current.map((adv) =>
            (adv.gucEmail || adv.value) === (item.gucEmail || item.value)
              ? { ...adv, advisorMembershipActive: true }
              : adv
          )
        );
        setActionSuccess(`${item.label} is now an Active Advisor.`);
      }
      notifyStudentWorkflowUpdated();
    } catch (err) {
      setActionError(
        err?.message ||
          (task === 'remove' ? 'Unable to remove advisor.' : 'Unable to add advisor.')
      );
    } finally {
      setProcessingEmail('');
    }
  }

  const filteredRoster = useMemo(() => {
    const q = advisorSearch.trim().toLowerCase();
    const filtered = advisors.filter((a) => {
      if (q) {
        const name = a.label?.toLowerCase() || '';
        const email = (a.gucEmail || '').toLowerCase();
        if (!name.includes(q) && !email.includes(q)) return false;
      }

      const isActive = a.advisorMembershipActive !== false;
      if (criteria.committeeStatus === 'ACTIVE' && !isActive) return false;
      if (criteria.committeeStatus === 'INACTIVE' && isActive) return false;

      if (criteria.workloadStatus) {
        const advisorStats = groups?.byAdvisor?.find((g) => g.key === a.value);
        const pendingRequests = advisorStats?.pendingRequestCount ?? 0;
        if (criteria.workloadStatus === 'PENDING' && pendingRequests <= 0) return false;
        if (criteria.workloadStatus === 'NONE' && pendingRequests > 0) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const statsA = groups?.byAdvisor?.find((g) => g.key === a.value);
      const statsB = groups?.byAdvisor?.find((g) => g.key === b.value);

      if (sortBy === 'name-desc') {
        return (b.label || '').localeCompare(a.label || '');
      }
      if (sortBy === 'students-desc') {
        const diff = (statsB?.studentCount ?? 0) - (statsA?.studentCount ?? 0);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'requests-desc') {
        const diff = (statsB?.pendingRequestCount ?? 0) - (statsA?.pendingRequestCount ?? 0);
        if (diff !== 0) return diff;
      }
      return (a.label || '').localeCompare(b.label || '');
    });
  }, [advisors, advisorSearch, criteria, groups, sortBy]);

  const totalAdvisors = filteredRoster.length;
  const totalPages = Math.max(1, Math.ceil(totalAdvisors / PAGE_SIZE));
  const paginatedRoster = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRoster.slice(start, start + PAGE_SIZE);
  }, [filteredRoster, page]);

  const hasCriteria = Boolean(
    advisorSearch.trim() || criteria.committeeStatus || criteria.workloadStatus
  );

  function dispatch(action) {
    switch (action.type) {
      case 'searchEdited':
        setAdvisorSearch(action.value);
        setPage(1);
        break;
      case 'searchApplied':
        setPage(1);
        break;
      case 'filtersApplied':
        setCriteria((current) => ({
          ...current,
          ...action.filters,
        }));
        setPage(1);
        break;
      case 'criteriaCleared':
        setAdvisorSearch('');
        setCriteria({ ...EMPTY_CRITERIA });
        setPage(1);
        break;
      default:
        break;
    }
  }

  function handleClearSearch() {
    setAdvisorSearch('');
    setCriteria({ ...EMPTY_CRITERIA });
    setPage(1);
  }

  const advisorColumns = useMemo(
    () => [
      {
        key: 'advisorName',
        label: 'Advisor Name',
        render: (item) => (
          <strong className="font-semibold">{item.label}</strong>
        ),
      },
      {
        key: 'gucEmail',
        label: 'GUC Email',
        render: (item) => {
          const email =
            item.gucEmail ||
            `${item.label.toLowerCase().replace(/[^a-z0-9]/g, '.')}@guc.edu.eg`;
          return <span>{email}</span>;
        },
      },
      {
        key: 'assignedStudents',
        label: 'Assigned Students',
        render: (item) => {
          const advisorStats = groups?.byAdvisor?.find((g) => g.key === item.value);
          const studentCount = advisorStats?.studentCount ?? 0;
          return (
            <span>
              {studentCount} {studentCount === 1 ? 'student' : 'students'}
            </span>
          );
        },
      },
      {
        key: 'outstandingRequests',
        label: 'Outstanding Requests',
        render: (item) => {
          const advisorStats = groups?.byAdvisor?.find((g) => g.key === item.value);
          const pendingRequests = advisorStats?.pendingRequestCount ?? 0;
          const isPending = pendingRequests > 0;
          return (
            <span
              data-request-status={isPending ? 'PENDING' : 'WITHDRAWN'}
              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                isPending
                  ? 'bg-[#FFF3D7] text-[#B45309]'
                  : 'bg-[#E5E7EB] text-[#4B5563]'
              }`}
            >
              {isPending ? `${pendingRequests} pending` : 'No pending'}
            </span>
          );
        },
      },
      {
        key: 'committeeStatus',
        label: 'Committee Status',
        render: (item) => {
          const isActive = item.advisorMembershipActive !== false;
          return (
            <span
              data-request-status={isActive ? 'APPROVED' : 'WITHDRAWN'}
              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                isActive
                  ? 'bg-[#EAF3ED] text-[#2D5A43]'
                  : 'bg-[#E5E7EB] text-[#4B5563]'
              }`}
            >
              {isActive ? 'Active Advisor' : 'Inactive Advisor'}
            </span>
          );
        },
      },
      {
        key: 'quickActions',
        label: 'Quick Actions',
        render: (item) => {
          const email =
            item.gucEmail ||
            `${item.label.toLowerCase().replace(/[^a-z0-9]/g, '.')}@guc.edu.eg`;
          const isActive = item.advisorMembershipActive !== false;
          const isProcessing = processingEmail === email;

          return (
            <div className="flex w-full items-center justify-center whitespace-nowrap">
              {isActive ? (
                <button
                  type="button"
                  disabled={Boolean(processingEmail)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleAdvisorStatus('remove', item);
                  }}
                  className="coordinator-advisor-action-pill coordinator-advisor-action-pill--remove"
                >
                  {isProcessing ? 'Removing...' : '− Remove Advisor'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(processingEmail)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleAdvisorStatus('add', item);
                  }}
                  className="coordinator-advisor-action-pill coordinator-advisor-action-pill--add"
                >
                  {isProcessing ? 'Adding...' : '+ Add Advisor'}
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [groups, processingEmail]
  );

  return (
    <section className="coordinator-advisor-management space-y-6" aria-label="Advisor Management">
      <AdvisorPageHeader
        eyebrow=""
        title="Advisor Management"
        description="Manage academic advisors, monitor committee caseloads, and adjust assignments."
      />

      {actionSuccess && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-[#B8DEC9] bg-[#EAF4EF] p-4 text-sm text-[#1E4D38] shadow-sm animate-in fade-in duration-200"
        >
          <span>{actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            className="text-[#1E4D38]/70 hover:text-[#1E4D38] p-1 rounded transition-colors cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-[#EACFB2] bg-[#FDF3E7] p-4 text-sm text-[#7A3E1D] shadow-sm animate-in fade-in duration-200"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="text-[#7A3E1D]/70 hover:text-[#7A3E1D] p-1 rounded transition-colors cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="guc-advising-directory-listing grid min-w-0 gap-3" aria-label="Advising Committee Roster">
        <div className="guc-directory-filter-panel guc-directory-toolbar flex-wrap">
          <div className="min-w-0 flex-1">
            <DirectorySearch
              id="advisor-roster"
              state={{ searchInput: advisorSearch, criteria }}
              dispatch={dispatch}
              placeholder="Search advisor by name or GUC email..."
              ariaLabel="Search advisors by name or email"
              maxLength={100}
            />
          </div>

          <DirectoryFilters
            id="advisor-roster"
            state={{ criteria }}
            dispatch={dispatch}
            fields={FILTER_FIELDS}
            options={FILTER_OPTIONS}
            loading={advisorsLoading}
            error={Boolean(advisorsError)}
            onRetry={() => setRetryKey((k) => k + 1)}
          />

          <DirectorySort
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
          />

          {hasCriteria && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearSearch}
            >
              Clear all
            </Button>
          )}
        </div>

        <div className="coordinator-advisors-results overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
          {advisorsError && (
            <div
              role="alert"
              className="m-5 flex items-center justify-between rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
            >
              <span>{advisorsError}</span>
              <Button variant="outline" size="sm" onClick={() => setRetryKey((k) => k + 1)}>
                Try Again
              </Button>
            </div>
          )}

          {advisorsLoading ? (
            <MatchedTableSkeleton
              embedded
              rows={PAGE_SIZE}
              tableClassName="coordinator-advisors-table"
              columns={advisorColumns.map((c, i) => ({ ...c, skeletonWidth: i === 1 ? '85%' : '70%', skeletonPill: i >= 3 }))}
              loadingLabel="Loading advising committee roster"
              showPagination={false}
            />
          ) : (
            <TableWithoutCheckboxes
              className="coordinator-advisors-table"
              scrollLabel="Advising Committee Roster"
              columns={advisorColumns}
              rows={paginatedRoster}
              getRowId={(advisorItem) => advisorItem.value || advisorItem.gucEmail || advisorItem.label}
              emptyMessage={
                hasCriteria ? (
                  <FilterResetEmptyState
                    title="No advisors found"
                    description="No advisors matched your search query."
                    onReset={handleClearSearch}
                  />
                ) : (
                  'No advisors found.'
                )
              }
            />
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
            <span>
              {totalAdvisors
                ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                    page * PAGE_SIZE,
                    totalAdvisors
                  )} of ${totalAdvisors}`
                : '0 advisors'}
            </span>

            <div className="flex items-center gap-3">
              <span>
                Page {page} of {totalPages}
              </span>

              <Button
                variant="outline"
                size="sm"
                disabled={advisorsLoading || page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={advisorsLoading || page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </footer>
        </div>
      </div>
    </section>
  );
}
