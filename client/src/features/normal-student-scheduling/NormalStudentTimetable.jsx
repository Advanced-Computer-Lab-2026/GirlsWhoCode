import { useState } from 'react';
import { WeeklyTimetable } from '../../components/scheduling/WeeklyTimetable.jsx';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../../components/ui/dialog.jsx';
import { formatClassTime, STUDENT_WEEKDAYS } from '../../components/scheduling/weeklyTimetableLayout.js';
import { getRoomName, SwapPreviewTimetable } from './SwapPreviewTimetable.jsx';

export function NormalStudentTimetable({ schedule, title, onRetry, toolbar, showRooms = false }) {
  const [details, setDetails] = useState(null);
  const slot = details?.slot;
  const day = STUDENT_WEEKDAYS.find(item => item.value === slot?.day);
  const room = showRooms ? getRoomName(slot?.room) || 'Unavailable' : slot?.room || 'TBA';
  const selectClass = event => setDetails({ slot: event, opener: document.activeElement, open: true });

  return (
    <>
      {showRooms
        ? <SwapPreviewTimetable schedule={schedule} title={title} onSelect={selectClass} />
        : <WeeklyTimetable toolbar={toolbar} schedule={schedule} title={title} onRetry={onRetry} onSelectEvent={selectClass} />}
      <Dialog open={Boolean(details?.open)} onOpenChange={open => setDetails(current => current && { ...current, open })}>
        {slot && (
          <DialogContent className="text-[color:var(--guc-schedule-ink)]" finalFocus={() => details.opener?.isConnected ? details.opener : null}>
            <DialogHeader>
              <DialogTitle>{slot.courseCode}</DialogTitle>
              <DialogDescription>{slot.courseName}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="font-semibold">When</dt><dd>{day?.label} · {formatClassTime(slot.startMinute)}–{formatClassTime(slot.endMinute)}</dd>
              <dt className="font-semibold">Class type</dt><dd className="capitalize">{String(slot.type ?? 'Class').toLowerCase()}</dd>
              <dt className="font-semibold">Group</dt><dd>{slot.groupNumber ?? 'Unavailable'}</dd>
              <dt className="font-semibold">Room</dt><dd className="[overflow-wrap:anywhere]">{room}</dd>
            </dl>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
