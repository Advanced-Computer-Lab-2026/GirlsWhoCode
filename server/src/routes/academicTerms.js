import { Router } from 'express';

import {
    createAcademicTermController,
    getAcademicTermByIdController,
    getAcademicTermsController,
    updateAcademicTermController,
} from '../controllers/academicTermController.js';

import {
    createAcademicTermSchema,
    getAcademicTermByIdSchema,
    getAcademicTermsSchema,
    updateAcademicTermSchema,
} from '../validation/academicTermSchemas.js';

import {
    validateRequest,
} from '../middleware/validateRequest.js';

const router = Router();

// Requirement 16 - create academic term
router.post(
    '/',
    validateRequest(
        createAcademicTermSchema
    ),
    createAcademicTermController
);

// Requirements 16–17 - list terms,
// or preserve the existing year/season lookup
router.get(
    '/',
    validateRequest(
        getAcademicTermsSchema
    ),
    getAcademicTermsController
);

// Supporting endpoint for cleaner
// term-details/edit UI
router.get(
    '/:termId',
    validateRequest(
        getAcademicTermByIdSchema
    ),
    getAcademicTermByIdController
);

// Requirement 17 - update academic term
router.patch(
    '/:termId',
    validateRequest(
        updateAcademicTermSchema
    ),
    updateAcademicTermController
);

export default router;