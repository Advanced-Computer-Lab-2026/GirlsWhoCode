import { SkeletonLine, SkeletonText } from '@/components/shared/ApprovedSkeletons.jsx';

import {
  CalendarDays,
  X,
  ClipboardList,
  Info,
  MessageSquareText,
  BookOpen,
} from 'lucide-react';

import { AdvisingDraftAction } from './AdvisingDraftAction.jsx';
import { DAY_NAMES } from '@/lib/weekdays';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const labels = {
  PREFERRED_DAYS: 'Preferred Days',
  AVOIDED_DAYS: 'Avoided Days',
  PREFERRED_TIME_RANGES: 'Preferred Time Ranges',
  AVOIDED_TIME_RANGES: 'Avoided Time Ranges',
  PREFERRED_GROUPS: 'Preferred Course Groups',
  DESIRED_DAYS_OFF: 'Desired Days Off',
};

const minutesLabel = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const formatDate = (value) => {
  if (!value) return 'Not recorded';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Not recorded'
    : new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Cairo',
      }).format(date);
};

const dayLabel = (number) =>
  DAY_NAMES[number - 1] ?? `Day ${number}`;

// Display-only helpers. These never modify submitted preferences.
const normalizeRanges = (ranges) => {
  if (!Array.isArray(ranges)) return [];

  const valid = ranges
    .map((range) => ({
      startTime: Number(range?.startTime),
      endTime: Number(range?.endTime),
    }))
    .filter(
      ({ startTime, endTime }) =>
        Number.isFinite(startTime) &&
        Number.isFinite(endTime) &&
        startTime >= 0 &&
        endTime <= 1440 &&
        endTime > startTime
    )
    .sort((a, b) => a.startTime - b.startTime);

  const merged = [];

  for (const range of valid) {
    const last = merged[merged.length - 1];

    if (last && range.startTime <= last.endTime) {
      last.endTime = Math.max(last.endTime, range.endTime);
    } else {
      merged.push({ ...range });
    }
  }

  return merged;
};

const overlapsInBlock = (ranges, start, end) =>
  normalizeRanges(
    ranges
      .filter(
        (range) =>
          range.startTime < end && range.endTime > start
      )
      .map((range) => ({
        startTime: Math.max(start, range.startTime),
        endTime: Math.min(end, range.endTime),
      }))
  );

const subtractRanges = (ranges, excluded) => {
  let result = ranges;

  for (const block of excluded) {
    result = result.flatMap((range) => {
      if (
        block.endTime <= range.startTime ||
        block.startTime >= range.endTime
      ) {
        return [range];
      }

      const pieces = [];

      if (block.startTime > range.startTime) {
        pieces.push({
          startTime: range.startTime,
          endTime: block.startTime,
        });
      }

      if (block.endTime < range.endTime) {
        pieces.push({
          startTime: block.endTime,
          endTime: range.endTime,
        });
      }

      return pieces;
    });
  }

  return result;
};

const intervalsLabel = (ranges) =>
  ranges
    .map(
      (range) =>
        `${minutesLabel(range.startTime)}–${minutesLabel(range.endTime)}`
    )
    .join(', ');

