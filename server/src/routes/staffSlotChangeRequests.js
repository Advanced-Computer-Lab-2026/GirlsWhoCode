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
} from '../validation/staffSlotChangeRequestSchemas.js';

import {
  listStaffSlotChangeRequestsController,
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

export default router;