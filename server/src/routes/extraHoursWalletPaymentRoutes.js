import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursWalletPaymentSchema } from '../validation/extraHoursWalletPaymentSchema.js';
import { createExtraHoursWalletPaymentService } from '../services/extraHoursWalletPaymentService.js';

// Reusable protected wallet router. Normal entry point uses the combined runtime
// router to enforce isolated activation before invoking this same wallet service.
export function createExtraHoursWalletPaymentRouter({ service = createExtraHoursWalletPaymentService() } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') return res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'An authenticated Advising Student is required.' },
    });
    next();
  });
  router.post('/:requestId/wallet-payment', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => {
    res.json({ data: await service.pay({ requestId: req.validated.params.requestId, actor: req.user }) });
  });
  return router;
}
