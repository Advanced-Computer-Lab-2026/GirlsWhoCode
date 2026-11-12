import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';

const command = z.object({ dryRun: z.boolean().default(true), manifest: z.record(z.string(), z.unknown()) }).strict();
export function createInstallmentImportRouter({ runtime = () => null, securityLog = event => console.info(JSON.stringify(event)) } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('administrator'));
  router.post('/', requireCsrfToken, async (req, res) => {
    try {
      const parsed = command.safeParse(req.body);
      if (Object.keys(req.query).length || !parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'An explicit import command is required.' } });
      const service = runtime();
      if (!service) return res.status(503).json({ error: { code: 'IMPORT_DISABLED' } });
      const result = await service.import({ actor: req.user, ...parsed.data });
      securityLog({ event: 'INSTALLMENT_IMPORT', actorUserId: req.user.id, dryRun: parsed.data.dryRun, outcome: 'ACCEPTED' });
      res.json({ data: result });
    } catch (error) {
      securityLog({ event: 'INSTALLMENT_IMPORT', actorUserId: req.user.id, outcome: 'REJECTED' });
      res.status(error.status || 503).json({ error: { code: error.status ? error.code : 'IMPORT_UNAVAILABLE', message: error.status ? error.message : 'Installment import unavailable.' } });
    }
  });
  return router;
}
