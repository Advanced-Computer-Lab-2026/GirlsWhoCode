import { MOCHI_LIMITS, objectIdSchema, pendingActionSchema } from '../contracts.js';
import { toolContextSchema } from '../toolContracts.js';
import { ACTION_DEFINITIONS } from './actionContracts.js';
import { createActionStore } from './actionStore.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const previewSchema = pendingActionSchema.pick({ title: true, summary: true, details: true });

function identity(context) {
    const parsed = toolContextSchema.safeParse(context);
    if (!parsed.success || (parsed.data.actor === 'advising_student' && !parsed.data.studentId)) {
        fail(403, 'FORBIDDEN', 'Valid authenticated action context is required.');
    }
    if (!['advising_student', 'administrator'].includes(parsed.data.actor)) {
        fail(403, 'FORBIDDEN', 'Academic actions are not available to this role.');
    }
    return parsed.data;
}

function scopeFor(context, actionId) {
    const id = objectIdSchema.safeParse(actionId);
    if (!id.success) fail(400, 'VALIDATION_ERROR', 'Invalid action ID.');
    return { _id: id.data, ownerId: context.id, conversationId: context.conversationId,
        actor: context.actor, studentId: context.studentId ?? null };
}

function toPreview(record) {
    return pendingActionSchema.parse({
        id: String(record._id), type: record.type, title: record.title,
        summary: record.summary, details: record.details.map(({ label, value }) => ({ label, value })),
        status: record.status, expiresAt: new Date(record.expiresAt).toISOString(),
    });
}

