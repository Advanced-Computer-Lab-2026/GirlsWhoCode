
import { Router } from "express";

import { listPendingWork } from "../controllers/pendingWorkController.js";

import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import { pendingWorkListSchema } from "../validation/pendingWorkSchemas.js";

const router = Router();

router.get(
  "/",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  validateRequest(pendingWorkListSchema),
  listPendingWork,
);

export default router;
