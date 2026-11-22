import { Router } from 'express';

import {
    getStudentDetails,
    getStudentRequests,
    getStudentDirectoryOptions,
    listStudents,
} from '../controllers/studentManagementController.js';

import {
    requireFeatureActors,
    requireFeatureUser,
} from '../middleware/requireFeatureUser.js';

import { validateRequest } from '../middleware/validateRequest.js';

import {
    studentDetailsSchema,
    studentDirectoryListSchema,
    studentDirectoryOptionsSchema,
} from '../validation/studentManagementSchemas.js';

const router = Router();

const requireStudentManagementAccess = [
    requireFeatureUser,
    requireFeatureActors('coordinator', 'administrator'),
];

router.get(
    '/',
    ...requireStudentManagementAccess,
    validateRequest(studentDirectoryListSchema),
    listStudents,
);

router.get(
    '/options',
    ...requireStudentManagementAccess,
    validateRequest(studentDirectoryOptionsSchema),
    getStudentDirectoryOptions,
);

router.get(
    '/:studentId',
    ...requireStudentManagementAccess,
    validateRequest(studentDetailsSchema),
    getStudentDetails,
);

router.get(
    '/:studentId/requests',
    requireFeatureUser,
    requireFeatureActors('coordinator'),
    validateRequest(studentDetailsSchema),
    getStudentRequests,
);

export default router;