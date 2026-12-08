import { MOCHI_ACTION_STATUSES, objectIdSchema } from '../contracts.js';

// The pending-action document is the authoritative audit ledger. Its immutable
// owner, actor, conversation and operation identify every event without copying
// private arguments or creating a second, potentially inconsistent record.
const codes = Object.freeze({
    PENDING: ['PROPOSED'],
    REVALIDATING: ['CONFIRMED'],
    EXECUTING: ['EXECUTION_STARTED', 'OUTCOME_UNCERTAIN'],
    SUCCEEDED: ['DOMAIN_CONFIRMED'],
    FAILED: ['INVALID_STORED_ACTION', 'PREVIEW_CHANGED', 'REVALIDATION_FAILED', 'DOMAIN_REJECTED', 'EXECUTION_INTERRUPTED'],
    CANCELLED: ['USER_CANCELLED'],
    EXPIRED: ['ACTION_EXPIRED'],
});

export function auditEvent(status, code, at, affectedRecordIds = []) {
    if (!MOCHI_ACTION_STATUSES.includes(status) || !codes[status]?.includes(code)
        || !(at instanceof Date) || !Number.isFinite(at.getTime())
        || !Array.isArray(affectedRecordIds) || affectedRecordIds.length > 100
        || !affectedRecordIds.every(id => objectIdSchema.safeParse(id).success)
        || (status === 'SUCCEEDED' ? affectedRecordIds.length === 0 : affectedRecordIds.length !== 0)) {
        throw new TypeError('Invalid action audit event.');
    }
    return { status, code, at, affectedRecordIds: [...affectedRecordIds] };
}
