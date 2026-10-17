import { Router } from "express";

import { validateRequest } from "../middleware/validateRequest.js";
import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import {
  createSwapRequestSchema,
  listEligibleSwapRequestsSchema,
} from "../validation/swapRequestSchemas.js";

import {
  createSwapRequestController,
  listEligibleSwapRequestsController,
} from "../controllers/swapRequestController.js";

const router = Router();

router.use(
  requireFeatureUser,
  requireFeatureActors("normal_student"),
);

// Req 36
router.get(
  "/eligible",
  validateRequest(listEligibleSwapRequestsSchema),
  listEligibleSwapRequestsController,
);

// Req 35
router.post(
  "/",
  validateRequest(createSwapRequestSchema),
  createSwapRequestController,
);

export default router;