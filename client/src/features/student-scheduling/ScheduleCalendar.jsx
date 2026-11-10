import { Trash2 } from 'lucide-react';
import { WEEKDAYS } from '@/lib/weekdays';

function formatMinute(value) {
    const hour = Math.floor(value / 60);
    const minute = value % 60;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function intervalKey(slot) {
    return `${slot.startMinute}-${slot.endMinute}`;
}

function formatTitleCase(value) {
    if (!value) return '';
    return String(value)
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
}

export function ScheduleCalendar({ schedule, onRemoveSlot, removalPending = false }) {
    if (!schedule) return null;

    const daysOff = new Set(schedule.daysOff ?? []);
    const scheduleLabel = schedule.state
        ? formatTitleCase(schedule.state)
        : 'Weekly Schedule';

    const courses = schedule.courses ?? [];

    const intervals = [...new Map(
        courses.flatMap((course) =>
            (course.slots ?? []).map((slot) => [
                intervalKey(slot),
                {
                    startMinute: slot.startMinute,
                    endMinute: slot.endMinute,
                },
            ])
        )
    ).values()].sort(
        (left, right) =>
            left.startMinute - right.startMinute ||
            left.endMinute - right.endMinute
    );

    const daysOffLabel = schedule.daysOff?.length
        ? schedule.daysOff
            .map(
                (day) =>
                    WEEKDAYS.find((item) => item.value === day)?.label ??
                    `Day ${day}`
            )
            .join(', ')
        : 'None';

    return (
        <section
            aria-label="Weekly schedule"
            className="space-y-4 rounded-xl border border-border bg-card p-5 print:border-0 print:p-0 print:shadow-none"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold">
                        Weekly Schedule
                    </h2>

                    <p className="mt-1 text-sm text-muted-foreground">
                        {courses.length} course
                        {courses.length === 1 ? '' : 's'} · {scheduleLabel}
                    </p>
                </div>

                <div className="rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="font-medium">Days Off:</span>{' '}
                    <span className="text-muted-foreground">
                        {daysOffLabel}
                    </span>
                </div>
            </div>

            <div className="overflow-x-auto print:overflow-visible rounded-lg border border-border">
                <table className="w-full min-w-[900px] print:min-w-0 table-fixed border-collapse text-left">
                    <thead>
                        <tr className="bg-muted/40">
                            <th
                                scope="col"
                                className="w-32 border-b border-r border-border px-4 py-3 text-sm font-semibold"
                            >
                                Day
                            </th>

                            {intervals.map((interval) => (
                                <th
                                    key={`${interval.startMinute}-${interval.endMinute}`}
                                    scope="col"
                                    className="min-w-44 border-b border-r border-border px-3 py-3 text-center text-sm font-semibold tabular-nums last:border-r-0"
                                >
                                    {formatMinute(interval.startMinute)}–
                                    {formatMinute(interval.endMinute)}
                                </th>
                            ))}

                            {!intervals.length && (
                                <th
                                    scope="col"
                                    className="border-b border-border px-4 py-3 text-sm font-semibold"
                                >
                                    Schedule
                                </th>
                            )}
                        </tr>
                    </thead>

                    <tbody>
                        {WEEKDAYS.map((day) => {
                            const daySlots = courses.flatMap((course) =>
                                (course.slots ?? [])
                                    .filter((slot) => slot.day === day.value)
                                    .map((slot) => ({
                                        ...slot,
                                        course,
                                    }))
                            );

                            const isDayOff =
                                daysOff.has(day.value) &&
                                daySlots.length === 0;

                            return (
                                <tr
                                    key={day.value}
                                    className="align-top"
                                >
                                    <th
                                        scope="row"
                                        className="border-b border-r border-border bg-muted/20 px-4 py-3 text-sm font-semibold"
                                    >
                                        {day.label}
                                    </th>

                                    {intervals.length ? (
                                        isDayOff ? (
                                            <td
                                                colSpan={intervals.length}
                                                className="border-b border-border bg-muted/20 px-4 py-6 text-center text-sm font-medium text-muted-foreground"
                                            >
                                                Day Off
                                            </td>
                                        ) : (
                                            intervals.map((interval) => {
                                                const items = daySlots.filter(
                                                    (slot) =>
                                                        intervalKey(slot) ===
                                                        `${interval.startMinute}-${interval.endMinute}`
                                                );

                                                return (
                                                    <td
                                                        key={`${day.value}-${interval.startMinute}-${interval.endMinute}`}
                                                        className="h-24 min-w-44 border-b border-r border-border p-2 last:border-r-0"
                                                    >
                                                        <div className="space-y-2">
                                                            {items.map((item) => (
                                                                <article
                                                                    key={`${item.course.courseOfferingId}-${item.slotId}`}
                                                                    className="rounded-lg border border-border bg-background p-3 shadow-xs"
                                                                >
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <p className="text-sm font-semibold leading-tight">
                                                                            {item.course.courseCode}
                                                                        </p>
                                                                        {onRemoveSlot && schedule.state === 'DRAFT' && (
                                                                            <button
                                                                                type="button"
                                                                                aria-label={`Remove ${item.course.courseCode} ${formatTitleCase(item.type)} Group ${item.groupNumber}`}
                                                                                title="Remove assigned group"
                                                                                disabled={removalPending}
                                                                                onClick={() => onRemoveSlot(item)}
                                                                                className="rounded-md p-1 text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 print:hidden"
                                                                            >
                                                                                <Trash2 className="size-4" aria-hidden="true" />
                                                                            </button>
                                                                        )}
                                                                    </div>

                                                                    <p className="mt-1 text-xs leading-snug text-muted-foreground">
                                                                        {item.course.courseName}
                                                                    </p>

                                                                    <div className="mt-3 space-y-1 text-xs">
                                                                        <p className="font-medium capitalize">
                                                                            {item.type.toLowerCase()} · Group {item.groupNumber}
                                                                        </p>

                                                                        <p className="text-muted-foreground">
                                                                            Room {item.room}
                                                                        </p>
                                                                    </div>
                                                                </article>
                                                            ))}

                                                            {!items.length && (
                                                                <span className="text-sm text-muted-foreground">
                                                                    —
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                );
                                            })
                                        )
                                    ) : (
                                        <td className="border-b border-border px-4 py-4 text-sm text-muted-foreground">
                                            {daysOff.has(day.value)
                                                ? 'Day Off'
                                                : 'No scheduled classes'}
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
                <details
                    key={course.courseOfferingId}
                    className="rounded-lg border border-border bg-card p-4"
                >
                    <summary className="cursor-pointer font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {course.courseCode} · {course.courseName}
                    </summary>

                    <ul className="mt-3 space-y-2 text-sm">
                        {course.slots.map((slot) => (
                            <li
                                key={slot.slotId}
                                className="text-muted-foreground"
                            >
                                {WEEKDAYS.find(
                                    (day) => day.value === slot.day
                                )?.label ?? `Day ${slot.day}`}
                                , {formatMinute(slot.startMinute)}–
                                {formatMinute(slot.endMinute)} ·{' '}
                                {formatTitleCase(slot.type)} · Group{' '}
                                {slot.groupNumber} · Room {slot.room}
                            </li>
                        ))}
                    </ul>
                </details>
            ))}
        </div>
    );
}