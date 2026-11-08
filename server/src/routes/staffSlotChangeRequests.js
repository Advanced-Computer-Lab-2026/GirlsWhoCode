import { Router } from 'express';

import {
  requireFeatureUser,
  requireFeatureActors,
} from '../middleware/requireFeatureUser.js';

import {
  requireCsrfToken,
} from '../middleware/csrfProtection.js';

import {
  validateRequest,
} from '../middleware/validateRequest.js';

import {
  staffSlotChangeRequestListSchema,
  staffSlotChangeRequestDetailsSchema,
  staffSlotChangeDecisionSchema,
} from '../validation/staffSlotChangeRequestSchemas.js';

import {
  listStaffSlotChangeRequestsController,
  getStaffSlotChangeRequestController,
  getStaffSlotChangeComparisonController,
  decideStaffSlotChangeRequestController,
} from '../controllers/staffSlotChangeRequestController.js';

const router = Router();

// Req 43–45: list, search and filter requests.
router.get(
  '/',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  validateRequest(staffSlotChangeRequestListSchema),
  listStaffSlotChangeRequestsController,
);

// Req 46: view request details.
router.get(
  '/staff/:requestId',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  validateRequest(staffSlotChangeRequestDetailsSchema),
  getStaffSlotChangeRequestController,
);

// Req 47: compare current and alternative groups.
router.get(
  '/staff/:requestId/comparison',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  validateRequest(staffSlotChangeRequestDetailsSchema),
  getStaffSlotChangeComparisonController,
);

// Req 48: approve or reject a request.
router.post(
  '/staff/:requestId/decision',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  requireCsrfToken,
  validateRequest(staffSlotChangeDecisionSchema),
  decideStaffSlotChangeRequestController,
);

export default router;