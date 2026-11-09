import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursDeferralSchema } from '../validation/extraHoursDeferralSchema.js';
import { createExtraHoursDeferralEligibilityService } from '../services/extraHoursDeferralEligibilityService.js';

// Read-only readiness integration. No financial confirmation command exists.
export function createExtraHoursDeferralRouter({ service = createExtraHoursDeferralEligibilityService() } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You cannot access this resource.' },
      });
    }
    next();
  });
  router.get('/:requestId/deferral-eligibility', validateRequest(extraHoursDeferralSchema), async (req, res) => {
    res.json({ data: await service.get({
      requestId: req.validated.params.requestId,
      studentId: req.user.studentId,
    }) });
  });
  return router;
}
