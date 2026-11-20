import { Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';

import { Button } from '../ui/button.jsx';
import { WeeklyTimetable } from './WeeklyTimetable.jsx';
import { ScheduleHeader } from './ScheduleHeader.jsx';
import { ScheduleStatusIndicator } from './ScheduleStatusIndicator.jsx';
import { ScheduleWaitingState } from './ScheduleWaitingState.jsx';
import { StudentBreadcrumbs } from '../../features/advising-directory/StudentBreadcrumbs.jsx';
import { SchedulingStepSkeleton } from '../../features/student-scheduling/SchedulingWorkspaceSkeleton.jsx';
/** Read-only staff view: no student swap, slot-change, or calendar-account actions. */
export function StaffStudentScheduleView({
  actor,
  inStudentWorkspace = false,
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
        context={
          <>
            <label className="sr-only" htmlFor="staff-schedule-term">
              Academic term
            </label>
            <select
              id="staff-schedule-term"
              value={selectedTermId}
              onChange={(event) => onTermChange(event.target.value)}
              disabled={termsStatus !== 'success' || !terms.length}
              className="h-11 min-w-[220px] rounded-xl border border-[#d9e3ee] bg-white px-4 text-sm font-semibold text-[#2b4763] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ed792b]"
            >
              {!selectedTermId && <option value="">Select academic term</option>}
              {terms.map((term) => (
                <option key={term._id} value={String(term._id)}>
                  {term.academicYear} · {term.season}
                </option>
              ))}
            </select>

            <ScheduleStatusIndicator
              state={schedule?.state}
              loading={scheduleState.status === 'loading'}
            />

            {canPrint && (
              <span className="text-xs text-[#536a80]">
                Finalized for this term
              </span>
            )}
          </>
        }
      />

      {termsStatus === 'loading' && (
        <div
          role="status"
          className="rounded-xl border border-[#d9e3ee] bg-white p-5 text-sm text-[#536a80]"
        >
          Loading academic terms…
        </div>
      )}

      {termsStatus === 'error' && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-red-200 bg-white p-5"
        >
          <p className="text-sm text-red-700">{termsError}</p>
          <Button type="button" variant="outline" onClick={onRetryTerms}>
            <RefreshCw className="size-4" /> Retry terms
          </Button>
        </div>
      )}

      {termsStatus === 'success' && terms.length === 0 && (
        <div className="rounded-xl border border-[#d9e3ee] bg-white p-5 text-sm text-[#536a80]">
          No academic terms are available.
        </div>
      )}

      {selectedTermId && scheduleState.status === 'loading' && (
        <div
          role="status"
          className="rounded-2xl border border-[#d9e3ee] bg-white p-6"
        >
          <div className="mb-4 h-5 w-40 animate-pulse rounded bg-[#e6eff7]" />
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 12 }, (_, index) => (
              <div
                key={index}
                className="h-20 animate-pulse rounded-lg bg-[#e6eff7]"
              />
            ))}
          </div>
          <span className="sr-only">Loading schedule</span>
        </div>
      )}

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
            className="space-y-3 rounded-2xl border border-red-200 bg-white p-6"
          >
            <p className="text-sm text-red-700">{scheduleState.error}</p>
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
          schedule={schedule}
          title="Weekly timetable"
          onRetry={onRetrySchedule}
        />
      )}
    </main>
  );
}