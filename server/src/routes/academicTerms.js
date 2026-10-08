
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

import { validateRequest } from '../middleware/validateRequest.js';
import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { requireAdministrator } from '../middleware/requireAdministrator.js';

const router = Router();

// All academic-term endpoints require authentication.
// Reading terms is available to all authenticated roles.
router.use(isAuthenticated);

// Requirement 16 - create academic term
// Administrators only.
router.post(
    '/',
    requireAdministrator,
    validateRequest(createAcademicTermSchema),
    createAcademicTermController
);

// Requirements 16–17 - list academic terms.
// All authenticated users.
router.get(
    '/',
    validateRequest(getAcademicTermsSchema),
    getAcademicTermsController
);

// Get academic term details.
// All authenticated users.
router.get(
    '/:termId',
    validateRequest(getAcademicTermByIdSchema),
    getAcademicTermByIdController
);

// Requirement 17 - update academic term.
// Administrators only.
router.patch(
    '/:termId',
    requireAdministrator,
    validateRequest(updateAcademicTermSchema),
    updateAcademicTermController
);

export default router;
