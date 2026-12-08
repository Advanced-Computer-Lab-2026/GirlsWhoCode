import { Badge } from '../../../components/ui/badge.jsx';

export default function RequestCard({ requests }) {
    if (!requests.length) return <p className="mochi-card-empty">No requests.</p>;
    return (
        <ul className="mochi-card-rows">
            {requests.map(({ label, submitted, status }, index) => (
                <li key={index}>
                    <div className="mochi-card-request">
                        <strong>{label}</strong>
                        <Badge variant="outline" className="mochi-card-status" data-status={status === 'Declined' ? 'Rejected' : status}>{status === 'Declined' ? 'Rejected' : status}</Badge>
                    </div>
                    <time dateTime={submitted} className="mochi-card-muted">Submitted {submitted}</time>
                </li>
            ))}
        </ul>
    );
}