// validatePreview is a trusted server-side, READ-ONLY domain adapter. No
// production proposal tools are enabled until that adapter is implemented.
export function createProposalService({
    store = createActionStore(), verifyConversation, validatePreview, executeAction, clock = () => new Date(),
} = {}) {
    if (typeof verifyConversation !== 'function' || typeof validatePreview !== 'function') {
        throw new TypeError('Conversation ownership and domain preview validation are required.');
    }
    async function authorize(context) {
        const user = identity(context);
        if (await verifyConversation(user) !== true) fail(404, 'NOT_FOUND', 'Conversation not found.');
        return user;
    }
    async function current(scope) {
        let record = await store.findOwned(scope);
        if (!record) fail(404, 'NOT_FOUND', 'Action not found.');
        const now = clock();
        // Avoid unnecessary write queries during ordinary history replay.
        if (record.status === 'REVALIDATING' && new Date(record.expiresAt) <= now) {
            record = await store.expireRevalidating?.(scope, now) ?? await store.findOwned(scope);
        } else if (record.status === 'EXECUTING' && record.execution?.atomic === true
            && new Date(record.execution.startedAt).getTime() <= now.getTime() - 5 * 60000) {
            record = await store.reconcileInterrupted?.(scope, now) ?? await store.findOwned(scope);
        }
        if (!record) fail(404, 'NOT_FOUND', 'Action not found.');
        // Never render an expired pending snapshot, even at a clock boundary.
        if (record.status === 'PENDING' && new Date(record.expiresAt) <= clock()) {
            const expired = await store.expire(scope, clock()) ?? await store.findOwned(scope);
            if (!expired || expired.status === 'PENDING') fail(409, 'ACTION_EXPIRED', 'Action has expired.');
            return expired;
        }
        return record;
    }
    return Object.freeze({
        async propose({ context, type, args, signal }) {
            const user = await authorize(context);
            const definition = Object.hasOwn(ACTION_DEFINITIONS, type) ? ACTION_DEFINITIONS[type] : null;
            if (!definition || definition.actor !== user.actor) fail(403, 'FORBIDDEN', 'This action is not available to you.');
            const parsed = definition.schema.safeParse(args);
            if (!parsed.success) fail(400, 'VALIDATION_ERROR', 'Invalid action arguments.');
            signal?.throwIfAborted();
            const preview = previewSchema.parse(await validatePreview({ context: user, type, args: parsed.data, signal }));
            signal?.throwIfAborted();
            const now = clock();
            const record = await store.create({
                ownerId: user.id, conversationId: user.conversationId, actor: user.actor,
                studentId: user.studentId ?? null, type, args: parsed.data, ...preview,
                status: 'PENDING', expiresAt: new Date(now.getTime() + MOCHI_LIMITS.ACTION_EXPIRY_MINUTES * 60000),
            }, now);
            return toPreview(record);
        },
        async read({ context, actionId }) {
            const user = await authorize(context);
            return toPreview(await current(scopeFor(user, actionId)));
        },
        async confirm({ context, actionId }) {
            const user = await authorize(context);
            if (typeof executeAction !== 'function') fail(503, 'LLM_UNAVAILABLE', 'Academic action execution is unavailable.');
            const scope = scopeFor(user, actionId);
            const claimed = await store.claim(scope, clock());
            if (!claimed) {
                const record = await current(scope);
                if (record.status === 'EXPIRED') fail(410, 'ACTION_EXPIRED', 'Action has expired.');
                // Terminal outcomes may be replayed, never executed again.
                if (['SUCCEEDED', 'FAILED'].includes(record.status)) return toPreview(record);
                fail(409, 'ACTION_CONFLICT', 'This action cannot be confirmed again.');
            }
            async function finish(expected, status, outcomeCode, affectedRecordIds = [], session) {
                const record = await store.finish(scope, expected, status, {
                    finishedAt: clock(), outcomeCode, affectedRecordIds,
                }, session);
                if (!record) fail(409, 'ACTION_CONFLICT', 'The action outcome could not be recorded.');
                return toPreview(record);
            }
            const definition = Object.hasOwn(ACTION_DEFINITIONS, claimed.type) ? ACTION_DEFINITIONS[claimed.type] : null;
            const parsed = definition?.schema.safeParse(claimed.args);
            if (definition?.actor !== user.actor || !parsed?.success) {
                return finish('REVALIDATING', 'FAILED', 'INVALID_STORED_ACTION');
            }
            // Read-only preflight. The execution handler MUST also revalidate
            // inside its domain mutation boundary to avoid a check/write race.
            try {
                await authorize(user);
                const fresh = previewSchema.parse(await validatePreview({ context: user, type: claimed.type, args: parsed.data }));
                const previous = { title: claimed.title, summary: claimed.summary,
                    details: claimed.details.map(({ label, value }) => ({ label, value })) };
                if (JSON.stringify(fresh) !== JSON.stringify(previous)) {
                    return finish('REVALIDATING', 'FAILED', 'PREVIEW_CHANGED');
                }
            } catch {
                return finish('REVALIDATING', 'FAILED', 'REVALIDATION_FAILED');
            }
            const started = await store.begin(scope, clock(), typeof store.transaction === 'function');
            if (!started) {
                const record = await current(scope);
                if (record.status === 'EXPIRED') return toPreview(record);
                return finish('REVALIDATING', 'EXPIRED', 'ACTION_EXPIRED');
            }
            // Any thrown/invalid execution outcome is uncertain: never retry it
            // or report failure/success as a fact. Keep EXECUTING for reconciliation.
            async function uncertain() {
                // Preserve the execution claim even if writing the audit marker fails.
                // Never expose raw domain errors or re-execute an ambiguous operation.
                try {
                    // The commit response may have been lost after a successful
                    // transaction. Return only an authoritative terminal record.
                    const record = await store.findOwned(scope);
                    if (record && ['SUCCEEDED', 'FAILED'].includes(record.status)) return toPreview(record);
                    await store.markUncertain(scope, clock());
                } catch { /* claim remains locked */ }
                fail(503, 'ACTION_CONFLICT', 'Action outcome is uncertain. Do not retry; check the academic record.');
            }
            // In production the domain writes and terminal audit share one transaction.
            // A definite rejection must abort the transaction before recording failure.
            const rejected = new Error("Domain rejected action");
            const execute = async session => {
                if (session) {
                    const active = await store.findOwned(scope, session);
                    if (active?.status !== 'EXECUTING' || active.execution?.atomic !== true) {
                        throw new Error('Execution claim no longer active');
                    }
                }
                const outcome = await executeAction({ context: user, type: claimed.type,
                    args: parsed.data, actionId: String(claimed._id), session,
                    expectedPreview: { title: claimed.title, summary: claimed.summary,
                        details: claimed.details.map(({ label, value }) => ({ label, value })) } });
                if (outcome?.success === true && Array.isArray(outcome.affectedRecordIds)
                    && outcome.affectedRecordIds.length > 0
                    && outcome.affectedRecordIds.length <= 100
                    && outcome.affectedRecordIds.every(id => objectIdSchema.safeParse(id).success)) {
                    return finish('EXECUTING', 'SUCCEEDED', 'DOMAIN_CONFIRMED', outcome.affectedRecordIds, session);
                }
                // A definite rejection still aborts the transaction (the domain
                // adapter may have acquired locks or performed preparatory writes).
                if (outcome?.success === false && outcome.noMutation === true) throw rejected;
                throw new Error('Unverified domain outcome');
            };
            try {
                return await (store.transaction ? store.transaction(execute) : execute());
            } catch (error) {
                if (error === rejected) {
                    try { return await finish('EXECUTING', 'FAILED', 'DOMAIN_REJECTED'); }
                    catch { return uncertain(); }
                }
                return uncertain();
            }
        },
        async cancel({ context, actionId }) {
            const user = await authorize(context);
            const scope = scopeFor(user, actionId);
            const record = await store.cancel(scope, clock()) ?? await current(scope);
            if (record.status === 'EXPIRED') fail(410, 'ACTION_EXPIRED', 'Action has expired.');
            if (record.status !== 'CANCELLED') fail(409, 'ACTION_CONFLICT', 'This action cannot be cancelled.');
            return toPreview(record);
        },
    });
}
