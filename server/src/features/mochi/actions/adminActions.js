import { AcademicTerm } from '../../../models/AcademicTerm.js';
import { Course } from '../../../models/Course.js';
import { CourseOffering } from '../../../models/CourseOffering.js';
import { createAcademicTerm, prepareAcademicTerm } from '../../../services/academicTermService.js';
import { updateCourseOfferingPublication, assertOfferingCanBeUnpublished } from '../../../services/courseOfferingService.js';
import { assertOfferingTimetable } from '../../../services/courseOfferingTimetablePolicy.js';
import { ACTION_DEFINITIONS } from './actionContracts.js';
import { objectIdSchema } from '../contracts.js';

const CREATE = 'CREATE_ACADEMIC_TERM';
const PUBLICATION = 'CHANGE_COURSE_PUBLICATION';
const dateFields = Object.freeze({
    registrationStartDate: 'Registration start', registrationEndDate: 'Registration end',
    termStartDate: 'Term start', termEndDate: 'Term end',
    teachingStartDate: 'Teaching start', teachingEndDate: 'Teaching end',
    advisingDeadline: 'Advising deadline', wholeScheduleSwapDeadline: 'Whole schedule swap deadline',
});
class AdminActionRejection extends Error {
    constructor(message, code = 'ACTION_CONFLICT', status = 409) {
        super(message); this.code = code; this.status = status;
    }
}
const reject = (message, code, status) => { throw new AdminActionRejection(message, code, status); };
const sameId = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const detail = (label, value) => ({ label, value: String(value) });

async function publicationSnapshot(offeringId, current, session) {
    const scoped = query => session ? query.session(session) : query;
    const offering = current ?? await scoped(CourseOffering.findById(offeringId)).lean();
    if (!offering) return null;
    const courseQuery = scoped(Course.findById(offering.courseId).select('courseCode')).lean();
    const termQuery = scoped(AcademicTerm.findById(offering.academicTermId).select('academicYear season')).lean();
    const [course, term] = session ? [await courseQuery, await termQuery] : await Promise.all([courseQuery, termQuery]);
    return { offering, course, term };
}
async function validatePublication(offering, isPublished, session) {
    if (isPublished) {
        const query = CourseOffering.find({ academicTermId: offering.academicTermId });
        const others = await (session ? query.session(session) : query).lean();
        assertOfferingTimetable(offering, others);
    } else {
        await assertOfferingCanBeUnpublished(offering, session);
    }
}

export function createAdminActionHandlers({
    termExists = async (args, session) => {
        const query = AcademicTerm.exists({ academicYear: args.academicYear, season: args.season });
        return Boolean(await (session ? query.session(session) : query));
    },
    loadPublication = publicationSnapshot,
    checkPublication = validatePublication,
    createTerm = createAcademicTerm,
    updatePublication = updateCourseOfferingPublication,
} = {}) {
    function input({ context, type, args }) {
        if (context?.actor !== 'administrator' || ![CREATE, PUBLICATION].includes(type)) {
            reject('This action is not available to you.', 'FORBIDDEN', 403);
        }
        const parsed = ACTION_DEFINITIONS[type].schema.safeParse(args);
        if (!parsed.success) reject('Invalid action arguments.', 'VALIDATION_ERROR', 400);
        return parsed.data;
    }
    async function preview({ context, type, args, signal, current, session }) {
        const data = input({ context, type, args });
        signal?.throwIfAborted();
        if (type === CREATE) {
            try { prepareAcademicTerm(data); }
            catch (error) {
                if (error.code === 'INVALID_DATE_RANGE') reject(error.message, 'VALIDATION_ERROR', 400);
                throw error;
            }
            if (await termExists(data, session)) reject('An academic term already exists for this year and season.');
            signal?.throwIfAborted();
            return { title: 'Create academic term', summary: 'Create a new academic term with the displayed dates.',
                details: [detail('Academic year', data.academicYear), detail('Season', data.season),
                    ...Object.entries(dateFields).map(([key, label]) => detail(label, data[key]))] };
        }
        const snapshot = await loadPublication(data.offeringId, current, session);
        if (!snapshot) reject('Course offering not found.', 'NOT_FOUND', 404);
        const { offering, course, term } = snapshot;
        if (!offering || !sameId(offering._id, data.offeringId) || !course?.courseCode || !term?.academicYear || !term?.season
            || typeof offering.isPublished !== 'boolean' || !offering.updatedAt) reject('Course offering details are unavailable.');
        if (offering.isPublished === data.isPublished) reject('The offering already has the requested publication status.');
        await checkPublication(offering, data.isPublished, session);
        signal?.throwIfAborted();
        return { title: data.isPublished ? 'Publish course offering' : 'Unpublish course offering',
            summary: 'Change the publication status of the selected course offering.',
            details: [detail('Course', course.courseCode), detail('Academic term', `${term.academicYear} ${term.season}`),
                detail('Offering ID', offering._id), detail('Current status', offering.isPublished ? 'Published' : 'Unpublished'),
                detail('New status', data.isPublished ? 'Published' : 'Unpublished'),
                detail('Offering last updated', new Date(offering.updatedAt).toISOString())] };
    }
    async function execute({ context, type, args, expectedPreview, session }) {
        const data = input({ context, type, args });
        if (!expectedPreview) reject('A confirmed preview is required.');
        const check = async current => {
            const actual = await preview({ context, type, args: data, current, session });
            if (JSON.stringify(actual) !== JSON.stringify(expectedPreview)) reject('The action preview has changed.');
        };
        try {
            let result;
            if (type === CREATE) {
                await check();
                result = await createTerm(data, { session });
                if (result?.academicYear !== data.academicYear || result?.season !== data.season) throw new Error('Unverified academic term outcome.');
            } else {
                result = await updatePublication(data.offeringId, data.isPublished, { beforeMutation: check, ...(session ? { session } : {}) });
                if (!result || !sameId(result._id, data.offeringId) || result.isPublished !== data.isPublished) throw new Error('Unverified publication outcome.');
            }
            const id = String(result?._id ?? '');
            if (!objectIdSchema.safeParse(id).success) throw new Error('Unverified domain record ID.');
            return { success: true, affectedRecordIds: [id] };
        } catch (error) {
            if (error instanceof AdminActionRejection || (type === CREATE && error.code === 11000)
                || (type === PUBLICATION && ['OFFERING_CHANGED', 'OFFERING_IN_USE', 'OFFERING_TIMETABLE_CONFLICT'].includes(error.code))) {
                return { success: false, noMutation: true };
            }
            throw error;
        }
    }
    return Object.freeze({ preview, execute });
}
