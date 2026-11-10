import { Router } from "express";

import { assignAdvisor } from "../controllers/advisingStudentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { assignAdvisorSchema } from "../validation/advisingStudentSchema.js";
import { requireAdvisingReader } from "../middleware/requireAdvisingReader.js";
import { getMyAssignedAdvisor } from "../controllers/studentAdvisorController.js";
import { getMyAssignedAdvisorSchema } from "../validation/studentAdvisorSchema.js";

import {
  directoryListSchema,
  directoryDetailsSchema,
  directoryOptionsSchema,
  advisorAttentionSchema,
  academicHistorySchema,
  transcriptSchema,
} from "../validation/advisingDirectorySchemas.js";

import {
  listAdvisingStudents,
  getAdvisingStudent,
  getDirectoryOptions,
  getAdvisorAttention,
  getAcademicHistory,
  getTranscript,
} from "../controllers/advisingDirectoryController.js";

import { requireAcademicReader } from "../middleware/requireAcademicReader.js";
import { downloadTranscript } from "../controllers/transcriptPdfController.js";

import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import { graduationPlanRouter } from "./graduationPlanRoutes.js";
import { exitExamRoutes } from "./exitExamRoutes.js";
import {
  listSubmittedPlans,
  getSubmittedPlan,
  decidePlan,
} from "../controllers/graduationPlanController.js";

// Req 123: Schedule Activity History
import { studentScheduleHistorySchema } from "../validation/scheduleActivityHistorySchemas.js";
import { getStudentScheduleActivityHistory } from "../controllers/scheduleActivityHistoryController.js";

const router = Router();

// Advising student directory
router.get(
  "/",
  requireAdvisingReader,
  validateRequest(directoryListSchema),
  listAdvisingStudents,
);

// Directory filter options
router.get(
  "/filter-options",
  requireAdvisingReader,
  validateRequest(directoryOptionsSchema),
  getDirectoryOptions,
  getAdvisorAttention,
);

// The advisor's own actionable students. Must precede /:studentId.
router.get(
  '/attention',
  requireAdvisingReader,
  validateRequest(advisorAttentionSchema),
  getAdvisorAttention,
);

// Exit Exam and Graduation Plan routes (Must come before /:studentId to avoid shadowing)
router.use("/exit-exam-requests", exitExamRoutes);
router.use("/:studentId/exit-exam-requests", exitExamRoutes);
router.get(
  "/graduation-plans/submitted",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  listSubmittedPlans,
);
router.get(
  "/graduation-plans/:planId",
  requireFeatureUser,
  requireFeatureActors("advisor", "coordinator"),
  getSubmittedPlan,
);
router.post(
  "/graduation-plans/:planId/decision",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  decidePlan,
);
router.use(
  "/:studentId/graduation-plan",
  graduationPlanRouter,
);

// Academic history
router.get(
  "/:studentId/academic-history",
  validateRequest(academicHistorySchema),
  requireAcademicReader,
  getAcademicHistory,
);

// Transcript PDF
router.get(
  "/:studentId/transcript/pdf",
  validateRequest(transcriptSchema),
  requireAcademicReader,
  downloadTranscript,
);

// Transcript details
router.get(
  "/:studentId/transcript",
  validateRequest(transcriptSchema),
  requireAcademicReader,
  getTranscript,
);

// Req 123: View schedule processing and reopening history
// for a selected advising student.
// Coordinator and Administrator only.
router.get(
  "/:studentId/schedule-activity-history",
  requireFeatureUser,
  requireFeatureActors("coordinator", "administrator"),
  validateRequest(studentScheduleHistorySchema),
  getStudentScheduleActivityHistory,
);

// Advising student details
router.get(
  "/:studentId",
  requireFeatureUser,
  requireFeatureActors(
    "advisor",
    "coordinator",
    "administrator",
  ),
  validateRequest(directoryDetailsSchema),
  getAdvisingStudent,
);

// Assign or reassign an advisor
router.patch(
  "/advisor",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(assignAdvisorSchema),
  assignAdvisor,
);

// Get the logged-in advising student's assigned advisor
router.get(
  "/me/advisor",
  requireFeatureUser,
  requireFeatureActors("advising_student"),
  validateRequest(getMyAssignedAdvisorSchema),
  getMyAssignedAdvisor,
);

export { router as advisingStudentRouter };
