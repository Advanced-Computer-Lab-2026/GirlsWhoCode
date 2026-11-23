import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursWalletPaymentSchema } from '../validation/extraHoursWalletPaymentSchema.js';

export function createExtraHoursImmediatePaymentRouter({ runtime }) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => req.user.studentType === 'ADVISING' ? next() : res.sendStatus(403));
  const args = req => ({ requestId: req.validated.params.requestId, actor: req.user });
  router.get('/:requestId/immediate-payment', validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().get(args(req)) }));
  router.post('/:requestId/wallet-payment', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().pay(args(req)) }));
  router.post('/:requestId/gateway-payment', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().initiate(args(req)) }));
  router.post('/:requestId/gateway-retry', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().retry(args(req)) }));
  router.post('/:requestId/gateway-reconcile', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().reconcile(args(req)) }));
  return router;
}
