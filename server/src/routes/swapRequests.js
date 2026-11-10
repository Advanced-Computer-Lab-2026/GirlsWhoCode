import { Router } from "express";

import { validateRequest } from "../middleware/validateRequest.js";
import {
  requireFeatureActors,
  requireFeatureUser,
} from "../middleware/requireFeatureUser.js";

import {
  completeSwapRequestSchema,
  createSwapRequestSchema,
  listEligibleSwapRequestsSchema,
  listMySwapRequestsSchema,
} from "../validation/swapRequestSchemas.js";

import {
  completeSwapRequestController,
  createSwapRequestController,
  listEligibleSwapRequestsController,
  listMySwapRequestsController,
  withdrawSwapRequestController,
} from "../controllers/swapRequestController.js";

const router = Router();

router.use(
  requireFeatureUser,
  requireFeatureActors("normal_student"),
);

// Req 36 - View eligible OPEN swap requests.
router.get(
  "/eligible",
  validateRequest(listEligibleSwapRequestsSchema),
  listEligibleSwapRequestsController,
);

// Req 38 - View my submitted/completed swap request history.
router.get(
  "/mine",
  validateRequest(listMySwapRequestsSchema),
  listMySwapRequestsController,
);

// Req 35 - Submit a whole-schedule swap request.
router.post(
  "/",
  validateRequest(createSwapRequestSchema),
  createSwapRequestController,
);

// Req 37 - Complete an eligible whole-schedule swap request.
router.post(
  "/:requestId/complete",
  validateRequest(completeSwapRequestSchema),
  completeSwapRequestController,
);

router.post(
  "/:requestId/withdraw",
  validateRequest(completeSwapRequestSchema),
  withdrawSwapRequestController,
);

export default router;