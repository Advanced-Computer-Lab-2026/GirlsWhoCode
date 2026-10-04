import { Router } from "express";

import { assignAdvisor } from "../controllers/advisingStudentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { assignAdvisorSchema } from "../validation/advisingStudentSchema.js";

const router = Router();

router.patch(
  "/advisor",
  // TODO: Add shared Coordinator auth middleware once implemented.
  validateRequest(assignAdvisorSchema),
  assignAdvisor,
);

export { router as advisingStudentRouter };