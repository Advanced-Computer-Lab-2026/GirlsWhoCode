import { useId } from 'react';

import { useAuth } from '@/context/useAuth.js';

import DirectorySearch from '@/components/advising/DirectorySearch.jsx';
import DirectoryFilters from '@/components/advising/DirectoryFilters.jsx';
import DirectorySort from '@/components/advising/DirectorySort.jsx';

export function AdvisingDirectoryControls({
  state,
  dispatch,
  options = {},
  optionsStatus = 'idle',
  onRequestOptions,
  onRetryOptions,
}) {
  const id = useId();
  const { user } = useAuth();

  const filterFields = [
    ['advisorView', 'Advisor', 'All advising students'],
    ['major', 'Major', 'All majors'],
    ['advisingReason', 'Advising reason', 'All reasons'],
    ['workflowStatus', 'Schedule status', 'All statuses'],
    ['pendingRequestType', 'Pending request type', 'All types'],
  ];

  const currentAdvisorName = user?.fullName?.trim().toLowerCase();

  const filteredOptions = {
    ...options,
    advisorId: (options.advisorId ?? []).filter((advisor) => {
      const advisorName = String(
        advisor.label ?? advisor.name ?? advisor.fullName ?? ''
      ).trim().toLowerCase();

      return !currentAdvisorName || advisorName !== currentAdvisorName;
    }),
  };

  return (
    <div className="guc-directory-controls acl-directory-controls">
      <section
        aria-label="Search and filter advising students"
        className="guc-directory-filter-panel"
      >
        <div className="guc-directory-toolbar">
          <DirectorySearch
            id={id}
            state={state}
            dispatch={dispatch}
          />

          <DirectoryFilters
            id={id}
            state={state}
            dispatch={dispatch}
            options={filteredOptions}
            fields={filterFields}
            onOpen={onRequestOptions}
            loading={optionsStatus === 'loading'}
            error={optionsStatus === 'error'}
            onRetry={onRetryOptions}
          />

          <DirectorySort
            value={state.criteria.sort}
            onChange={(value) =>
              dispatch({
                type: 'sortChanged',
                value,
              })
            }
          />
        </div>
      </section>
    </div>
  );
}