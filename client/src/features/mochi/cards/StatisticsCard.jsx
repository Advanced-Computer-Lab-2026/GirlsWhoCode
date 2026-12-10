const formatCount = new Intl.NumberFormat('en');

export default function StatisticsCard({ metrics, students }) {
    if (!metrics.length && !students) return <p className="mochi-card-empty">No statistics available.</p>;
    return (
        <>
        <dl className="mochi-card-metrics">
            {metrics.map(({ label, value }, index) => (
                <div key={index}>
                    <dt>{label}</dt>
                    <dd>{formatCount.format(value)}</dd>
                </div>
            ))}
        </dl>
        {students && (
            <div>
                <p className="mochi-card-muted">Showing {students.rows.length} of {students.total} students</p>
                <ul className="mochi-card-list">
                    {students.rows.map((student, index) => (
                        <li key={index}>
                            <strong>{student.fullName ?? 'Name unavailable'}</strong>
                            <p>{student.studentNumber ?? 'Student number unavailable'}</p>
                            <p className="mochi-card-muted">{student.blockingStep ? student.blockingStep.replaceAll('_', ' ') : 'No blocking step recorded'}</p>
                        </li>
                    ))}
                </ul>
                {students.total > students.rows.length && <p className="mochi-card-muted">Ask for another page or a specific student to view more.</p>}
            </div>
        )}
        </>
    );
}
