import { Router } from "express";

import {
  requireFeatureActors,
  requireFeatureUser,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import {
  allFinancialRecordsSchema,
  myFinancialHistorySchema,
} from "../validation/extraHoursFinancialSchemas.js";

import {
  getAllExtraHoursFinancialRecords,
  getMyExtraHoursFinancialHistory,
} from "../controllers/extraHoursFinancialController.js";

const router = Router();

router.use(requireFeatureUser);

// Req 97 - Advising Student views their own
// extra-hours payment/deferred-charge history.
router.get(
  "/mine",
  requireFeatureActors("advising_student"),
  validateRequest(myFinancialHistorySchema),
  getMyExtraHoursFinancialHistory,
);

// Req 98 - Coordinator/Admin views all
// extra-hours financial records.
router.get(
  "/",
  requireFeatureActors(
    "coordinator",
    "administrator",
  ),
  validateRequest(allFinancialRecordsSchema),
  getAllExtraHoursFinancialRecords,
);

export default router;