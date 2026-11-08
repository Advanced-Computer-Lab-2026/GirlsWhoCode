import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createStudentExtraHoursService } from '../services/studentExtraHoursService.js';

const schema = z.object({ params: z.object({}).strict(), body: z.object({}).strict(),
  query: z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) }).strict() });
export function createStudentExtraHoursRouter({ service = createStudentExtraHoursService() } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.get('/', validateRequest(schema), async (req, res) => {
    if (req.user.studentType !== 'ADVISING') return res.sendStatus(403);
    res.json({ data: await service.list({ studentId: req.user.studentId, page: req.validated.query.page }) });
  });
  return router;
}
