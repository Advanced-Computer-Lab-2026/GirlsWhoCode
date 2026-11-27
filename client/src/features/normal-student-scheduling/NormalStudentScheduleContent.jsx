import { useCallback, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { AcademicTermSelector } from '../../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleHeader } from '../../components/scheduling/ScheduleHeader.jsx';
import { ScheduleListSkeleton, WeeklyTimetableSkeleton } from '../../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { ScheduleStatusIndicator } from '../../components/scheduling/ScheduleStatusIndicator.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CalendarSyncPanel } from '../student-scheduling/CalendarSyncPanel.jsx';
import { NormalStudentSwapRequests } from '../../pages/StudentSwapRequestsPage.jsx';
import { NormalStudentTimetable } from './NormalStudentTimetable.jsx';

export function NormalStudentScheduleContent({
  profile, terms, termsStatus, termsError, retryTerms, selectedTermId, onTermChange,
  scheduleState, groupsState, onRetry, selectedIds, onGroupChange, submission, onSubmit,
  callbackResult,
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
  const term = terms.find(item => String(item._id) === selectedTermId);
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
    <main className="acl-student-schedule-print mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[color:var(--guc-schedule-ink)] sm:px-6 lg:px-8">
      {schedule?.state === 'PROCESSED' && !preview && (
        <div className="acl-student-schedule-print-summary hidden print:block">
          <h1 className="text-2xl font-bold">University weekly schedule</h1>
          <p>{profile.fullName || 'Student'}{profile.studentNumber && ` · Student ID ${profile.studentNumber}`}</p>
          <p>{term?.academicYear} · {term?.season} · Processed schedule · Times in Africa/Cairo</p>
        </div>
      )}
      <ScheduleHeader
        context={<>
          <AcademicTermSelector terms={terms} value={selectedTermId} onChange={value => {
            setPreviewId(null);
            onTermChange(value);
          }} disabled={pending || termsStatus !== 'success'} loading={termsStatus === 'loading'} />
          <ScheduleStatusIndicator state={schedule?.state} waiting={scheduleState.failureKind === 'unavailable' && scheduleState.status === 'error'} loading={termsStatus === 'loading' || scheduleState.status === 'loading'} />
        </>}
        actions={<>
          <Button type="button" variant="outline" className="h-11 gap-2 rounded-xl border-[color:var(--guc-schedule-line)] bg-card" disabled={Boolean(preview) || schedule?.state !== 'PROCESSED'} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" /> Print Schedule
          </Button>
          <CalendarSyncPanel variant="header" termId={selectedTermId} schedule={schedule} callbackResult={callbackResult} />
        </>}
      />
      {termsStatus === 'loading' && <WeeklyTimetableSkeleton label="Loading academic terms…" />}
      {termsStatus === 'error' && <div className="space-y-2 print:hidden"><p role="alert">{termsError}</p><Button variant="outline" onClick={retryTerms}>Retry terms</Button></div>}
      {termsStatus === 'success' && !terms.length && <p>No academic terms are available yet.</p>}
      {termsStatus !== 'loading' && scheduleState.status === 'loading' && <WeeklyTimetableSkeleton />}
      {scheduleState.status === 'error' && (
        <div className="space-y-2 rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-5 print:hidden">
          <p role={scheduleState.failureKind === 'error' ? 'alert' : 'status'}>{scheduleState.error}</p>
          <Button variant="outline" onClick={onRetry} disabled={pending}>Try again</Button>
        </div>
      )}
      {scheduleState.status === 'success' && !schedule && <p>No schedule is available for this term.</p>}
      <NormalStudentSwapRequests key={selectedTermId} termId={selectedTermId} refreshKey={submission.status === 'success' ? submission : undefined}>
        {requestsButton => preview ? (
          <section id="normal-destination-preview" className="scroll-mt-24 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 key={preview.templateId} ref={focusPreview} tabIndex={-1} className="text-lg font-semibold">Destination schedule preview · Group {preview.studyGroupNumber}</h2>
              <Button variant="outline" onClick={() => {
                setPreviewId(null);
                previewButton.current?.focus();
              }}>Back to my schedule</Button>
            </div>
            <NormalStudentTimetable key={preview.templateId} schedule={preview} toolbar={requestsButton} />
          </section>
        ) : schedule ? (
          <NormalStudentTimetable key={selectedTermId} schedule={schedule} toolbar={requestsButton} onRetry={pending ? undefined : onRetry} />
        ) : requestsButton && <div className="flex justify-end">{requestsButton}</div>}
      </NormalStudentSwapRequests>
      {selectedTermId && (
        <section aria-labelledby="destination-groups-title" className="space-y-4 rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card p-4 sm:p-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="destination-groups-title" className="text-lg font-semibold">Eligible destination groups</h2>
            {groupsState.status === 'success' && <p className="rounded-lg bg-[color:var(--guc-schedule-info-bg)] px-3 py-2 text-sm">Your current group · <strong>Group {groupsState.value.currentGroupNumber}</strong></p>}
          </div>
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
    </main>
  );
}
