import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";

import {
  getRegisteredCoursesSchema,
  getRegisteredCourseDetailsSchema,
} from "../validation/studentScheduleSchemas.js";

import {
  getRegisteredCoursesController,
  getRegisteredCourseDetailsController,
} from "../controllers/studentScheduleController.js";

const router = Router();

// TODO: Add shared authentication + student ownership authorization
// when the approved auth middleware is available.

// Req 32: view registered courses + credit hours
router.get(
  "/:studentId/registered-courses",
  validateRequest(getRegisteredCoursesSchema),
  getRegisteredCoursesController,
);

// Req 33: view assigned lecture/tutorial/lab details for one registered course
router.get(
  "/:studentId/registered-courses/:courseOfferingId",
  validateRequest(getRegisteredCourseDetailsSchema),
  getRegisteredCourseDetailsController,
);

export default router;