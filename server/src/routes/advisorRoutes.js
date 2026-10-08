import { Router } from 'express';

import {
  lookupAdvisor,
  addAdvisor,
  removeAdvisor,
} from '../controllers/advisorController.js';

import { validateRequest } from '../middleware/validateRequest.js';

import {
  lookupAdvisorSchema,
  addAdvisorSchema,
  removeAdvisorSchema,
} from '../validation/advisorSchema.js';

const router = Router();

router.get(
  '/lookup',
  // TODO: Integrate shared Coordinator auth middleware.
  validateRequest(lookupAdvisorSchema),
  lookupAdvisor,
);

router.patch(
  '/add',
  // TODO: Integrate shared Coordinator auth middleware.
  validateRequest(addAdvisorSchema),
  addAdvisor,
);

router.patch(
  '/remove',
  // TODO: Integrate shared Coordinator auth middleware.
  validateRequest(removeAdvisorSchema),
  removeAdvisor,
);

export { router as advisorRouter };