import { useId } from 'react';
import { ClipboardList, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import DirectorySearch from '@/components/advising/DirectorySearch.jsx';
import DirectoryFilters from '@/components/advising/DirectoryFilters.jsx';
import DirectorySort from '@/components/advising/DirectorySort.jsx';
import { activeDirectoryTab, directoryTabViews } from './directoryTabs.js';

const icons = { all: Users, requests: ClipboardList, removals: GraduationCap };
const tabOptions = directoryTabViews.map(view => ({ ...view, icon: icons[view.id] }));
const descriptions = {
  requests: 'Students with pending requests. Individual slot-change requests have their own page.',
  removals: 'Students with pending removal requests. Approval is handled by coordinators.',
};

export function AdvisingDirectoryControls({
  state, dispatch, options = {}, optionsStatus = 'idle', onRequestOptions, onRetryOptions,
}) {
  const id = useId();
  const pendingRequestType = state.criteria.pendingRequestType ?? '';
  const selectedTab = activeDirectoryTab(pendingRequestType);
  const filterFields = [
    ['advisorView', 'Advisor', 'All advising students'],
    ['major', 'Major', 'All majors'],
    ['advisingReason', 'Advising reason', 'All reasons'],
    ['workflowStatus', 'Schedule status', 'All statuses'],
    ['pendingRequestType', 'Pending request type', 'All types'],
  ];
  return (
    <div className="guc-directory-controls acl-directory-controls">
      <DirectoryTabs
        views={tabOptions}
        selectedId={selectedTab}
        label="Request view"
        onSelect={(id) => {
          const view = tabOptions.find((option) => option.id === id);
          if (pendingRequestType !== view.pendingRequestType) {
            dispatch({ type: 'filterChanged', name: 'pendingRequestType', value: view.pendingRequestType });
          }
        }}
      />

      <section aria-label="Search and filter advising students" className="guc-directory-filter-panel">
        <div className="guc-directory-toolbar">
          <DirectorySearch id={id} state={state} dispatch={dispatch}/>
          <DirectoryFilters id={id} state={state} dispatch={dispatch} options={options} fields={filterFields}
            onOpen={onRequestOptions} loading={optionsStatus === 'loading'}
            error={optionsStatus === 'error'} onRetry={onRetryOptions}/>
          <DirectorySort value={state.criteria.sort} onChange={value => dispatch({type:'sortChanged',value})}/>
        </div>
      </section>
    </div>
  );
}
