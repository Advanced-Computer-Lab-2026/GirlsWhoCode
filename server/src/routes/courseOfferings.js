import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";

import {
  updatePublicationSchema,
  listCourseOfferingsSchema,
} from "../validation/courseOfferingSchemas.js";

import {
  updateCourseOfferingPublicationController,
  listCourseOfferingsController,
} from "../controllers/courseOfferingController.js";

const router = Router();

// TODO: Add shared authentication + administrator authorization
// when the approved auth middleware is available.

// Req 27: list course offerings for a specific term
router.get(
  "/",
  validateRequest(listCourseOfferingsSchema),
  listCourseOfferingsController,
);

// Req 27: publish/unpublish a course offering
router.patch(
  "/:offeringId/publication",
  validateRequest(updatePublicationSchema),
  updateCourseOfferingPublicationController,
);

export default router;