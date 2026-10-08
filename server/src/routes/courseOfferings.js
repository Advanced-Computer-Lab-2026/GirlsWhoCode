import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest.js";
import { updatePublicationSchema } from "../validation/courseOfferingSchemas.js";
import { updateCourseOfferingPublicationController } from "../controllers/courseOfferingController.js";

const router = Router();
// TODO: Add shared authentication + administrator authorization
// when the approved auth middleware is available.
router.patch(
  "/:offeringId/publication",
  validateRequest(updatePublicationSchema),
  updateCourseOfferingPublicationController,
);

export default router;