import { useId, useLayoutEffect, useRef } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button.jsx';
import { Card } from '../../../components/ui/card.jsx';
import { actionTypes, previewForRole } from './actionPreviewData.js';

const cairoTime = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
});

const statusText = {
    PENDING: 'Pending your decision',
    REVALIDATING: 'Revalidating fictional proposal…',
    EXECUTING: 'Executing simulated action…',
    SUCCEEDED: 'Simulated action succeeded.',
    FAILED: 'Simulated action failed.',
    CANCELLED: 'Fictional proposal cancelled.',
    EXPIRED: 'Fictional proposal expired.',
};

const requestText = {
    confirming: 'Confirming fictional proposal…',
    cancelling: 'Cancelling fictional proposal…',
    conflict: 'The fictional proposal changed. Reopen it from History to check its status.',
    unknown: 'The simulated outcome is unknown. Reopen it from History to check its status.',
};

const liveStatuses = {
    PENDING: statusText.PENDING,
    REVALIDATING: 'Checking the proposal again?',
    EXECUTING: 'The action is being processed or its outcome is uncertain. Check the academic record before trying again.',
    SUCCEEDED: 'The academic action succeeded.',
    FAILED: 'The academic action was rejected.',
    CANCELLED: 'Proposal cancelled.',
    EXPIRED: 'Proposal expired.',
};

const liveRequests = {
    confirming: 'Confirming proposal?',
    cancelling: 'Cancelling proposal?',
    conflict: 'The proposal changed. Reopen it from History to check its status.',
    unknown: 'The outcome is uncertain. Reopen History and check the academic record before trying again.',
    unavailable: 'This proposal is no longer available to you.',
};

function describeStatus(action, phase, pastExpiry, preview) {
    const statuses = preview ? statusText : liveStatuses;
    const requests = preview ? requestText : liveRequests;
    if (['unknown', 'conflict', 'unavailable'].includes(phase)) return requests[phase] ?? liveRequests[phase];
    if (action.status !== 'PENDING') return statuses[action.status];
    if (phase !== 'idle') return requests[phase];
    return pastExpiry ? 'Past the displayed expiry time.' : statuses.PENDING;
}

export default function MochiActionConfirmation({
    action: candidate, role, preview = true, actionable = false, blocked = false, phase = 'idle', pastExpiry = false, onOperate,
}) {
    const titleId = useId();
    const statusRef = useRef(null);
    const restoreStatusFocus = useRef(null);
    const action = previewForRole(candidate, role);
    const showControls = action?.status === 'PENDING' && actionable && !pastExpiry
        && ['idle', 'confirming', 'cancelling'].includes(phase);

    useLayoutEffect(() => {
        if (restoreStatusFocus.current && (!showControls || blocked)) {
            const previous = restoreStatusFocus.current;
            restoreStatusFocus.current = null;
            // Avoid taking focus back if the user moved it during the request.
            if (document.activeElement === document.body || document.activeElement === previous) statusRef.current?.focus();
        }
    }, [showControls, blocked]);

    if (!action) return null;
    const canOperate = showControls && !blocked && phase === 'idle' && Boolean(onOperate);
    function operate(operation, event) {
        if (!canOperate) return;
        restoreStatusFocus.current = document.activeElement === event.currentTarget ? event.currentTarget : null;
        onOperate(operation);
    }

    return (
        <section className="mochi-action-preview" aria-labelledby={titleId}>
            <Card size="sm" className="mochi-action-card">
                <div className="mochi-action-heading">
                    <ClipboardCheck size={17} aria-hidden="true" />
                    <div>
                        <p className="mochi-action-label">{preview ? 'Fictional action preview' : 'Academic action proposal'}</p>
                        <h3 id={titleId}>{action.title}</h3>
                    </div>
                </div>
                <p>{action.summary}</p>
                {action.details.length > 0 && (
                    <dl className="mochi-action-details">
                        {action.details.map(({ label, value }, index) => (
                            <div key={index}>
                                <dt>{label}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                <p className="mochi-action-expiry">
                    Expires <time dateTime={action.expiresAt}>{cairoTime.format(new Date(action.expiresAt))} Cairo</time>
                </p>
                <p
                    className="mochi-action-status" data-status={action.status}
                    ref={statusRef} tabIndex={-1} role="status" aria-atomic="true"
                >
                    {describeStatus(action, phase, pastExpiry, preview)}
                </p>
                {action.status === 'PENDING' && !actionable && <p className="mochi-action-label">Read-only proposal</p>}
                {showControls && (
                    <div className="mochi-action-buttons">
                        <Button type="button" size="sm" disabled={!canOperate} onClick={event => operate('confirm', event)}>
                            {actionTypes[action.type].confirm}
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={!canOperate} onClick={event => operate('cancel', event)}>
                            Cancel proposal
                        </Button>
                    </div>
                )}
            </Card>
        </section>
    );
}
