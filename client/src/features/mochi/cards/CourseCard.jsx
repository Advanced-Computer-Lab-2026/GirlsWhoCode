export default function CourseCard({ courses }) {
    if (!courses.length) return <p className="mochi-card-empty">No registered courses in this example.</p>;
    return (
        <ul className="mochi-card-rows">
            {courses.map(({ code, name, credits }, index) => (
                <li key={index}>
                    <strong>{name}</strong>
                    <div className="mochi-card-muted">{code} · {credits} {credits === 1 ? 'credit' : 'credits'}</div>
                </li>
            ))}
        </ul>
    );
}
