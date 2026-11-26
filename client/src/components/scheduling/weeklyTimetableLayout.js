// The API uses day 1 = Monday through 7 = Sunday and minutes from midnight.
// Keep this pure so its geometry and overlap rules can be regression tested.
export const STUDENT_WEEKDAYS = Object.freeze([
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 7, label: 'Sunday', short: 'Sun' },
]);

export const TIMETABLE_PIXELS_PER_HOUR = 64;

export function formatClassTime(minute) {
  const value = Number(minute);
  if (!Number.isFinite(value)) return 'Time unavailable';
  const hh = Math.floor(value / 60);
  return `${String(hh).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function canRequestAdvisingSlotChange(schedule, advisingDeadline, todayKey) {
  if (schedule?.state !== 'READY_FOR_STUDENT_REVIEW' || !advisingDeadline) return false;
  const date = String(advisingDeadline).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const now = todayKey ?? (() => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const byType = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${byType.year}-${byType.month}-${byType.day}`;
  })();
  return now <= date;
}

export function buildStudentTimetable(schedule, timeBounds) {
  const courses = Array.isArray(schedule?.courses) ? schedule.courses : [];
  const events = courses.flatMap((course, courseIndex) =>
    (Array.isArray(course.slots) ? course.slots : []).flatMap((slot, slotIndex) => {
      const day = Number(slot.day);
      const startMinute = Number(slot.startMinute);
      const endMinute = Number(slot.endMinute);
      if (!Number.isInteger(day) || day < 1 || day > 7 ||
          !Number.isFinite(startMinute) || !Number.isFinite(endMinute) ||
          startMinute < 0 || endMinute > 1440 || endMinute <= startMinute) return [];
      return [{
        ...slot,
        day, startMinute, endMinute,
        courseCode: course.courseCode || 'Course',
        courseName: course.courseName || 'Course details unavailable',
        courseOfferingId: course.courseOfferingId,
        key: `${course.courseOfferingId || courseIndex}:${slot.slotId || slotIndex}`,
        lane: 0, lanes: 1,
      }];
    })
  );

  // Position overlapping classes side by side, never on top of each other.
  for (const day of STUDENT_WEEKDAYS) {
    const items = events.filter(event => event.day === day.value)
      .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
    let group = [];
    let groupEnd = -1;
    const finalize = () => {
      if (!group.length) return;
      const laneEnds = [];
      for (const event of group) {
        let lane = laneEnds.findIndex(end => end <= event.startMinute);
        if (lane === -1) { lane = laneEnds.length; laneEnds.push(event.endMinute); }
        else laneEnds[lane] = event.endMinute;
        event.lane = lane;
      }
      for (const event of group) event.lanes = laneEnds.length;
    };
    for (const event of items) {
      if (group.length && event.startMinute >= groupEnd) { finalize(); group = []; groupEnd = -1; }
      group.push(event);
      groupEnd = Math.max(groupEnd, event.endMinute);
    }
    finalize();
  }

  const earliest = timeBounds ? Math.min(timeBounds.startMinute, ...events.map(e => e.startMinute)) : events.length ? Math.min(...events.map(e => e.startMinute)) : 8 * 60;
  const latest = timeBounds ? Math.max(timeBounds.endMinute, ...events.map(e => e.endMinute)) : events.length ? Math.max(...events.map(e => e.endMinute)) : 10 * 60;
  const startMinute = Math.max(0, Math.floor(earliest / 60) * 60);
  const endMinute = Math.min(1440, Math.max(startMinute + 60, Math.ceil(latest / 60) * 60));
  const height = ((endMinute - startMinute) / 60) * TIMETABLE_PIXELS_PER_HOUR;
  const hours = Array.from({ length: Math.ceil((endMinute - startMinute) / 60) + 1 }, (_, index) => startMinute + index * 60);
  const daysOff = new Set(schedule?.daysOff ?? []);
  return {
    events,
    startMinute,
    endMinute,
    height,
    hours,
    days: STUDENT_WEEKDAYS.map(day => ({
      ...day,
      events: events.filter(event => event.day === day.value)
        .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute),
      isDayOff: daysOff.has(day.value) && !events.some(event => event.day === day.value),
    })),
  };
}

// Compact builder geometry uses the same minute axis for cells and events.
export function compactBuilderGeometry(layout) {
  const pixelsPerHour = 36;
  const position = minute => (minute - layout.startMinute) / 60 * pixelsPerHour;
  const blocks = [];
  for (let start = layout.startMinute; start < layout.endMinute; start += 120) {
    const end = Math.min(start + 120, layout.endMinute);
    blocks.push({ start, end, top: position(start), height: position(end) - position(start) });
  }
  return { blocks, height: position(layout.endMinute), position, event: slot => ({ top: position(slot.startMinute), height: position(slot.endMinute) - position(slot.startMinute) }) };
}