export function PreferenceCalendar({ preference, events = [], compact = false, onRemoveAssigned, removalDisabled = false }) {
  const preferredDays = new Set(
    (preference.preferredDays ?? []).map(Number)
  );

  const avoidedDays = new Set(
    (preference.avoidedDays ?? []).map(Number)
  );

  const daysOff = new Set(
    (preference.desiredDaysOff ?? []).map(Number)
  );

  const preferredRanges = normalizeRanges(
    preference.preferredTimeRanges
  );

  const avoidedRanges = normalizeRanges(
    preference.avoidedTimeRanges
  );

  const allRanges = [...preferredRanges, ...avoidedRanges];

  const min = Math.max(
    0,
    Math.min(
      8 * 60,
      ...events.map(e => Math.floor(e.startMinute / 120) * 120),
      ...allRanges.map(
        (r) => Math.floor(r.startTime / 120) * 120
      )
    )
  );

  const max = Math.min(
    1440,
    Math.max(
      18 * 60,
      ...events.map(e => Math.ceil(e.endMinute / 120) * 120),
      ...allRanges.map(
        (r) => Math.ceil(r.endTime / 120) * 120
      )
    )
  );

  const slots = Array.from(
    { length: Math.ceil((max - min) / 120) },
    (_, i) => ({
      start: min + i * 120,
      end: Math.min(max, min + (i + 1) * 120),
    })
  );

  const days = [1, 2, 3, 4, 5, 6, 7];

  const getCell = (day, start, end) => {
    const off = daysOff.has(day);
    const avoidedDay = avoidedDays.has(day);
    const preferredDay = preferredDays.has(day);

    const avoided = overlapsInBlock(
      avoidedRanges,
      start,
      end
    );

    const preferred = preferredDay
      ? preferredRanges.length
        ? overlapsInBlock(preferredRanges, start, end)
        : [{ startTime: start, endTime: end }]
      : [];

    const effectivePreferred = subtractRanges(
      preferred,
      avoided
    );

    // Day-off and avoided-day selections take precedence
    // for the visual label.
    if (off) {
      return {
        type: 'off',
        text: 'Day off',
        title: 'Desired day off',
      };
    }

    if (avoidedDay) {
      return {
        type: 'avoid',
        text: 'Avoid',
        title: 'Avoided day',
      };
    }

    if (!avoided.length && !effectivePreferred.length) {
      return {
        type: 'none',
        text: '-',
        title: 'No preference',
      };
    }

    const fullyAvoided =
      avoided.length === 1 &&
      avoided[0].startTime === start &&
      avoided[0].endTime === end;

    const fullyPreferred =
      !avoided.length &&
      effectivePreferred.length === 1 &&
      effectivePreferred[0].startTime === start &&
      effectivePreferred[0].endTime === end;

    const details = [
      avoided.length
        ? `Avoid ${intervalsLabel(avoided)}`
        : null,
      effectivePreferred.length
        ? `Preferred ${intervalsLabel(effectivePreferred)}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      type: avoided.length ? 'avoid' : 'preferred',
      text: fullyAvoided
        ? 'Avoid'
        : fullyPreferred
          ? 'Preferred'
          : details,
      title: details,

      // Presentation only: keep exact intervals separate
      // from the label.
      displayParts:
        fullyAvoided || fullyPreferred
          ? null
          : [
              ...(avoided.length
                ? [
                    {
                      label: 'Avoid',
                      times: intervalsLabel(avoided),
                    },
                  ]
                : []),
              ...(effectivePreferred.length
                ? [
                    {
                      label: 'Preferred',
                      times: intervalsLabel(
                        effectivePreferred
                      ),
                    },
                  ]
                : []),
            ],
    };
  };

  return (
    <TooltipProvider delayDuration={150}>
      <div className={`so-calendar-wrap${compact ? " mai-slot-calendar" : ""}`} >
      <div
        className="so-calendar"
        role="table"
        aria-label="Student scheduling preferences by weekday and time"
      >
        <div className="so-calendar-head" role="row">
          <span role="columnheader">Time</span>

          {days.map((day) => (
            <span key={day} role="columnheader">
              {dayLabel(day).slice(0, 3)}
            </span>
          ))}
        </div>

        {slots.map(({ start, end }) => (
          <div
            className="so-calendar-row"
            role="row"
            key={start}
          >
            <span
              className="so-calendar-time"
              role="rowheader"
            >
              {minutesLabel(start)}–{minutesLabel(end)}
            </span>

            {days.map((day) => {
              const cell = getCell(day, start, end);
              const meetings = events.filter(e => Number(e.day) === day && e.startMinute < end && e.endMinute > start);

              // Display-only tooltip information. Keep the existing
              // preference classification and calendar text unchanged.
              const exactParts = cell.displayParts?.length
                ? cell.displayParts
                : cell.type === 'avoid' && !avoidedDays.has(day)
                  ? overlapsInBlock(avoidedRanges, start, end).map((range) => ({
                      label: 'Avoid',
                      times: intervalsLabel([range]),
                    }))
                  : cell.type === 'preferred' && preferredRanges.length
                    ? overlapsInBlock(preferredRanges, start, end).map((range) => ({
                        label: 'Preferred',
                        times: intervalsLabel([range]),
                      }))
                    : [];

              return (
                <Tooltip key={day}>
                  <TooltipTrigger asChild>
                    <span
                      role="cell"
                      tabIndex={0}
                      aria-label={`${dayLabel(day)}, ${minutesLabel(start)} to ${minutesLabel(end)}: ${cell.title}`}
                      className={`so-calendar-cell so-calendar-cell--${cell.type}`}
                    >
                      {compact && meetings.length ? meetings.map(e => <span key={e.key} className={`mai-slot-event mai-slot-event--${e.kind}`} title={`${e.courseCode} ${e.type} Group ${e.groupNumber} · ${minutesLabel(e.startMinute)}–${minutesLabel(e.endMinute)}`}>{e.courseCode}<br/>G{e.groupNumber} · {e.type?.slice(0,3)}{e.kind === "preview" ? " · Preview" : ""}{e.kind === 'assigned' && onRemoveAssigned && <button type="button" className="mai-slot-event-remove" disabled={removalDisabled} aria-label={`Remove ${e.courseCode} ${e.type} group ${e.groupNumber}`} title="Remove assigned slot" onClick={event => { event.stopPropagation(); onRemoveAssigned(e); }}><X size={12} aria-hidden="true" /></button>}</span>) : compact ? <span className="sr-only">{cell.title}</span> : cell.displayParts?.length ? (
                        <span className="so-cell-content">
                          {cell.displayParts.map(({ label, times }) => (
                            <span
                              className="so-cell-part"
                              key={`${label}-${times}`}
                            >
                              <span className="so-cell-label">{label}</span>
                              <strong className="so-cell-exact-time">
                                ({times})
                              </strong>
                            </span>
                          ))}
                        </span>
                      ) : (
                        cell.text
                      )}
                    </span>
                  </TooltipTrigger>
                 <TooltipContent
  side="top"
  align="center"
  sideOffset={5}
  className="so-preference-tooltip"
>
  <div className="so-tooltip-day">
    {dayLabel(day)}
  </div>

  <div className="so-tooltip-time">
    {exactParts.length
      ? exactParts.map(({ label, times }, index) => (
          <div key={`${label}-${index}`}>
            {times}
          </div>
        ))
      : `${minutesLabel(start)}–${minutesLabel(end)}`}
  </div>
</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </div>

      <div className="so-legend">
        {compact && <><span><i className="mai-slot-assigned-key" /> Assigned</span><span><i className="mai-slot-preview-key" /> Preview</span></>}
        <span>
          <i className="so-key so-key--preferred" />
          Preferred time/day
        </span>

        <span>
          <i className="so-key so-key--avoid" />
          Avoided time/day
        </span>

        <span>
          <i className="so-key so-key--off" />
          Desired day off
        </span>

        <span>
          <i className="so-key so-key--neutral" />
          No day preference
        </span>
      </div>

      <p className="so-calendar-caption">
        Time blocks summarize the student's preferences.
        Partial intervals show exact times. Check exact
        times before assigning slots.
      </p>
      </div>
    </TooltipProvider>
  );
}

export function SchedulingOverview({
  studentId,
  studentName,
  studentNumber,
  inStudentWorkspace,
  term,
  termId,
  schedule,
  preferences,
  onCreated,
  workflowStatus,
  workflowStatusTone,
}) {
  const submitted =
    preferences.status === 'success'
      ? preferences.data?.preferences
      : null;

  const availableGroups =
    preferences.data?.availableGroups ?? [];

  const exists =
    schedule.status === 'success' &&
    Boolean(schedule.data);

  const draft =
    exists && schedule.data.state === 'DRAFT';

  const count =
    schedule.status === 'success'
      ? schedule.data?.courses?.length ?? 0
      : 0;

  const status = exists
    ? String(
        schedule.data.state ?? 'Unknown status'
      ).replaceAll('_', ' ')
    : schedule.status === 'loading'
      ? 'Loading schedule…'
      : schedule.status === 'error' &&
          schedule.failureKind !== 'missing'
        ? 'Schedule unavailable'
        : 'No schedule yet';

  const statusTone = !exists
    ? 'not-started'
    : {
        DRAFT: 'draft',
        PROCESSED: 'processed',
        READY_FOR_STUDENT_REVIEW: 'review',
      }[schedule.data.state] ?? 'default';

  return (
    <section
      className="so-overview"
      aria-labelledby="so-overview-title"
    >
      <h2
        id="so-overview-title"
        className="so-visually-hidden"
      >
        Student and draft overview
      </h2>

      {/* STUDENT DETAILS */}

      <div className="so-student-strip">
        <div className="so-strip-heading">
          <span className="so-icon">
            <ClipboardList size={22} />
          </span>

          <strong>Student Details</strong>
        </div>

        {!inStudentWorkspace && (
          <>
            <div className="so-fact">
              <strong>{studentName}</strong>
              <span>Student Name</span>
            </div>

            <div className="so-fact">
              <strong>
                {studentNumber ?? 'Unavailable'}
              </strong>
              <span>Student ID</span>
            </div>
          </>
        )}

        <div className="so-fact">
          <strong>
            {term
              ? `${term.academicYear} · ${term.season}`
              : 'Term unavailable'}
          </strong>

          <span>Academic Term</span>
        </div>

        <div className="so-fact">
          <strong>{count}</strong>
          <span>Courses in Schedule</span>
        </div>

        {termId && (draft || (!exists && status === 'No schedule yet')) ? (
          <AdvisingDraftAction
            studentId={studentId}
            termId={termId}
            scheduleStatus={schedule.status}
            schedule={schedule.data}
            missing={
              schedule.status === 'error' &&
              schedule.failureKind === 'missing'
            }
            preferencesStatus={preferences.status}
            preferences={preferences.data}
            onCreated={onCreated}
            compact
          />
        ) : (
          <span
            className={`guc-workflow-badge guc-workflow-badge--${
              workflowStatus && workflowStatusTone
                ? workflowStatusTone
                : statusTone
            }`}
          >
            {workflowStatus || status}
          </span>
        )}
      </div>

      {/* SCHEDULING PREFERENCES */}

      <div className="so-preferences">
        <div className="so-section-heading">
          <span className="so-icon">
            <CalendarDays size={23} />
          </span>

          <div>
            <h3>
              {submitted
                ? 'Submitted Scheduling Preferences'
                : 'Scheduling Preferences'}
            </h3>

            {submitted && (
              <p>
                Last updated:{' '}
                {formatDate(
                  submitted.updatedAt ??
                    submitted.submittedAt
                )}
                {' · '}
                First submitted:{' '}
                {formatDate(submitted.submittedAt)}
              </p>
            )}
          </div>

          {submitted && (
            <span className="so-submitted">
              Submitted
            </span>
          )}
        </div>

        {preferences.status === 'error' ? (
          <div className="so-error" role="alert">
            Unable to load submitted preferences:{' '}
            {preferences.error}. Reload to review the
            student's requests.
          </div>
        ) : preferences.status !== 'success' ? (
          <div className="so-preference-grid" role="status" aria-busy="true" aria-label="Loading scheduling preferences"><div className="so-calendar-section grid grid-cols-7 gap-2" aria-hidden="true">{Array.from({ length: 35 }, (_, i) => <SkeletonLine key={i} height={34} />)}</div><div className="so-groups so-preference-summary space-y-4" aria-hidden="true"><SkeletonText lines={4} /><SkeletonText lines={3} /></div></div>
        ) : !submitted ? (
          <div className="so-empty">
            <div className="so-empty-icon">
              <CalendarDays size={43} />
            </div>

            <h4>
              No Submitted Scheduling Preference
            </h4>

            <p>
              This student has not submitted any
              scheduling preferences.
            </p>

            <div className="so-empty-info">
              <Info size={17} />

              <span>
                You can still create a draft schedule.
                All academic and scheduling rules must
                be followed.
              </span>
            </div>
          </div>
        ) : (
          <div className="so-preference-grid">

            {/* LEFT: SCHEDULING CALENDAR */}

            <div className="so-calendar-section">
              <PreferenceCalendar
                preference={submitted}
              />
            </div>

            {/* RIGHT: PRIORITIES, GROUPS, STUDENT NOTE */}

            <div className="so-groups so-preference-summary">

              {/* PRIORITY ORDER */}

              <div className="so-priorities">
                <span className="so-kicker">
                  PRIORITY ORDER · 1 = most important
                </span>

                {submitted.priorityOrder?.length ? (
                  <div className="so-priority-list">
                    {submitted.priorityOrder.map(
                      (item, i) => (
                        <div
                          key={`${item}-${i}`}
                          className={`so-priority-item so-priority-item--${item
                            .toLowerCase()
                            .replaceAll('_', '-')}`}
                        >
                          <span className="so-priority-number">
                            {i + 1}
                          </span>

                          <span>
                            {labels[item] ??
                              item.replaceAll('_', ' ')}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <span className="so-muted">
                    No priority order submitted
                  </span>
                )}
              </div>

              {/* PREFERRED COURSE GROUPS */}

              <div className="so-summary-groups">
                <h4>Preferred Course Groups</h4>

                {submitted.preferredGroups?.length ? (
                  submitted.preferredGroups.map(
                    (group, i) => {
                      const detail =
                        availableGroups.find(
                          (g) =>
                            String(
                              g.courseOfferingId
                            ) ===
                              String(
                                group.courseOfferingId
                              ) &&
                            Number(
                              g.groupNumber
                            ) ===
                              Number(
                                group.groupNumber
                              )
                        );

                      return (
                        <div
                          className="so-group"
                          key={`${group.courseOfferingId}-${group.groupNumber}`}
                        >
                          <BookOpen size={17} />

                          <span>
                            {detail?.courseCode ??
                              'Course'}{' '}
                            · Group {group.groupNumber}
                          </span>

                          <small>
                            {i + 1}
                            {i === 0
                              ? 'st'
                              : i === 1
                                ? 'nd'
                                : i === 2
                                  ? 'rd'
                                  : 'th'}{' '}
                            choice
                          </small>
                        </div>
                      );
                    }
                  )
                ) : (
  <div className="so-groups-empty">
    <div className="so-groups-empty-heading">
      <BookOpen size={22} strokeWidth={1.8} />
      <strong>No preferred groups selected</strong>
    </div>

    <p>
      The student hasn't chosen any specific course groups.
    </p>
  </div>
)}
              </div>

              {/* STUDENT'S NOTE — BELOW GROUPS */}

              <div className="so-note so-note--under-groups">
                <MessageSquareText size={21} />

                <strong>Student's Note</strong>

                <p>
                  {submitted.note?.trim() ||
                    'No note submitted.'}
                </p>
              </div>

            </div>
          </div>
        )}
      </div>

    </section>
  );
}
