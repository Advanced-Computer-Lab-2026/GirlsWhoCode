import { displayStatus } from '../advising-directory/presentation.js';

const tones = new Map([
    ...['APPROVED', 'PAID', 'COMPLETED', 'SUCCEEDED', 'MATCHED', 'ACTIVE', 'ENROLLED', 'ELIGIBLE', 'GOOD_ACADEMIC_STANDING', 'GOOD_STANDING'].map(status => [status, 'success']),
    ...['REJECTED', 'FAILED', 'INELIGIBLE'].map(status => [status, 'danger']),
    ...['PENDING', 'SUBMITTED', 'OPEN', 'PAYMENT_PENDING', 'PENDING_APPROVAL', 'AWAITING_PAYMENT_CHOICE', 'PROBATION', 'ACADEMIC_PROBATION'].map(status => [status, 'warning']),
    ['DEFERRED_TO_NEXT_INSTALLMENT', 'deferred'],
    ['REFUNDED', 'refunded'],
]);

export function WorkspaceStatus({ value, label = displayStatus(value) }) {
    if (!value) return label;
    const tone = tones.get(String(value).toUpperCase()) ?? 'neutral';
    return <span className={`coordinator-advising-status acl-status-tone--${tone}`} data-tone={tone}>{label}</span>;
}

export function CreditUtilization({ assigned, limit, exceeded }) {
    if (!(limit > 0)) return <div className="coordinator-advising-credit-track" aria-hidden="true" />;
    return <progress className="coordinator-advising-credit-track" data-over-limit={exceeded || undefined}
        value={Math.min(limit, Math.max(0, assigned))} max={limit}
        aria-label={`Credit utilization: ${assigned} of ${limit} credits`} />;
}

