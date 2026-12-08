import { AcademicTerm } from '../../../models/AcademicTerm.js';
import { CourseOffering } from '../../../models/CourseOffering.js';
import { Schedule } from '../../../models/Schedule.js';
import { SlotChangeRequest } from '../../../models/SlotChangeRequest.js';
import { isAdvisingDeadlineOpen } from '../../../services/studentFeaturePolicy.js';
import { submitSlotChangeRequest, withdrawSlotChangeRequest } from '../../../services/slotChangeRequestService.js';
import { ACTION_DEFINITIONS } from './actionContracts.js';
import { objectIdSchema } from '../contracts.js';

const SUBMIT = 'SUBMIT_SLOT_CHANGE_REQUEST';
const WITHDRAW = 'WITHDRAW_SLOT_CHANGE_REQUEST';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
class StudentActionRejection extends Error {
    constructor(message, code = 'ACTION_CONFLICT', status = 409) {
        super(message); this.code = code; this.status = status;
    }
}
const reject = (message, code, status) => { throw new StudentActionRejection(message, code, status); };
const sameId = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

async function loadStudentSnapshot({ studentId, type, args, session }) {
    const run = query => (session ? query.session(session) : query).lean();
    const request = type === WITHDRAW
        ? await run(SlotChangeRequest.findOne({ _id: args.requestId, studentId })) : null;
    if (type === WITHDRAW && !request) reject('Slot-change request not found.', 'NOT_FOUND', 404);
    const schedule = await run(Schedule.findOne({ studentId, scheduleType: 'ADVISING',
        ...(request ? { _id: request.scheduleId } : { academicTermId: args.termId }) }));
    if (!schedule) reject('An owned advising schedule is required.');
    const term = await run(AcademicTerm.findById(schedule.academicTermId));
    const offeringId = request ? request.courseOfferingId : args.courseOfferingId;
    const slotId = request ? request.currentSlotId : args.currentSlotId;
    const offering = await run(CourseOffering.findOne({ _id: offeringId, academicTermId: schedule.academicTermId })
        .populate('courseId', 'courseCode name'));
    const duplicate = type === SUBMIT ? await run(SlotChangeRequest.findOne({ studentId,
        scheduleId: schedule._id, courseOfferingId: offeringId, currentSlotId: slotId, status: 'PENDING' }).select('_id')) : null;
    return { request, schedule, term, offering, slotId, offeringId, duplicate };
}

function validateSnapshot({ snapshot, studentId, type, args, now }) {
    const { request, schedule, term, offering, slotId, offeringId, duplicate } = snapshot;
    if (!schedule || !sameId(schedule.studentId, studentId) || schedule.scheduleType !== 'ADVISING'
        || schedule.state !== 'READY_FOR_STUDENT_REVIEW') reject('The schedule is not ready for student review.');
    if (!term || !sameId(term._id, schedule.academicTermId) || !term.advisingDeadline
        || !isAdvisingDeadlineOpen(now, term.advisingDeadline)) reject('The advising deadline has passed or is unavailable.');
    if (type === WITHDRAW && (!request || !sameId(request._id, args.requestId)
        || !sameId(request.studentId, studentId) || !sameId(request.scheduleId, schedule._id)
        || !sameId(request.courseOfferingId, offeringId) || !sameId(request.currentSlotId, slotId)
        || request.status !== 'PENDING')) reject('Only your own pending request may be withdrawn.');
    if (type === SUBMIT && (!sameId(schedule.academicTermId, args.termId)
        || !sameId(offeringId, args.courseOfferingId) || !sameId(slotId, args.currentSlotId))) {
        reject('The selected term or slot is invalid.');
    }
    if (!offering || !sameId(offering._id, offeringId) || !sameId(offering.academicTermId, term._id)
        || !schedule.courseAssignments?.some(a => sameId(a.courseOfferingId, offeringId)
            && a.assignedSlotIds?.some(id => sameId(id, slotId)))) reject('The selected slot is not assigned to this schedule.');
    const slot = offering.slots?.find(item => sameId(item._id, slotId));
    if (!slot || !offering.courseId?.courseCode || !days[slot.day - 1]) reject('The selected academic slot is unavailable.');
    if (type === SUBMIT && duplicate) reject('A pending request already exists for this session.', 'SLOT_CHANGE_ALREADY_PENDING');
    const details = [
        { label: 'Course', value: String(offering.courseId.courseCode) },
        { label: 'Academic term', value: `${term.academicYear} ${term.season}` },
        { label: 'Current session', value: `${slot.type}, group ${slot.groupNumber}, ${days[slot.day - 1]} ${slot.startTime}–${slot.endTime}` },
        { label: 'Advising deadline', value: new Date(term.advisingDeadline).toISOString().slice(0, 10) },
        { label: 'Preference note', value: (type === SUBMIT ? args.preferenceNote : request.preferenceNote) || 'None' },
    ];
    if (type === WITHDRAW) details.push({ label: 'Request ID', value: String(request._id) });
    return { title: type === SUBMIT ? 'Submit slot-change request' : 'Withdraw slot-change request',
        summary: type === SUBMIT ? 'Submit a request for review. This does not reserve an alternative or change your assigned slot.'
            : 'Withdraw this pending request. This does not change your assigned slot.', details };
}

export function createStudentActionHandlers({ loadSnapshot = loadStudentSnapshot,
    submit = submitSlotChangeRequest, withdraw = withdrawSlotChangeRequest, clock = () => new Date() } = {}) {
    function validateInput({ context, type, args }) {
        if (context?.actor !== 'advising_student' || !objectIdSchema.safeParse(context.studentId).success
            || ![SUBMIT, WITHDRAW].includes(type)) reject('This action is not available to you.', 'FORBIDDEN', 403);
        const parsed = ACTION_DEFINITIONS[type].schema.safeParse(args);
        if (!parsed.success) reject('Invalid action arguments.', 'VALIDATION_ERROR', 400);
        return parsed.data;
    }
    async function preview({ context, type, args, signal, session }) {
        const input = validateInput({ context, type, args });
        signal?.throwIfAborted();
        const snapshot = await loadSnapshot({ studentId: context.studentId, type, args: input, session });
        signal?.throwIfAborted();
        return validateSnapshot({ snapshot, studentId: context.studentId, type, args: input, now: clock() });
    }
    async function execute({ context, type, args, expectedPreview, session }) {
        const input = validateInput({ context, type, args });
        if (!expectedPreview) reject('A confirmed preview is required.');
        const beforeMutation = async session => {
            const current = await preview({ context, type, args: input, session });
            if (JSON.stringify(current) !== JSON.stringify(expectedPreview)) reject('The action preview has changed.');
        };
        try {
            const result = type === SUBMIT
                ? await submit(context.studentId, input, { beforeMutation, ...(session ? { session } : {}) })
                : await withdraw(context.studentId, input.requestId, { beforeMutation, ...(session ? { session } : {}) });
            if (!objectIdSchema.safeParse(result?.id).success || result.status !== (type === SUBMIT ? 'PENDING' : 'WITHDRAWN')) {
                throw new Error('Unverified domain outcome.');
            }
            return { success: true, affectedRecordIds: [result.id] };
        } catch (error) {
            // Only our own pre-write rejection (transaction rolled back) is definite.
            // Other errors may have occurred at commit; do not permit automatic replay.
            if (error instanceof StudentActionRejection) return { success: false, noMutation: true };
            throw error;
        }
    }
    return Object.freeze({ preview, execute });
}
