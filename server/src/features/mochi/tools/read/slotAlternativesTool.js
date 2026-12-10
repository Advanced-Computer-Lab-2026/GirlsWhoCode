import { createHash } from 'node:crypto';
import { z } from 'zod';
import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { Schedule } from '../../../../models/Schedule.js';
import { AcademicTerm } from '../../../../models/AcademicTerm.js';
import { CourseOffering } from '../../../../models/CourseOffering.js';
import { SlotChangeRequest } from '../../../../models/SlotChangeRequest.js';
import { buildStaffSlotChangeComparison } from '../../../../services/staffSlotChangeComparisonPolicy.js';
import { isAdvisingDeadlineOpen } from '../../../../services/studentFeaturePolicy.js';
import { defineTool, toolSuccess, toolFailure, toolContextSchema } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { requireStudent, ReadToolError } from './studentScheduleCore.js';
import { slotAlternativesCard } from './detailCards.js';

const schema = z.strictObject({ termId: objectIdSchema, courseOfferingId: objectIdSchema, currentSlotId: objectIdSchema });
const id = x => String(x?._id ?? x).toLowerCase();
const fail = (code, message) => { throw new ReadToolError(code, message); };
export const isSlotAlternativesResource = value => typeof value === 'string' &&
    /^slot-alternatives:[a-f0-9]{24}:[a-f0-9]{24}$/.test(value);
