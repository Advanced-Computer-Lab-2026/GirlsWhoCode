import { Router } from "express";

import {
  requireFeatureActors,
  requireFeatureUser,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import {
  allFinancialRecordsSchema,
  financialRecordDetailsSchema,
  myFinancialHistorySchema,

} from "../validation/extraHoursFinancialSchemas.js";

import {
    getAllExtraHoursFinancialRecords,
  getExtraHoursFinancialRecordDetailsController,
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
// Req 101 - Coordinator/Admin views one financial record.
router.get(
  "/:recordId",
  requireFeatureActors(
    "coordinator",
    "administrator",
  ),
  validateRequest(financialRecordDetailsSchema),
  getExtraHoursFinancialRecordDetailsController,
);

export default router;