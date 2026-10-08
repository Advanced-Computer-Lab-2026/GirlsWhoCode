import { Router } from 'express';

import {
    getStudentDetails,
    getStudentDirectoryOptions,
    listStudents,
} from '../controllers/studentManagementController.js';

import { validateRequest } from '../middleware/validateRequest.js';

import {
    studentDetailsSchema,
    studentDirectoryListSchema,
    studentDirectoryOptionsSchema,
} from '../validation/studentManagementSchemas.js';

const router = Router();

// TODO:
// Add shared Coordinator/Administrator authentication middleware
// once the shared auth foundation is merged.
//
// Requirements 6-9 allow:
// - coordinator
// - administrator

router.get(
    '/',
    validateRequest(studentDirectoryListSchema),
    listStudents
);

router.get(
    '/options',
    validateRequest(studentDirectoryOptionsSchema),
    getStudentDirectoryOptions
);

router.get(
    '/:studentId',
    validateRequest(studentDetailsSchema),
    getStudentDetails
);

export default router;