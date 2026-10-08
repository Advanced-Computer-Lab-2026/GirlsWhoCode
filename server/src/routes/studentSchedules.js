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
} from "../validation/studentScheduleSchemas.js";
import {
  getRegisteredCoursesController,
  getRegisteredCourseDetailsController,
  getStudentScheduleController,
} from "../controllers/studentScheduleController.js";
import { getEligibleSwapGroupsController } from  "../controllers/studentScheduleController.js";
import { getEligibleSwapGroupsSchema } from "../validation/studentScheduleSchemas.js";



const router = Router();

// TODO: Add shared authentication + student ownership authorization
// when the approved auth middleware is available.
// TODO: Add authentication and student-ownership checks to Req 32/33 routes.
// Req 32: view registered courses + credit hours
router.get(
  "/:studentId/registered-courses",
  validateRequest(getRegisteredCoursesSchema),
  getRegisteredCoursesController,
);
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
router.get(
  "/:studentId/eligible-swap-groups",
  requireFeatureUser,
  requireFeatureActors("normal_student"),
  validateRequest(getEligibleSwapGroupsSchema),
  getEligibleSwapGroupsController,
);
router.get(
  "/:studentId/mandatory-course-candidates",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  validateRequest(getMandatoryCourseCandidatesSchema),
  getMandatoryCourseCandidatesController,
);
export default router;