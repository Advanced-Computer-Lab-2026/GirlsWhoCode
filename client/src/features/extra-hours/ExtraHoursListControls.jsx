import { useId } from 'react';
import DirectorySearch from '../../components/advising/DirectorySearch.jsx';
import DirectoryFilters from '../../components/advising/DirectoryFilters.jsx';
import DirectorySort from '../../components/advising/DirectorySort.jsx';
import { displayStatus } from './presentation.js';

const coordinatorFields = [
  ['advisorId', 'Requesting Advisor', 'All'],
  ['decision', 'Coordinator decision', 'All'],
  ['settlementOption', 'Settlement option', 'All'],
  ['settlementStatus', 'Settlement status', 'All'],
];

const advisorFields = [
  ['decision', 'Coordinator decision', 'All'],
  ['settlementOption', 'Settlement option', 'All'],
  ['settlementStatus', 'Settlement status', 'All'],
];
const sortOptions = [
  { value: 'submitted-desc', label: 'Submitted Date (Newest)' },
  { value: 'submitted-asc', label: 'Submitted Date (Oldest)' },
  { value: 'student-number', label: 'Student number' },
  { value: 'name-asc', label: 'Student Name (A–Z)' },
  { value: 'name-desc', label: 'Student Name (Z–A)' },
  { value: 'hours-desc', label: 'Extra Hours (High–Low)' },
];
const choices = values => values.map(value => ({ value, label: displayStatus(value) }));
const decisions = choices(['pending', 'approved', 'rejected']);
const settlementOptions = choices(['not_chosen', 'wallet', 'payment_gateway', 'next_university_installment']);
const settlementStatuses = choices([
  'not_started', 'awaiting_payment_choice', 'payment_pending', 'paid',
  'deferred_to_next_installment', 'failed', 'cancelled', 'refunded',
]);

export function ExtraHoursListControls({ search, dispatch, advisors, loading, error, onRetry, sortBy = 'submitted-desc', onSortChange, role = 'coordinator' }) {
  const id = useId();
  const state = {
    criteria: Object.fromEntries(search),
    searchInput: search.get('studentNumber') ?? '',
  };
  const fields = role === 'advisor' ? advisorFields : coordinatorFields;
  return (
    <section className="guc-directory-filter-panel" aria-label="Search and filter extra-hours requests">
      <div className="guc-directory-toolbar">
        <DirectorySearch
          id={id}
          state={state}
          dispatch={dispatch}
          placeholder="Search by student ID..."
          ariaLabel="Search extra-hours requests by student ID"
          maxLength={80}
        />
        <DirectoryFilters
          id={id}
          state={state}
          dispatch={dispatch}
          fields={fields}
          options={{
            advisorId: advisors?.map(advisor => ({ value: advisor.id, label: advisor.name })),
            decision: decisions,
            settlementOption: settlementOptions,
            settlementStatus: settlementStatuses,
          }}
          loading={loading}
          error={Boolean(error)}
          onRetry={onRetry}
        />
        <DirectorySort
          value={sortBy}
          options={sortOptions}
          onChange={value => onSortChange?.(value)}
        />
      </div>
    </section>
  );
}
