import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { gatewayInitiationSchema, gatewayReconciliationSchema } from '../validation/extraHoursGatewayPaymentSchema.js';
import { createExtraHoursGatewayPaymentService } from '../services/extraHoursGatewayPaymentService.js';

// UNMOUNTED. No webhook route: provider callback authentication is unspecified.
export function createExtraHoursGatewayPaymentRouter({ service = createExtraHoursGatewayPaymentService() } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'An Advising Student is required.' } });
    next();
  });
  router.post('/:requestId/gateway-payment', requireCsrfToken, validateRequest(gatewayInitiationSchema), async (req, res) => {
    res.json({ data: await service.initiate({ requestId: req.validated.params.requestId, actor: req.user }) });
  });
  router.post('/gateway-attempts/:attemptId/reconcile', requireCsrfToken, validateRequest(gatewayReconciliationSchema), async (req, res) => {
    res.json({ data: await service.reconcile({ attemptId: req.validated.params.attemptId, actor: req.user }) });
  });
  return router;
}
