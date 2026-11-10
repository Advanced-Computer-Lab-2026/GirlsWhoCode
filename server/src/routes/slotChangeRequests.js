import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureActors, requireFeatureUser } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import staffSlotChangeRequestsRouter from './staffSlotChangeRequests.js';
import {
  listSlotChangeRequestsController,
  submitSlotChangeRequestController,
  withdrawSlotChangeRequestController,
} from '../controllers/slotChangeRequestController.js';

const router = Router();
const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid MongoDB ObjectId.');
const empty = z.strictObject({});

// Staff routes apply their own session and role checks.
router.use(staffSlotChangeRequestsRouter);

router.use(requireFeatureUser, requireFeatureActors('advising_student'));
router.use(requireFeatureUser, requireFeatureActors('advising_student'));

router.get('/mine', validateRequest(z.strictObject({
  params: empty,
  query: z.strictObject({ termId: id }),
  body: empty,
})), listSlotChangeRequestsController);

router.post('/', validateRequest(z.strictObject({
  params: empty,
  query: empty,
  body: z.strictObject({
    termId: id,
    courseOfferingId: id,
    currentSlotId: id,
    preferenceNote: z.string().trim().optional(),
  }),
})), submitSlotChangeRequestController);

router.post('/:requestId/withdraw', validateRequest(z.strictObject({
  params: z.strictObject({ requestId: id }),
  query: empty,
  body: empty,
})), withdrawSlotChangeRequestController);

export default router;
