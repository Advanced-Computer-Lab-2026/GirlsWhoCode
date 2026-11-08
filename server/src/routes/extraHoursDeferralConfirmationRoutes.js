import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursDeferralSchema } from '../validation/extraHoursDeferralSchema.js';
import { createExtraHoursDeferralService } from '../services/extraHoursDeferralService.js';
import { createInstallmentBillingService } from '../services/installmentBillingService.js';

// Protected command. Normal application supplies a fail-closed activation service.
export function createExtraHoursDeferralConfirmationRouter({ service = createExtraHoursDeferralService({ billing: createInstallmentBillingService() }) } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'An Advising Student is required.' } });
    next();
  });
  router.post('/:requestId/deferral', requireCsrfToken, validateRequest(extraHoursDeferralSchema), async (req, res) => {
    res.json({ data: await service.confirm({ requestId: req.validated.params.requestId, actor: req.user }) });
  });
  return router;
}
