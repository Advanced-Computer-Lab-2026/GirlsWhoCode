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
  getStudentPreferencesSchema,
  updateStudentPreferencesSchema,
} from "../validation/studentScheduleSchemas.js";
import {
  getRegisteredCoursesController,
  getRegisteredCourseDetailsController,
  getStudentScheduleController,
  getEligibleSwapGroupsController,
  getMandatoryCourseCandidatesController,
  getStudentPreferencesController,
  updateStudentPreferencesController,
} from "../controllers/studentScheduleController.js";

const router = Router();

// Req 32: view registered courses + credit hours
router.get(
  "/:studentId/registered-courses",
  validateRequest(getRegisteredCoursesSchema),
  getRegisteredCoursesController,
);

// Req 31: view a student's weekly schedule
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

// Req 33: view assigned lecture/tutorial/lab details for one registered course
router.get(
  "/:studentId/registered-courses/:courseOfferingId",
  validateRequest(getRegisteredCourseDetailsSchema),
  getRegisteredCourseDetailsController,
);

// Req 34: view eligible swap groups
router.get(
  "/:studentId/eligible-swap-groups",
  requireFeatureUser,
  requireFeatureActors("normal_student"),
  validateRequest(getEligibleSwapGroupsSchema),
  getEligibleSwapGroupsController,
);

// Req 61: view mandatory-course candidates
router.get(
  "/:studentId/mandatory-course-candidates",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getMandatoryCourseCandidatesSchema),
  getMandatoryCourseCandidatesController,
);

// Req 58: staff view; Req 57: student view and update
router.get(
  "/:studentId/scheduling-preferences",
  requireFeatureUser,
  requireFeatureActors("advising_student", "advisor", "coordinator"),
  validateRequest(getStudentPreferencesSchema),
  getStudentPreferencesController,
);

router.put(
  "/:studentId/scheduling-preferences",
  requireFeatureUser,
  requireFeatureActors("advising_student"),
  validateRequest(updateStudentPreferencesSchema),
  updateStudentPreferencesController,
);

export default router;