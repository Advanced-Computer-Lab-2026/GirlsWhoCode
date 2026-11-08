import { Button } from '../../components/ui/button.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import {
  StaffSlotChangeDecisionForm,
} from './StaffSlotChangeDecisionForm.jsx';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from '../../components/ui/table.jsx';

import { weekdayLabel } from '../../lib/weekdays.js';

import {
  useStaffSlotChangeComparison,
} from './useStaffSlotChangeComparison.js';

const components = {
  LECTURE: 'Lecture',
  TUTORIAL: 'Tutorial',
  LAB: 'Lab',
};

function ComparisonRow({ group, current = false }) {
  return (
    <TableRow>
      <TableCell className="align-top">
        <p className="font-medium">
          Group {group.groupNumber}
        </p>

        {current && (
          <Badge variant="outline">Current</Badge>
        )}
      </TableCell>

      <TableCell className="align-top whitespace-normal">
        <ul className="space-y-3">
          {group.slots.map((slot) => (
            <li key={slot.slotId} className="min-w-44 text-sm">
              <p>
                {weekdayLabel(slot.day)}
                {' · '}
                {slot.startTime}–{slot.endTime}
              </p>

              <p className="text-muted-foreground">
                Room {slot.room}
              </p>

              <p className="text-muted-foreground">
                {slot.remainingCapacity} of {slot.maximumCapacity}
                {' '}seats remaining
              </p>
            </li>
          ))}
        </ul>
      </TableCell>

      <TableCell className="align-top">
        <p className="font-medium">
          {group.remainingCapacity}
        </p>

        {group.isFull && (
          <Badge variant="outline">Full</Badge>
        )}
      </TableCell>

      <TableCell className="align-top whitespace-normal">
        {!group.hasClash ? (
          <span className="text-sm">No clashes</span>
        ) : (
          <ul className="min-w-44 space-y-2 text-sm text-destructive">
            {group.clashes.map((clash) => (
              <li
                key={`${clash.slotId}-${clash.conflictingSlotId}`}
              >
                {clash.courseCode ?? 'Assigned course'}
                {' · '}
                {components[clash.componentType] ??
                  clash.componentType}

                <br />

                {weekdayLabel(clash.day)}
                {' · '}
                {clash.startTime}–{clash.endTime}
              </li>
            ))}
          </ul>
        )}
      </TableCell>

      <TableCell className="align-top">
        <Badge variant="outline">
          {current
            ? 'Assigned'
            : group.isAvailable
              ? 'Available'
              : 'Unavailable'}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

export function StaffSlotChangeComparison({
  requestId,
  request,
  onDecided,
  onPendingChange,
  onReloadRequest,
  decisionPending = false,
}) {
  const {
    status,
    data,
    error,
    refresh,
  } = useStaffSlotChangeComparison(requestId);

  const loading = status === 'loading';

  return (
    <section
      aria-label="Current and alternative slot comparison"
      aria-busy={loading}
      className="space-y-4 rounded-lg border border-border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">
          Current group and alternatives
        </h3>

        <Button
          type="button"
          variant="outline"
          onClick={refresh}
          disabled={loading || decisionPending}
        >
          {loading ? 'Refreshing…' : 'Refresh comparison'}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Every meeting in a group is included.
        Viewing this comparison does not reserve seats.
      </p>

      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading seats and timetable clashes…
        </p>
      )}

      {status === 'error' && (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>

          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            disabled={decisionPending}
          >
            Try again
          </Button>
        </div>
      )}

      {status === 'success' && data && (
        <>
          <p className="text-sm font-medium">
            {data.courseCode ?? 'Course'}
            {' · '}
            {components[data.componentType] ?? data.componentType}
          </p>

          {!data.isPublished && (
            <p role="status" className="text-sm text-destructive">
              This offering is unpublished.
              Its groups are unavailable for replacement.
            </p>
          )}

          {!data.requestSlotStillAssigned && (
            <p role="status" className="text-sm text-muted-foreground">
              The original requested slot is no longer assigned.
              This comparison shows the student's current group.
            </p>
          )}

          <Table>
            <TableCaption>
              Group seats equal the smallest remaining count across
              its meetings. Clashes are checked against the timetable
              after removing the outgoing group. Availability must be
              checked again when approving a change.
            </TableCaption>

            <TableHeader>
              <TableRow>
                <TableHead scope="col">Group</TableHead>
                <TableHead scope="col">Meetings</TableHead>
                <TableHead scope="col">Seats left</TableHead>
                <TableHead scope="col">Timetable clashes</TableHead>
                <TableHead scope="col">Availability</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              <ComparisonRow
                group={data.currentGroup}
                current
              />

              {data.alternatives.map((group) => (
                <ComparisonRow
                  key={group.groupNumber}
                  group={group}
                />
              ))}
            </TableBody>
          </Table>

          {data.alternatives.length === 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              No other groups exist for this component in the selected
              offering.
            </p>
          )}
        </>
      )}
            {request?.status === 'PENDING' && (
        <StaffSlotChangeDecisionForm
          request={request}
          comparison={status === 'success' ? data : null}
          onDecided={onDecided}
          onPendingChange={onPendingChange}
          onReloadRequest={onReloadRequest}
        />
      )}
    </section>
  );
}