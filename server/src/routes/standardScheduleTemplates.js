import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";

import {
  createStandardScheduleTemplateSchema,
  updateStandardScheduleTemplateSchema,
} from "../validation/standardScheduleTemplateSchemas.js";

import {
  createStandardScheduleTemplateController,
  updateStandardScheduleTemplateController,
} from "../controllers/standardScheduleTemplateController.js";

const router = Router();

// TODO: Add shared authentication + coordinator authorization
// when the approved auth middleware is available.
router.post(
  "/",
  validateRequest(createStandardScheduleTemplateSchema),
  createStandardScheduleTemplateController,
);

// TODO: Add shared authentication + coordinator authorization
// when the approved auth middleware is available.
router.patch(
  "/:templateId",
  validateRequest(updateStandardScheduleTemplateSchema),
  updateStandardScheduleTemplateController,
);

export default router;