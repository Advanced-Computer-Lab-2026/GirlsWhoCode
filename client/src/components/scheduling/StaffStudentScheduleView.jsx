import AcademicTermSelect from '../ui/AcademicTermSelect.jsx';
import { Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';

import { Button } from '../ui/button.jsx';
import { WeeklyTimetable } from './WeeklyTimetable.jsx';
import { ScheduleHeader } from './ScheduleHeader.jsx';
import { ScheduleStatusIndicator } from './ScheduleStatusIndicator.jsx';
import { ScheduleWaitingState } from './ScheduleWaitingState.jsx';
import { StudentBreadcrumbs } from '../../features/advising-directory/StudentBreadcrumbs.jsx';
import { ScheduleControlSkeleton, WeeklyTimetableSkeleton } from './WeeklyTimetableSkeleton.jsx';
/** Read-only staff view: no student swap, slot-change, or calendar-account actions. */
export function StaffStudentScheduleView({
  actor,
  inStudentWorkspace = false,
  refined = false,
  studentId,
  terms,
  termsStatus,
  termsError,
  onRetryTerms,
  selectedTermId,
  onTermChange,
  scheduleState,
  onRetrySchedule,
}) {
  const encodedStudentId = encodeURIComponent(studentId);
  const portal = actor === 'coordinator' ? 'coordinator' : 'admin';
  const studentDetailsUrl = actor === 'advisor'
    ? `/advisor/students/${encodedStudentId}`
    : `/${portal}/students?studentId=${encodedStudentId}`;

  const schedule =
    scheduleState.status === 'success' ? scheduleState.value : null;
  const canPrint = Boolean(schedule && schedule.state === 'PROCESSED');

  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 text-foreground">
      {!inStudentWorkspace && (
        <div className="print:hidden">
                    {actor === 'advisor' ? (
            <StudentBreadcrumbs
              directoryPath="/advisor/students"
              studentPath={studentDetailsUrl}
              currentPage="Student Schedule"
            />
          ) : (
            <Link
              to={studentDetailsUrl}
              className="inline-flex items-center gap-2 rounded-md px-1 py-2 text-sm font-medium text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to student details
            </Link>
          )}
        </div>
      )}

      <ScheduleHeader
        title="Student Schedule"
        className={refined ? "staff-schedule-header" : undefined}
        context={
          <>
            {actor === 'coordinator' ? (
              termsStatus === 'loading' ? <ScheduleControlSkeleton width={220} /> : <AcademicTermSelect
                id="staff-schedule-term"
                terms={terms}
                value={selectedTermId}
                onChange={onTermChange}
                disabled={termsStatus !== 'success' || !terms.length}
              />
            ) : <>
              <label className="sr-only" htmlFor="staff-schedule-term">
                Academic term
              </label>
              {termsStatus === 'loading' ? <ScheduleControlSkeleton width={220} /> : <select
                id="staff-schedule-term"
                value={selectedTermId}
                onChange={(event) => onTermChange(event.target.value)}
                disabled={termsStatus !== 'success' || !terms.length}
                className="h-11 min-w-[220px] rounded-xl border border-[color:var(--guc-schedule-line)] bg-card px-4 text-sm font-semibold text-[color:var(--guc-schedule-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)]"
              >
                {!selectedTermId && <option value="">Select academic term</option>}
                {terms.map((term) => (
                  <option key={term._id} value={String(term._id)}>
                    {term.academicYear} · {term.season}
                  </option>
                ))}
              </select>}
            </>}

            <ScheduleStatusIndicator
              state={schedule?.state}
              loading={termsStatus === 'loading' || scheduleState.status === 'loading'}
            />

            {canPrint && (
              <span className="text-xs text-[color:var(--guc-schedule-muted)]">
                Finalized for this term
              </span>
            )}
          </>
        }
      />

      {termsStatus === 'loading' && <WeeklyTimetableSkeleton label="Loading academic terms…" />}

      {termsStatus === 'error' && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-[color:var(--guc-schedule-error-border)] bg-card p-5"
        >
          <p className="text-sm text-[color:var(--guc-schedule-error-text)]">{termsError}</p>
          <Button type="button" variant="outline" onClick={onRetryTerms}>
            <RefreshCw className="size-4" /> Retry terms
          </Button>
        </div>
      )}

      {termsStatus === 'success' && terms.length === 0 && (
        <div className="rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-5 text-sm text-[color:var(--guc-schedule-muted)]">
          No academic terms are available.
        </div>
      )}

      {termsStatus !== 'loading' && selectedTermId && scheduleState.status === 'loading' && <WeeklyTimetableSkeleton />}

      {selectedTermId &&
        scheduleState.status === 'error' &&
        scheduleState.failureKind !== 'error' && (
          <ScheduleWaitingState />
        )}

      {selectedTermId &&
        scheduleState.status === 'error' &&
        scheduleState.failureKind === 'error' && (
          <div
            role="alert"
            className="space-y-3 rounded-2xl border border-[color:var(--guc-schedule-error-border)] bg-card p-6"
          >
            <p className="text-sm text-[color:var(--guc-schedule-error-text)]">{scheduleState.error}</p>
            <Button type="button" variant="outline" onClick={onRetrySchedule}>
              <RefreshCw className="size-4" /> Try again
            </Button>
          </div>
        )}

      {selectedTermId && scheduleState.status === 'success' && !schedule && (
        <ScheduleWaitingState />
      )}

      {schedule && (
        <WeeklyTimetable
          refined={refined}
          schedule={schedule}
          title="Weekly timetable"
          onRetry={onRetrySchedule}
        />
      )}
    </main>
  );
}