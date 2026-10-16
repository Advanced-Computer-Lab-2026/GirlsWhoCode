import { Router } from "express";

import { validateRequest } from "../middleware/validateRequest.js";
import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import {
  createSwapRequestSchema,
} from "../validation/swapRequestSchemas.js";

import {
  createSwapRequestController,
} from "../controllers/swapRequestController.js";

const router = Router();

// Requirements 35-38 are available only to Normal Students.
router.use(
  requireFeatureUser,
  requireFeatureActors("normal_student"),
);

// Req 35: submit a whole-schedule swap request
router.post(
  "/",
  validateRequest(createSwapRequestSchema),
  createSwapRequestController,
);

export default router;