import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { requireAdministrator } from '../middleware/requireAdministrator.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";

import {
  updatePublicationSchema,
} from "../validation/courseOfferingSchemas.js";

import {
  updateCourseOfferingPublicationController,
} from "../controllers/courseOfferingController.js";

const router = Router();

// Term lists are served by the secured Req23 router.

// Req 27: publish/unpublish a course offering
router.patch(
  "/:offeringId/publication",
  isAuthenticated,
  requireAdministrator,
  requireCsrfToken,
  validateRequest(updatePublicationSchema),
  updateCourseOfferingPublicationController,
);

export default router;