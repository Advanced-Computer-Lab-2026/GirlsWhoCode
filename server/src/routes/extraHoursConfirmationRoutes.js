import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursConfirmationSchema } from '../validation/extraHoursConfirmationSchema.js';
import { createExtraHoursConfirmationService } from '../services/extraHoursConfirmationService.js';

// Stage 1: unmounted, read-only, and no download route.
export function createExtraHoursConfirmationRouter({ service = createExtraHoursConfirmationService() } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You cannot access this resource.' } });
    }
    next();
  });
  router.get('/:requestId/confirmation', validateRequest(extraHoursConfirmationSchema), async (req, res) => {
    res.json({ data: await service.get({ requestId: req.validated.params.requestId, studentId: req.user.studentId }) });
  });
  return router;
}
