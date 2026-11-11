import { User } from '../models/User.js';
import { createInAppNotification } from './studentFeatureService.js';

// Team policy: exactly one active Coordinator. Never select an arbitrary account.
export async function resolveActiveCoordinator(session) {
    const coordinators = await User.find({ role: 'COORDINATOR', accountStatus: 'ACTIVE' })
        .select('_id').limit(2).session(session).lean();
    if (coordinators.length !== 1) {
        throw Object.assign(new Error('Exactly one active Coordinator is required to receive this submission.'), {
            status: 503,
            code: coordinators.length === 0 ? 'COORDINATOR_UNAVAILABLE' : 'COORDINATOR_AMBIGUOUS',
        });
    }
    return coordinators[0]._id;
}

export async function notifyGraduationPlanSubmitted({ planId, submissionEventId, session }) {
    if (!session || !planId || !submissionEventId) {
        throw new Error('Graduation-plan notifications require a transaction and submission event identity.');
    }
    const recipientUserId = await resolveActiveCoordinator(session);
    return createInAppNotification({
        recipientUserId,
        dedupeKey: `graduation-plan:${planId}:submitted:${submissionEventId}`,
        type: 'GRADUATION_PLAN_SUBMITTED',
        message: 'A finalized graduation plan has been submitted and requires your review.',
        relatedEntityType: 'GraduationPlan',
        relatedEntityId: planId,
        session,
    });
}