async function loadIdentity(ownerId) {
    const u = await User.findById(ownerId).select('role accountStatus').lean();
    if (u?.role !== 'STUDENT' || u.accountStatus !== 'ACTIVE') return null;
    const s = await Student.findOne({ userId: ownerId, studentType: 'ADVISING' }).select('_id').lean();
    return s ? { id: ownerId, actor: 'advising_student', studentId: id(s) } : null;
}
async function loadRecords(studentId, args) {
    const schedule = await Schedule.findOne({ studentId, academicTermId: args.termId, scheduleType: 'ADVISING' }).lean();
    if (!schedule) return {};
    const assignments = schedule.courseAssignments ?? [];
    const [term, offerings, pending] = await Promise.all([
        AcademicTerm.findById(args.termId).lean(),
        CourseOffering.find({ _id: { $in: assignments.map(a => a.courseOfferingId) }, academicTermId: args.termId })
            .populate('courseId', 'courseCode name').lean(),
        SlotChangeRequest.exists({ studentId, scheduleId: schedule._id, courseOfferingId: args.courseOfferingId,
            currentSlotId: args.currentSlotId, status: 'PENDING' }),
    ]);
    return { schedule, term, offerings, pending: Boolean(pending) };
}
async function findSchedule(id) {
    return Schedule.findById(id).select('studentId academicTermId').lean();
}
export function createSlotAlternativesTool({ resolveIdentity = loadIdentity, readRecords = loadRecords,
    readSchedule = findSchedule, now = () => new Date() } = {}) {
    async function authorize(ctx) {
        if (ctx?.actor !== 'advising_student') fail('FORBIDDEN', 'Only advising students can retrieve slot alternatives.');
        const identity = await requireStudent(ctx, resolveIdentity);
        if (identity.id !== ctx.id) fail('FORBIDDEN', 'Authenticated identity changed.');
        return identity;
    }
    async function snapshot(identity, args) {
        const { schedule, term, offerings, pending } = await readRecords(identity.studentId, args);
        if (!schedule || id(schedule.studentId) !== id(identity.studentId) || id(schedule.academicTermId) !== id(args.termId)
            || schedule.scheduleType !== 'ADVISING' || schedule.state !== 'READY_FOR_STUDENT_REVIEW')
            fail('SLOT_NOT_AVAILABLE', 'An owned schedule ready for student review is required.');
        if (!term || id(term) !== id(args.termId) || !term.advisingDeadline ||
            !Number.isFinite(new Date(term.advisingDeadline).getTime()) || !isAdvisingDeadlineOpen(now(), term.advisingDeadline))
            fail('ADVISING_CLOSED', 'The advising deadline has passed or is unavailable.');
        const assignment = schedule.courseAssignments?.find(a => id(a.courseOfferingId) === id(args.courseOfferingId));
        if (!assignment?.assignedSlotIds?.some(s => id(s) === id(args.currentSlotId)))
            fail('SLOT_NOT_AVAILABLE', 'Select a currently assigned slot.');
        if (!Array.isArray(offerings) || offerings.some(o => id(o.academicTermId) !== id(args.termId)))
            fail('SLOT_NOT_AVAILABLE', 'The schedule has inconsistent offering records.');
        const source = offerings.find(o => id(o) === id(args.courseOfferingId));
        const current = source?.slots?.find(s => id(s) === id(args.currentSlotId));
        if (!current || !source.courseId?.courseCode) fail('SLOT_NOT_AVAILABLE', 'The assigned slot is unavailable.');
        // Reuse the same complete-group, capacity and clash policy used by the staff approval workflow.
        // This is a hypothetical comparison, not a persisted request.
        const comparison = buildStaffSlotChangeComparison({ schedule, offerings,
            request: { studentId: identity.studentId, courseOfferingId: id(source), componentType: current.type,
                currentSlot: { id: id(current) } } });
        if (!comparison.requestSlotStillAssigned) fail('SLOT_NOT_AVAILABLE', 'The assigned slot changed.');
        const view = group => ({
            groupNumber: group.groupNumber, slotIds: group.slotIds,
            sessions: group.slots.map(s => ({ slotId: s.slotId, day: s.day, startTime: s.startTime, endTime: s.endTime, room: s.room })),
            remainingCapacity: group.remainingCapacity,
            available: group.isAvailable,
            reasons: [...(!comparison.isPublished ? ['OFFERING_UNPUBLISHED'] : []),
                ...(group.isFull ? ['GROUP_FULL'] : []), ...(group.hasClash ? ['TIMETABLE_CLASH'] : [])],
        });
        const data = { termId: id(term), scheduleId: id(schedule), courseOfferingId: id(source),
            currentSlotId: id(current), courseCode: comparison.courseCode, courseName: comparison.courseName,
            componentType: comparison.componentType, currentGroup: view(comparison.currentGroup),
            alternatives: comparison.alternatives.map(view), pendingRequestExists: Boolean(pending),
            canSubmitRequest: !pending, advisingDeadline: new Date(term.advisingDeadline).toISOString(),
            note: 'Alternatives are whole groups. Availability is a snapshot, not a reservation or approval. A request requires explicit confirmation and staff review.' };
        const resource = 'slot-alternatives:' + id(source) + ':' + id(current);
        const permission = createHash('sha256').update(JSON.stringify({ identity, data,
            scheduleVersion: schedule.version ?? null, scheduleUpdatedAt: schedule.updatedAt ?? null,
            offeringUpdatedAt: source.updatedAt ?? null })).digest('hex');
        return { data, reference: { resource, recordId: id(schedule), permission } };
    }
    const tool = defineTool({ name: 'get_slot_alternatives', kind: 'read', allowedActors: ['advising_student'],
        description: 'Compare other complete groups of your currently assigned component for capacity and timetable clashes. Returns real offering and slot IDs; no reservation or action is performed.',
        inputSchema: schema,
        async execute(args, context, { signal } = {}) {
            try {
                const input = schema.safeParse(args), auth = toolContextSchema.safeParse(context);
                if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid slot arguments.');
                if (!auth.success) return toolFailure('FORBIDDEN', 'Authenticated context required.');
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                const identity = await authorize(auth.data);
                const result = await snapshot(identity, input.data);
                const latest = await snapshot(identity, input.data);
                await authorize(auth.data);
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                if (latest.reference.permission !== result.reference.permission)
                    return toolFailure('ACADEMIC_DATA_CHANGED', 'The schedule or alternatives changed; ask again.');
                const output = toolSuccess({ ...result.data, provenance: { kind: 'protected', references: [result.reference] } }, { cards: [slotAlternativesCard(result.data)] });
                if (Buffer.byteLength(JSON.stringify(output)) > 24 * 1024) return toolFailure('RESULT_TOO_LARGE', 'Too many alternatives.');
                return output;
            } catch (e) {
                if (e instanceof ReadToolError) return toolFailure(e.code, e.message);
                return toolFailure('SLOT_NOT_AVAILABLE', 'Slot alternatives could not be verified.');
            }
        },
    });
    async function revalidatePermission({ ownerId, reference } = {}) {
        try {
            if (!objectIdSchema.safeParse(ownerId).success || !objectIdSchema.safeParse(reference?.recordId).success ||
                !isSlotAlternativesResource(reference.resource) || !/^[a-f0-9]{64}$/.test(reference.permission)) return false;
            const identity = await authorize(await resolveIdentity(ownerId));
            if (identity.id !== ownerId) return false;
            const schedule = await readSchedule(reference.recordId);
            if (!schedule || id(schedule.studentId) !== id(identity.studentId)) return false;
            const [, courseOfferingId, currentSlotId] = reference.resource.split(':');
            const result = await snapshot(identity, schema.parse({ termId: id(schedule.academicTermId), courseOfferingId, currentSlotId }));
            await authorize(identity);
            return result.reference.recordId === reference.recordId && result.reference.permission === reference.permission;
        } catch { return false; }
    }
    return { tool, revalidatePermission };
}
const runtime = createSlotAlternativesTool();
export const slotAlternativesTools = [runtime.tool];
export const revalidateSlotAlternativesPermission = runtime.revalidatePermission;
