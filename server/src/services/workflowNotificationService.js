import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { createInAppNotification } from './studentFeatureService.js';
import { resolveActiveCoordinator } from './coordinatorNotificationService.js';

// A financial outcome belongs to the original owner even after reclassification.
// Other advising events still require a current Advising Student. Callers retain
// all payment/refund eligibility and authorization checks before delivering here.
const historicalFinancialEvents = new Set([
    'EXTRA_HOURS_PAYMENT_SUCCEEDED',
    'EXTRA_HOURS_CHARGE_DEFERRED',
    'EXTRA_HOURS_REFUNDED',
    'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED',
]);

function ownerUnavailable() {
    return Object.assign(new Error('The notification owner is unavailable.'), { status: 409, code: 'NOTIFICATION_OWNER_UNAVAILABLE' });
}

// Only authoritative mutations call these helpers, with their transaction.
// Never derive a recipient from a request body or produce events from reads.
export async function notifyStudentEvent({ studentId, type, message, entityType, entityId, eventKey, session }) {
    const historicalFinancialEvent = historicalFinancialEvents.has(type);
    const student = await Student.findOne({ _id: studentId,
        studentType: historicalFinancialEvent ? { $in: ['NORMAL', 'ADVISING'] } : 'ADVISING' })
        .select('userId').session(session).lean();
    if (!student?.userId) throw ownerUnavailable();
    if (historicalFinancialEvent) {
        if (!mongoose.isObjectIdOrHexString(student.userId)) throw ownerUnavailable();
        // Do not create orphan notifications or redirect an owner's event to staff.
        // Inactivity affects sign-in, not ownership of an existing financial record.
        const recipient = await User.findOne({ _id: student.userId, role: 'STUDENT' })
            .select('_id').session(session).lean();
        if (!recipient) throw ownerUnavailable();
    }
    return createInAppNotification({ recipientUserId: student.userId, type, message,
        relatedEntityType: entityType, relatedEntityId: entityId, dedupeKey: eventKey, session });
}

export async function notifyAssignedAdvisor({ studentId, requestId, action, session }) {
    const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .select('assignedAdvisorId').session(session).lean();
    // Req 119 concerns assigned students; an unassigned student has no recipient.
    if (!student?.assignedAdvisorId) return null;
    const advisor = await User.findOne({ _id: student.assignedAdvisorId, role: 'ADVISOR',
        accountStatus: 'ACTIVE', 'advisorMembership.isActive': true }).select('_id').session(session).lean();
    if (!advisor) return null;
    if (!['SUBMITTED', 'WITHDRAWN'].includes(action)) throw new Error('Invalid slot-change notification event.');
    return createInAppNotification({ recipientUserId: advisor._id, type: `SLOT_CHANGE_${action}`,
        message: `An assigned student has ${action.toLowerCase()} a slot-change request.`,
        relatedEntityType: 'SlotChangeRequest', relatedEntityId: requestId,
        dedupeKey: `slot-change:${requestId}:${action.toLowerCase()}`, session });
}

export async function notifyCoordinatorAction({ type, message, entityType, entityId, eventKey, session }) {
    const recipientUserId = await resolveActiveCoordinator(session);
    return createInAppNotification({ recipientUserId, type, message,
        relatedEntityType: entityType, relatedEntityId: entityId, dedupeKey: eventKey, session });
}
