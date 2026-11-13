import { AcademicTerm } from '../models/AcademicTerm.js';
import { Notification } from '../models/Notification.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { sendProbationWarningEmail } from './mailer.service.js';

const seasonIndex = new Map([
    ['WINTER', 0],
    ['SPRING', 1],
    ['SUMMER', 2],
]);
const standings = new Set(['probation', 'good_academic_standing']);

function termOrdinal(term) {
    if (
        !term ||
        typeof term.academicYear !== 'string' ||
        typeof term.season !== 'string' ||
        term._id == null
    ) {
        return null;
    }
    const match = /^(\d{4})\/(\d{4})$/.exec(term.academicYear);
    const season = seasonIndex.get(term.season);
    if (!match || season === undefined) return null;

    const startYear = Number(match[1]);
    if (Number(match[2]) !== startYear + 1) return null;
    return startYear * 3 + season;
}

function decision(status, reason) {
    return { status, reason };
}

export function evaluateProbationWarningEvent({ student, terms, academicTermId }) {
    if (
        student?.studentType !== 'ADVISING' ||
        student.enrollmentStatus !== 'active'
    ) {
        return decision('not_eligible', 'ACTIVE_ADVISING_STUDENT_REQUIRED');
    }

    if (
        student._id == null ||
        !Array.isArray(terms) ||
        !Array.isArray(student.academicStandingHistory)
    ) {
        return decision('incomplete', 'ACADEMIC_HISTORY_UNAVAILABLE');
    }

    const termsById = new Map();
    const termsByOrdinal = new Map();
    for (const term of terms) {
        const ordinal = termOrdinal(term);
        const id = String(term._id);
        if (ordinal === null || termsById.has(id) || termsByOrdinal.has(ordinal)) {
            return decision('incomplete', 'ACADEMIC_TERM_ORDER_INCONSISTENT');
        }
        termsById.set(id, { ...term, id, ordinal });
        termsByOrdinal.set(ordinal, id);
    }

    const currentTerm = termsById.get(String(academicTermId));
    if (!currentTerm) return decision('incomplete', 'ASSESSMENT_TERM_UNAVAILABLE');

    const historyByOrdinal = new Map();
    for (const record of student.academicStandingHistory) {
        if (!record || record.academicTermId == null) {
            return decision('incomplete', 'ACADEMIC_HISTORY_INCONSISTENT');
        }
        const term = termsById.get(String(record.academicTermId));
        const assessedAt = new Date(record.assessedAt).getTime();
        if (!term || !standings.has(record.standing) || !Number.isFinite(assessedAt)) {
            return decision('incomplete', 'ACADEMIC_HISTORY_INCONSISTENT');
        }
        if (historyByOrdinal.has(term.ordinal)) {
            return decision('incomplete', 'DUPLICATE_STANDING_ASSESSMENT');
        }
        historyByOrdinal.set(term.ordinal, record);
    }

    const currentRecord = historyByOrdinal.get(currentTerm.ordinal);
    if (!currentRecord) return decision('incomplete', 'CURRENT_STANDING_UNAVAILABLE');

    const latestOrdinal = Math.max(...historyByOrdinal.keys());
    if (latestOrdinal !== currentTerm.ordinal ||
        student.academicStanding !== currentRecord.standing) {
        return decision('incomplete', 'STALE_OR_INCONSISTENT_STANDING');
    }
    if (currentRecord.standing !== 'probation') {
        return decision('not_eligible', 'CURRENT_STANDING_NOT_PROBATION');
    }

    const previousTermId = termsByOrdinal.get(currentTerm.ordinal - 1);
    const beforePreviousTermId = termsByOrdinal.get(currentTerm.ordinal - 2);
    if (!previousTermId || !beforePreviousTermId) {
        return decision('incomplete', 'CONSECUTIVE_TERMS_UNAVAILABLE');
    }

    const previousRecord = historyByOrdinal.get(currentTerm.ordinal - 1);
    const beforePreviousRecord = historyByOrdinal.get(currentTerm.ordinal - 2);
    if (!previousRecord || !beforePreviousRecord) {
        return decision('incomplete', 'CONSECUTIVE_STANDING_HISTORY_UNAVAILABLE');
    }

    if (previousRecord.standing !== 'probation') {
        return decision('not_eligible', 'PREVIOUS_STANDING_NOT_PROBATION');
    }
    if (beforePreviousRecord.standing === 'probation') {
        return decision('not_eligible', 'PROBATION_STREAK_ALREADY_WARNED');
    }

    return {
        status: 'eligible',
        eventKey: `req118:probation-warning:${student._id}:${currentTerm.id}`,
    };
}

