const formatCount = new Intl.NumberFormat('en');

export default function StatisticsCard({ metrics }) {
    if (!metrics.length) return <p className="mochi-card-empty">No statistics available in this example.</p>;
    return (
        <dl className="mochi-card-metrics">
            {metrics.map(({ label, value }, index) => (
                <div key={index}>
                    <dt>{label}</dt>
                    <dd>{formatCount.format(value)}</dd>
                </div>
            ))}
        </dl>
    );
}
