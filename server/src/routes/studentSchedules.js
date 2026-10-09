import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import {
  getRegisteredCoursesSchema,
  getRegisteredCourseDetailsSchema,
  getStudentScheduleSchema,
  getEligibleSwapGroupsSchema,
  getMandatoryCourseCandidatesSchema,
  assignStandardScheduleSchema,
} from "../validation/studentScheduleSchemas.js";

import {
  getRegisteredCoursesController,
  getRegisteredCourseDetailsController,
  getStudentScheduleController,
  getEligibleSwapGroupsController,
  getMandatoryCourseCandidatesController,
  assignStandardScheduleController,
} from "../controllers/studentScheduleController.js";

const router = Router();

// Req 32: view registered courses + credit hours
router.get(
  "/:studentId/registered-courses",
  validateRequest(getRegisteredCoursesSchema),
  getRegisteredCoursesController,
);

// View student schedule
router.get(
  "/:studentId/schedule",
  requireFeatureUser,
  requireFeatureActors(
    "normal_student",
    "advising_student",
    "advisor",
    "coordinator",
    "administrator",
  ),
  validateRequest(getStudentScheduleSchema),
  getStudentScheduleController,
);

// Req 33: view assigned lecture/tutorial/lab details
router.get(
  "/:studentId/registered-courses/:courseOfferingId",
  validateRequest(getRegisteredCourseDetailsSchema),
  getRegisteredCourseDetailsController,
);

// Normal Student: view eligible whole-schedule swap groups
router.get(
  "/:studentId/eligible-swap-groups",
  requireFeatureUser,
  requireFeatureActors("normal_student"),
  validateRequest(getEligibleSwapGroupsSchema),
  getEligibleSwapGroupsController,
);

// Advising: view mandatory course candidates
router.get(
  "/:studentId/mandatory-course-candidates",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getMandatoryCourseCandidatesSchema),
  getMandatoryCourseCandidatesController,
);

// Req 30:
// Coordinator assigns/reassigns a Normal Student
// to a published standard schedule group.
router.patch(
  "/:studentId/standard-schedule",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(assignStandardScheduleSchema),
  assignStandardScheduleController,
);

export default router;