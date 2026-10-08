const WEEKDAYS = [
    { value: 1, label: 'Saturday' },
    { value: 2, label: 'Sunday' },
    { value: 3, label: 'Monday' },
    { value: 4, label: 'Tuesday' },
    { value: 5, label: 'Wednesday' },
    { value: 6, label: 'Thursday' },
    { value: 7, label: 'Friday' },
];

function formatMinute(value) {
    const hour = Math.floor(value / 60);
    const minute = value % 60;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function intervalKey(slot) {
    return `${slot.startMinute}-${slot.endMinute}`;
}

export function ScheduleCalendar({ schedule }) {
    if (!schedule) return null;

    const daysOff = new Set(schedule.daysOff ?? []);
    const scheduleLabel = schedule.state
        ? schedule.state.replaceAll('_', ' ').toLowerCase()
        : 'weekly schedule';
    const courses = schedule.courses ?? [];
    const intervals = [...new Map(
        courses.flatMap((course) => (course.slots ?? []).map((slot) => [
            intervalKey(slot),
            { startMinute: slot.startMinute, endMinute: slot.endMinute },
        ])),
    ).values()].sort((left, right) => left.startMinute - right.startMinute || left.endMinute - right.endMinute);

    return (
        <section aria-label="Weekly schedule" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold">Weekly schedule</h2>
                    <p className="text-sm text-muted-foreground">
                        {courses.length} courses · {scheduleLabel}
                    </p>
                </div>
                <p className="rounded-full bg-secondary px-3 py-1 text-sm">
                    Days off: {schedule.daysOff?.length
                        ? schedule.daysOff.map((day) => WEEKDAYS.find((item) => item.value === day)?.label ?? `Day ${day}`).join(', ')
                        : 'None'}
                </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[900px] table-fixed border-collapse text-left">
                    <thead>
                        <tr className="bg-muted/40">
                            <th scope="col" className="w-32 border-b border-r border-border px-4 py-3 text-sm font-semibold">
                                Day
                            </th>
                            {intervals.map((interval) => (
                                <th
                                    key={`${interval.startMinute}-${interval.endMinute}`}
                                    scope="col"
                                    className="min-w-44 border-b border-r border-border px-3 py-3 text-center text-sm font-semibold tabular-nums last:border-r-0"
                                >
                                    {formatMinute(interval.startMinute)}–{formatMinute(interval.endMinute)}
                                </th>
                            ))}
                            {!intervals.length && (
                                <th scope="col" className="border-b border-border px-4 py-3 text-sm font-semibold">
                                    Schedule
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {WEEKDAYS.map((day) => {
                            const daySlots = courses.flatMap((course) => (course.slots ?? [])
                                .filter((slot) => slot.day === day.value)
                                .map((slot) => ({ ...slot, course }))
                            );

                            return (
                                <tr key={day.value} className="align-top">
                                    <th scope="row" className="border-b border-r border-border bg-muted/20 px-4 py-3 text-sm font-semibold">
                                        {day.label}
                                    </th>
                                    {intervals.length ? (
                                        daysOff.has(day.value) && daySlots.length === 0 ? (
                                            <td colSpan={intervals.length} className="border-b border-border px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                                                Day off
                                            </td>
                                        ) : intervals.map((interval) => {
                                            const items = daySlots.filter((slot) => intervalKey(slot) === `${interval.startMinute}-${interval.endMinute}`);
                                            return (
                                                <td key={`${day.value}-${interval.startMinute}-${interval.endMinute}`} className="h-24 min-w-44 border-b border-r border-border p-2 last:border-r-0">
                                                    <div className="space-y-2">
                                                        {items.map((item) => (
                                                            <article key={`${item.course.courseOfferingId}-${item.slotId}`} className="rounded-md border border-border bg-card p-2.5 shadow-xs">
                                                                <p className="text-sm font-semibold leading-tight">{item.course.courseCode}</p>
                                                                <p className="mt-1 text-xs leading-snug text-muted-foreground">{item.course.courseName}</p>
                                                                <p className="mt-2 text-xs font-medium">
                                                                    {item.type.toLowerCase()} · Group {item.groupNumber}
                                                                </p>
                                                                <p className="text-xs text-muted-foreground">{item.room}</p>
                                                            </article>
                                                        ))}
                                                        {!items.length && <span className="text-sm text-muted-foreground">—</span>}
                                                    </div>
                                                </td>
                                            );
                                        })
                                    ) : (
                                        <td className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
                                            {daysOff.has(day.value) ? 'Day off' : 'No scheduled classes'}
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

export function ScheduleCourseList({ courses }) {
    return (
        <div className="space-y-3">
            {courses.map((course) => (
                <details key={course.courseOfferingId} className="rounded-lg border border-border bg-background p-4">
                    <summary className="cursor-pointer font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {course.courseCode} · {course.courseName}
                    </summary>
                    <ul className="mt-3 space-y-2 text-sm">
                        {course.slots.map((slot) => (
                            <li key={slot.slotId} className="text-muted-foreground">
                                {WEEKDAYS.find((day) => day.value === slot.day)?.label ?? `Day ${slot.day}`}, {formatMinute(slot.startMinute)}–{formatMinute(slot.endMinute)} · {slot.type.toLowerCase()} · Group {slot.groupNumber} · {slot.room}
                            </li>
                        ))}
                    </ul>
                </details>
            ))}
        </div>
    );
}
