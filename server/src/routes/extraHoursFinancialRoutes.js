import { Router } from "express";

import {
  requireFeatureActors,
  requireFeatureUser,
} from "../middleware/requireFeatureUser.js";

import { validateRequest } from "../middleware/validateRequest.js";

import {
  allFinancialRecordsSchema,
  exportFinancialRecordsSchema,
  financialRecordDetailsSchema,
  myFinancialHistorySchema,
  reverseFinancialRecordSchema,
} from "../validation/extraHoursFinancialSchemas.js";

import {
  exportExtraHoursFinancialRecordsController,
  getAllExtraHoursFinancialRecords,
  getExtraHoursFinancialRecordDetailsController,
  getMyExtraHoursFinancialHistory,
  reverseExtraHoursFinancialRecordController,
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

// Req 127 - Coordinator/Admin exports the currently
// filtered extra-hours financial records as CSV.
//
// IMPORTANT:
// Keep this route BEFORE "/:recordId" so Express does not
// interpret "export" as a financial record ID.
router.get(
  "/export",
  requireFeatureActors(
    "coordinator",
    "administrator",
  ),
  validateRequest(exportFinancialRecordsSchema),
  exportExtraHoursFinancialRecordsController,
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

// Req 102 - Coordinator/Admin reverses a processed
// extra-hours financial action.
router.post(
  "/:recordId/reverse",
  requireFeatureActors(
    "coordinator",
    "administrator",
  ),
  validateRequest(reverseFinancialRecordSchema),
  reverseExtraHoursFinancialRecordController,
);

export default router;