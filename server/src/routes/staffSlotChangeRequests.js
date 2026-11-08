import { Router } from 'express';

import {
  requireFeatureUser,
  requireFeatureActors,
} from '../middleware/requireFeatureUser.js';

import {
  validateRequest,
} from '../middleware/validateRequest.js';

import {
  staffSlotChangeRequestListSchema,
  staffSlotChangeRequestDetailsSchema,
} from '../validation/staffSlotChangeRequestSchemas.js';

import {
  listStaffSlotChangeRequestsController,
  getStaffSlotChangeRequestController,
} from '../controllers/staffSlotChangeRequestController.js';

const router = Router();

// Requirement 43: staff list of advising-student slot-change requests.
router.get(
  '/',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  validateRequest(staffSlotChangeRequestListSchema),
  listStaffSlotChangeRequestsController,
);
// Req 46: open a selected staff slot-change request.
router.get(
  '/staff/:requestId',
  requireFeatureUser,
  requireFeatureActors('advisor', 'coordinator'),
  validateRequest(staffSlotChangeRequestDetailsSchema),
  getStaffSlotChangeRequestController,
);
export default router;