import { Router } from "express";

import {
  lookupAdvisor,
  removeAdvisor,
} from "../controllers/advisorController.js";

import { validateRequest } from "../middleware/validateRequest.js";

import {
  lookupAdvisorSchema,
  removeAdvisorSchema,
} from "../validation/advisorSchema.js";

const router = Router();

router.get(
  "/lookup",
  // TODO: Add shared Coordinator auth middleware once implemented.
  validateRequest(lookupAdvisorSchema),
  lookupAdvisor,
);

router.patch(
  "/remove",
  // TODO: Add shared Coordinator auth middleware once implemented.
  validateRequest(removeAdvisorSchema),
  removeAdvisor,
);

export { router as advisorRouter };