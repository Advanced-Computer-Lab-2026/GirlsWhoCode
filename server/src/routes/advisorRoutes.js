import { Router } from "express";

import { lookupAdvisor } from "../controllers/advisorController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { lookupAdvisorSchema } from "../validation/advisorSchema.js";

const router = Router();

router.get(
  "/lookup",
  // requireAuth,
  // allowActors("coordinator"),
  validateRequest(lookupAdvisorSchema),
  lookupAdvisor,
);

export { router as advisorRouter };