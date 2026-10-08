
import { Router, text } from 'express';

import {
  createCourseController,
  getCoursesController,
  getCourseController,
  updateCourseController,
  deleteCourseController,
  importCoursesController,
} from '../controllers/courseController.js';

import {
  createCourseSchema,
  getCoursesSchema,
  getCourseSchema,
  updateCourseSchema,
  deleteCourseSchema,
} from '../validation/courseSchemas.js';

import { validateRequest } from '../middleware/validateRequest.js';

import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { requireAdministrator } from '../middleware/requireAdministrator.js';

const router = Router();

// Protect all course routes.
// First authenticate the user, then verify administrator privileges.
router.use(isAuthenticated, requireAdministrator);

// Requirement 18 - create course
router.post(
  '/',
  validateRequest(createCourseSchema),
  createCourseController,
);

// Requirement 19 - view course catalogue
router.get(
  '/',
  validateRequest(getCoursesSchema),
  getCoursesController,
);

// Requirement 128 - import courses from CSV
router.post(
  '/import',
  text({
    type: 'text/csv',
    limit: '1mb',
  }),
  importCoursesController,
);

// Requirement 19 - view details of one course
router.get(
  '/:courseId',
  validateRequest(getCourseSchema),
  getCourseController,
);

// Requirement 20 - update course
router.patch(
  '/:courseId',
  validateRequest(updateCourseSchema),
  updateCourseController,
);

// Requirement 21 - delete course
router.delete(
  '/:courseId',
  validateRequest(deleteCourseSchema),
  deleteCourseController,
);

export default router;