function warningError(code, message, cause) {
    return Object.assign(new Error(message, cause ? { cause } : undefined), { code });
}

export function createProbationWarningService({
    students = Student,
    academicTerms = AcademicTerm,
    users = User,
    notifications = Notification,
    sendEmail = sendProbationWarningEmail,
} = {}) {
    async function deliverAfterCommit({ studentId, academicTermId } = {}) {
        const validId = (value) => /^[a-f\d]{24}$/i.test(String(value ?? ''));
        if (!validId(studentId) || !validId(academicTermId)) {
            throw warningError('INVALID_PROBATION_WARNING_INPUT', 'Valid student and academic term IDs are required.');
        }

        const student = await students.findOne({
            _id: studentId,
            studentType: 'ADVISING',
            enrollmentStatus: 'active',
        }).select('_id userId studentType enrollmentStatus academicStanding academicStandingHistory').lean();
        if (!student) return decision('not_eligible', 'ACTIVE_ADVISING_STUDENT_REQUIRED');

        const terms = await academicTerms.find({})
            .select('_id academicYear season')
            .lean();
        const eligibility = evaluateProbationWarningEvent({ student, terms, academicTermId });
        if (eligibility.status !== 'eligible') return eligibility;

        if (!student.userId) return decision('recipient_unavailable', 'STUDENT_USER_UNAVAILABLE');
        const recipient = await users.findOne({
            _id: student.userId,
            role: 'STUDENT',
            accountStatus: 'ACTIVE',
        }).select('_id gucEmail').lean();
        if (!recipient?.gucEmail?.trim()) {
            return decision('recipient_unavailable', 'ACTIVE_STUDENT_EMAIL_UNAVAILABLE');
        }

        const filter = {
            recipientUserId: recipient._id,
            channel: 'EMAIL',
            dedupeKey: eligibility.eventKey,
        };
        let insertion;
        try {
            insertion = await notifications.updateOne(filter, {
                $setOnInsert: {
                    recipientUserId: recipient._id,
                    type: 'PROBATION_TWO_CONSECUTIVE_SEMESTERS',
                    message: 'Academic probation warning after two consecutive probation semesters.',
                    relatedEntityType: 'Student',
                    relatedEntityId: student._id,
                    channel: 'EMAIL',
                    deliveryStatus: 'queued',
                    scheduledFor: null,
                    sentAt: null,
                    readAt: null,
                    dedupeKey: eligibility.eventKey,
                },
            }, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
        } catch (error) {
            if (error?.code === 11000) return decision('duplicate', 'WARNING_EVENT_ALREADY_RECORDED');
            throw error;
        }

        if (insertion.upsertedCount !== 1) {
            const existing = await notifications.findOne(filter).select('deliveryStatus').lean();
            return decision(
                existing?.deliveryStatus === 'failed' ? 'delivery_failed' : 'duplicate',
                existing?.deliveryStatus === 'failed'
                    ? 'WARNING_EMAIL_PREVIOUSLY_FAILED'
                    : 'WARNING_EVENT_ALREADY_RECORDED',
            );
        }

        try {
            await sendEmail(recipient.gucEmail.trim());
        } catch (error) {
            try {
                const failedDelivery = await notifications.updateOne(filter, {
                    $set: { deliveryStatus: 'failed' },
                }, { runValidators: true });
                if (failedDelivery.matchedCount !== 1) {
                    throw new Error('Probation warning delivery record was not found.');
                }
            } catch (stateError) {
                throw new AggregateError(
                    [error, stateError],
                    'Probation warning email failed and its delivery state could not be recorded.',
                );
            }
            throw warningError(
                'PROBATION_WARNING_EMAIL_FAILED',
                'Probation warning email delivery failed.',
                error,
            );
        }

        const delivery = await notifications.updateOne(filter, {
            $set: { deliveryStatus: 'sent', sentAt: new Date() },
        }, { runValidators: true });
        if (delivery.matchedCount !== 1) {
            throw warningError(
                'PROBATION_WARNING_DELIVERY_STATE_FAILED',
                'Probation warning was sent but its delivery state could not be recorded.',
            );
        }

        return { status: 'sent' };
    }

    return { deliverAfterCommit };
}

export const deliverProbationWarningAfterCommit =
    createProbationWarningService().deliverAfterCommit;
