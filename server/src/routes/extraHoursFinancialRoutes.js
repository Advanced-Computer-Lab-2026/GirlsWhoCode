import { Router } from "express";

import {
  requireFeatureActors,
  requireFeatureUser,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import { myFinancialHistorySchema } from "../validation/extraHoursFinancialSchemas.js";

import { getMyExtraHoursFinancialHistory } from "../controllers/extraHoursFinancialController.js";

const router = Router();

router.use(
  requireFeatureUser,
  requireFeatureActors("advising_student"),
);

// Req 97 - Advising Student views their own
// extra-hours payment/deferred-charge history.
router.get(
  "/mine",
  validateRequest(myFinancialHistorySchema),
  getMyExtraHoursFinancialHistory,
);

export default router;