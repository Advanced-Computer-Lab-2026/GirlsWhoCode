import { z } from 'zod';
import { objectIdSchema } from '../contracts.js';
import { createAcademicTermSchema } from '../../../validation/academicTermSchemas.js';
import { updatePublicationSchema } from '../../../validation/courseOfferingSchemas.js';

export const ACTION_DEFINITIONS = Object.freeze({
    SUBMIT_SLOT_CHANGE_REQUEST: Object.freeze({
        actor: 'advising_student',
        schema: z.strictObject({
            termId: objectIdSchema,
            courseOfferingId: objectIdSchema,
            currentSlotId: objectIdSchema,
            preferenceNote: z.string().trim().max(1000).optional(),
        }),
    }),
    WITHDRAW_SLOT_CHANGE_REQUEST: Object.freeze({
        actor: 'advising_student',
        schema: z.strictObject({ requestId: objectIdSchema }),
    }),
    CREATE_ACADEMIC_TERM: Object.freeze({
        actor: 'administrator', schema: createAcademicTermSchema.shape.body,
    }),
    CHANGE_COURSE_PUBLICATION: Object.freeze({
        actor: 'administrator', schema: z.strictObject({
            offeringId: updatePublicationSchema.shape.params.shape.offeringId,
            isPublished: updatePublicationSchema.shape.body.shape.isPublished,
        }),
    }),
});
