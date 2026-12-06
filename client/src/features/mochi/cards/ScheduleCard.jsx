export default function ScheduleCard({ sessions }) {
    if (!sessions.length) return <p className="mochi-card-empty">No sessions in this example.</p>;
    return (
        <ul className="mochi-card-rows">
            {sessions.map(({ day, start, end, course, location }, index) => (
                <li key={index}>
                    <strong>{course}</strong>
                    <div className="mochi-card-muted">{day} · {start}–{end} · {location}</div>
                </li>
            ))}
        </ul>
    );
}
