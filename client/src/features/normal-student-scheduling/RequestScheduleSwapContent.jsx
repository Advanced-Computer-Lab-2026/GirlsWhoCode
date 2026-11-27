import { useCallback, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AcademicTermSelector } from '../../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleHeader } from '../../components/scheduling/ScheduleHeader.jsx';
import { ScheduleListSkeleton, WeeklyTimetableSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { ScheduleStatusIndicator } from '../../components/scheduling/ScheduleStatusIndicator.jsx';
import { Button } from '../../components/ui/button.jsx';
import { NormalStudentTimetable } from './NormalStudentTimetable.jsx';

export function RequestScheduleSwapContent({
  terms, termsStatus, termsError, retryTerms, selectedTermId, onTermChange,
  scheduleState, groupsState, onRetry, selectedIds, onGroupChange, submission, onSubmit,
}) {
  const [previewId, setPreviewId] = useState(null);
  const previewButton = useRef(null);
  const previewHeading = useRef(null);
  const submissionLock = useRef(false);
  const focusPreview = useCallback(node => {
    previewHeading.current = node;
    node?.focus();
  }, []);
  const schedule = scheduleState.status === 'success' ? scheduleState.value : null;
  const groups = groupsState.status === 'success' ? groupsState.value.groups : [];
  const preview = groups.find(group => group.templateId === previewId);
  const pending = submission.status === 'submitting';

  async function submit() {
    if (submissionLock.current) return;
    submissionLock.current = true;
    try {
      await onSubmit();
    } finally {
      submissionLock.current = false;
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[color:var(--guc-schedule-ink)] sm:px-6 lg:px-8">
      <ScheduleHeader
        title="Request Schedule Swap"
        context={<>
          <AcademicTermSelector terms={terms} value={selectedTermId} onChange={value => {
            setPreviewId(null);
            onTermChange(value);
          }} disabled={pending || termsStatus !== 'success'} loading={termsStatus === 'loading'} />
          <ScheduleStatusIndicator state={schedule?.state} loading={termsStatus === 'loading' || scheduleState.status === 'loading'} />
        </>}
        actions={<Button variant="outline" nativeButton={false}
          className="h-11 gap-2 rounded-xl border-[color:var(--guc-schedule-line)] bg-card text-[color:var(--guc-schedule-ink)]"
          render={<Link to={`/student/schedule?termId=${encodeURIComponent(selectedTermId)}`} />}>
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to My Schedule
        </Button>}
      />
      {termsStatus === 'loading' && <WeeklyTimetableSkeleton label="Loading academic terms…" />}
      {termsStatus === 'error' && <div className="space-y-2"><p role="alert">{termsError}</p><Button variant="outline" onClick={retryTerms}>Retry terms</Button></div>}
      {termsStatus === 'success' && !terms.length && <p>No academic terms are available yet.</p>}
      {termsStatus !== 'loading' && scheduleState.status === 'loading' && <WeeklyTimetableSkeleton />}
      {scheduleState.status === 'error' && (
        <div className="space-y-2 rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-5">
          <p role={scheduleState.failureKind === 'error' ? 'alert' : 'status'}>{scheduleState.error}</p>
          <Button variant="outline" onClick={onRetry} disabled={pending}>Try again</Button>
        </div>
      )}
      {scheduleState.status === 'success' && !schedule && <p>No schedule is available for this term.</p>}
      {schedule?.state === 'PROCESSED' && (
        <NormalStudentTimetable
          key={selectedTermId}
          title={groupsState.status === 'success' ? `Your current schedule · Group ${groupsState.value.currentGroupNumber}` : 'Your current schedule'}
          schedule={schedule}
          onRetry={pending ? undefined : onRetry}
        />
      )}
      {selectedTermId && (
        <section aria-labelledby="destination-groups-title" className="space-y-4 rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card p-4 sm:p-6 print:hidden">
          <h2 id="destination-groups-title" className="text-lg font-semibold">Eligible destination groups</h2>
          {groupsState.status === 'loading' && <ScheduleListSkeleton label="Checking eligible groups…" />}
          {groupsState.status === 'error' && <div className="space-y-2"><p role="alert">{groupsState.error}</p><Button variant="outline" disabled={pending} onClick={onRetry}>Retry eligible groups</Button></div>}
          {groupsState.status === 'success' && !groups.length && <p>No eligible destination groups are available for this term.</p>}
          {!!groups.length && (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm text-[color:var(--guc-schedule-muted)]">Select one or more groups for your whole-schedule swap request.</legend>
              {groups.map(group => (
                <div key={group.templateId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input type="checkbox" className="size-4 accent-[color:var(--guc-schedule-control-accent)]" checked={selectedIds.includes(group.templateId)} disabled={pending} onChange={event => onGroupChange(group.templateId, event.target.checked)} />
                    <span><strong>Group {group.studyGroupNumber}</strong><span className="ml-2 text-[color:var(--guc-schedule-muted)]">{group.major} · Semester {group.semester}</span></span>
                  </label>
                  <Button variant="outline" aria-label={`View schedule for Group ${group.studyGroupNumber}`} aria-expanded={preview?.templateId === group.templateId} aria-controls={preview?.templateId === group.templateId ? 'normal-destination-preview' : undefined} onClick={event => {
                    previewButton.current = event.currentTarget;
                    if (preview?.templateId === group.templateId) {
                      previewHeading.current?.focus();
                    } else {
                      setPreviewId(group.templateId);
                    }
                  }}>View schedule</Button>
                </div>
              ))}
            </fieldset>
          )}
          {!!groups.length && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[color:var(--guc-schedule-muted)]" role="status">{selectedIds.length} selected</p>
              <Button type="button" disabled={pending || !selectedIds.length} onClick={submit}>{pending ? 'Submitting request…' : 'Submit Swap Request'}</Button>
            </div>
          )}
          {submission.status === 'error' && <p role="alert" className="text-sm text-[color:var(--guc-schedule-error-text)]">{submission.error}</p>}
          {submission.status === 'success' && <p role="status" className="text-sm text-[color:var(--guc-schedule-success-text)]">{submission.message}</p>}
        </section>
      )}
      {preview && (
        <section id="normal-destination-preview" className="scroll-mt-24 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 key={preview.templateId} ref={focusPreview} tabIndex={-1} className="text-lg font-semibold">Destination schedule preview · Group {preview.studyGroupNumber}</h2>
            <Button variant="outline" onClick={() => {
              setPreviewId(null);
              previewButton.current?.focus();
            }}>Back to eligible groups</Button>
          </div>
          <NormalStudentTimetable key={preview.templateId} schedule={preview} showRooms />
        </section>
      )}
    </div>
  );
}
