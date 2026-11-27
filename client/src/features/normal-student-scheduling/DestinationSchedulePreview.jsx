import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { WeeklyTimetableSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { Button } from '../../components/ui/button.jsx';
import { NormalStudentTimetable } from './NormalStudentTimetable.jsx';

function focusHeading(heading) {
  heading?.focus();
}

export function DestinationSchedulePreview({
  destinationId, selectedTermId, termsStatus, termsError, retryTerms, groupsState, onRetry,
  onGroupChange, selectionDisabled,
}) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const eligibleGroupsUrl = selectedTermId
    ? `/student/request-schedule-swap?termId=${encodeURIComponent(selectedTermId)}`
    : '/student/request-schedule-swap';
  const group = termsStatus === 'success' && selectedTermId && groupsState.status === 'success'
    ? groupsState.value.groups.find(item => item.templateId === destinationId)
    : undefined;
  const loading = termsStatus === 'loading' || (termsStatus === 'success' && groupsState.status === 'loading');
  const error = termsStatus === 'error' ? termsError : groupsState.status === 'error' ? groupsState.error : '';
  function goBackToEligibleGroups(event) {
    if (!state?.fromEligibleGroups || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(-1);
  }

  function chooseGroup(checked) {
    if (!group || selectionDisabled) return;
    onGroupChange(group.templateId, checked);
    if (state?.fromEligibleGroups) navigate(-1);
    else navigate(eligibleGroupsUrl, { replace: true });
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[color:var(--guc-schedule-ink)] sm:px-6 lg:px-8">
      <header className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 ref={focusHeading} tabIndex={-1} className="text-[clamp(1.65rem,2.6vw,2.1rem)] font-bold tracking-tight">
            {group ? `Destination schedule · Group ${group.studyGroupNumber}` : 'Destination schedule'}
          </h1>
          {group && (
            <div className="ml-auto flex max-w-full gap-3">
              <Button type="button" variant="outline"
                className="h-10 w-28 min-w-0 shrink rounded-lg border-[#A47769] bg-[#FAF6EF] text-[#956054] enabled:hover:bg-[#F2E8DE] enabled:hover:text-[#956054]"
                disabled={selectionDisabled} onClick={() => chooseGroup(false)}>
                Reject
              </Button>
              <Button type="button"
                className="h-10 w-28 min-w-0 shrink rounded-lg bg-[#A45B35] text-white enabled:hover:bg-[color:var(--winter-action-hover,#874224)]"
                disabled={selectionDisabled} onClick={() => chooseGroup(true)}>
                Accept
              </Button>
            </div>
          )}
        </div>
        <Link to={eligibleGroupsUrl} replace onClick={goBackToEligibleGroups}
          className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to eligible groups
        </Link>
      </header>
      {loading && <WeeklyTimetableSkeleton label="Loading destination schedule…" />}
      {error && (
        <div className="space-y-3 rounded-xl border border-[color:var(--guc-schedule-error-border)] bg-card p-4">
          <p role="alert" className="text-sm text-[color:var(--guc-schedule-error-text)]">{error}</p>
          <Button variant="outline" onClick={termsStatus === 'error' ? retryTerms : onRetry}>
            <RefreshCw className="size-4" aria-hidden="true" /> Try again
          </Button>
        </div>
      )}
      {!loading && !error && !group && (
        <p role="status" className="rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-5 text-sm">
          {selectedTermId ? 'This destination group is not eligible for the selected academic term.' : 'The selected academic term is unavailable.'}
        </p>
      )}
      {group && <NormalStudentTimetable key={group.templateId} schedule={group} showRooms />}
    </div>
  );
}
