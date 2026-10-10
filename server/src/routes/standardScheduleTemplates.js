import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";
import { requireFeatureUser, requireFeatureActors } from "../middleware/requireFeatureUser.js";

import {
  createStandardScheduleTemplateSchema,
  updateStandardScheduleTemplateSchema,
  listStandardScheduleTemplatesSchema,
  updateStandardScheduleTemplatePublicationSchema,
} from "../validation/standardScheduleTemplateSchemas.js";

import {
  createStandardScheduleTemplateController,
  updateStandardScheduleTemplateController,
  listStandardScheduleTemplatesController,
  updateStandardScheduleTemplatePublicationController,
} from "../controllers/standardScheduleTemplateController.js";

const router = Router();

// Requirements 28 and 29: all template operations are Coordinator-only.
router.use(requireFeatureUser, requireFeatureActors("coordinator"));

// Req 28 & 29: list standard schedule templates for a term
router.get(
  "/",
  validateRequest(listStandardScheduleTemplatesSchema),
  listStandardScheduleTemplatesController,
);

// Req 28: create a standard schedule template
router.post(
  "/",
  validateRequest(createStandardScheduleTemplateSchema),
  createStandardScheduleTemplateController,
);

// Req 29: publish or return a template to draft
router.patch(
  "/:templateId/publication",
  validateRequest(updateStandardScheduleTemplatePublicationSchema),
  updateStandardScheduleTemplatePublicationController,
);

// Req 29: update an existing standard schedule template
router.patch(
  "/:templateId",
  validateRequest(updateStandardScheduleTemplateSchema),
  updateStandardScheduleTemplateController,
);

export default router;
