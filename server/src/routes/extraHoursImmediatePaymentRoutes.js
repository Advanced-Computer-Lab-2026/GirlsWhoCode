import { Router } from 'express';
import { z } from 'zod';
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
  const gatewaySchema = extraHoursWalletPaymentSchema.extend({ body: z.object({ phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/) }).strict() });
  router.post('/:requestId/gateway-payment', requireCsrfToken, validateRequest(gatewaySchema), async (req, res) => res.json({ data: await runtime().initiate({ ...args(req), phoneNumber: req.validated.body.phoneNumber }) }));
  router.post('/:requestId/gateway-reconcile', requireCsrfToken, validateRequest(extraHoursWalletPaymentSchema), async (req, res) => res.json({ data: await runtime().reconcile(args(req)) }));
  return router;
}
