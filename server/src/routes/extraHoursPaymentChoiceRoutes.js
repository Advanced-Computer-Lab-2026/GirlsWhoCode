import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createExtraHoursPaymentChoiceService } from '../services/extraHoursPaymentChoiceService.js';

const params = z.object({ requestId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
const readSchema = z.object({ params, query: z.object({}).strict(), body: z.object({}).strict() });
const confirmSchema = readSchema.extend({ body: z.object({ choice: z.enum(['PAY_NOW', 'PAY_LATER']) }).strict() });

export function createExtraHoursPaymentChoiceRouter({ service = createExtraHoursPaymentChoiceService() } = {}) {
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
  router.get('/:requestId/choice', validateRequest(readSchema), async (req, res) => {
    res.json({ data: await service.get({ requestId: req.validated.params.requestId, studentId: req.user.studentId }) });
  });
  router.post('/:requestId/choice', requireCsrfToken, validateRequest(confirmSchema), async (req, res) => {
    res.json({ data: await service.confirm({
      requestId: req.validated.params.requestId, studentId: req.user.studentId,
      userId: req.user.id, choice: req.validated.body.choice,
    }) });
  });
  return router;
}
