import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursPaymentEligibilitySchema } from '../validation/extraHoursPaymentEligibilitySchema.js';
import { createExtraHoursPaymentEligibilityService } from '../services/extraHoursPaymentEligibilityService.js';

// Deliberately unmounted in Stage 1. This router has no mutation endpoints.
export function createExtraHoursPaymentEligibilityRouter({ service = createExtraHoursPaymentEligibilityService() } = {}) {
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
  router.get('/:requestId/payment-eligibility', validateRequest(extraHoursPaymentEligibilitySchema), async (req, res) => {
    res.json({ data: await service.get({
      requestId: req.validated.params.requestId,
      studentId: req.user.studentId,
    }) });
  });
  return router;
}
