
import { Router } from "express";

import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import { globalScheduleHistorySchema } from "../validation/scheduleActivityHistorySchemas.js";
import { studentScheduleHistorySchema } from "../validation/scheduleActivityHistorySchemas.js";

import { getStudentScheduleActivityHistory } from "../controllers/scheduleActivityHistoryController.js";
import { listScheduleActivityHistory } from "../controllers/scheduleActivityHistoryController.js";

const router = Router();

router.get(
  "/:studentId/schedule-activity-history",
  requireFeatureUser,
  requireFeatureActors("coordinator", "administrator"),
  validateRequest(studentScheduleHistorySchema),
  getStudentScheduleActivityHistory,
);

router.get(
  "/",
  requireFeatureUser,
  requireFeatureActors("coordinator", "administrator"),
  validateRequest(globalScheduleHistorySchema),
  listScheduleActivityHistory,
);

export default router;
