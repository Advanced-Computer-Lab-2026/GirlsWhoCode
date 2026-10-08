import { Router } from 'express';

import {
  lookupAdvisor,
  addAdvisor,
  removeAdvisor,
} from '../controllers/advisorController.js';

import {
  requireFeatureUser,
  requireFeatureActors,
} from '../middleware/requireFeatureUser.js';

import { validateRequest } from '../middleware/validateRequest.js';

import {
  lookupAdvisorSchema,
  addAdvisorSchema,
  removeAdvisorSchema,
} from '../validation/advisorSchema.js';

const router = Router();

// All advisor management routes require an active Coordinator account.
router.use(
  requireFeatureUser,
  requireFeatureActors('coordinator'),
);

// Req 11: Look up advisor by GUC email
router.get(
  '/lookup',
  validateRequest(lookupAdvisorSchema),
  lookupAdvisor,
);

// Req 11: Add advisor to advising system
router.patch(
  '/add',
  validateRequest(addAdvisorSchema),
  addAdvisor,
);

// Req 12: Remove advisor from advising system
router.patch(
  '/remove',
  validateRequest(removeAdvisorSchema),
  removeAdvisor,
);

export { router as advisorRouter };