import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { contextSchema, createSchema, listSchema, detailSchema, decisionSchema, optionsSchema, withdrawalSchema } from '../validation/extraHoursSchemas.js';
import { createExtraHoursController } from '../controllers/extraHoursController.js';
import { createExtraHoursService } from '../services/extraHoursService.js';

export function createExtraHoursRouter({ service = createExtraHoursService(), authentication = requireFeatureUser } = {}) {
  const router = Router();
  const controller = createExtraHoursController(service);
  router.use(authentication);
  router.use(requireFeatureActors('advisor', 'coordinator', 'advising_student'));
  router.use((req, res, next) => {
    if (req.user.actor === 'advising_student' && req.user.studentType !== 'ADVISING') return res.sendStatus(403);
    next();
  });
  router.get('/context', requireFeatureActors('advisor'), validateRequest(contextSchema), controller.context);
  router.get('/filter-options', requireFeatureActors('coordinator'), validateRequest(optionsSchema), controller.options);
  router.get('/', validateRequest(listSchema), controller.list);
  router.post('/', requireFeatureActors('advisor'), validateRequest(createSchema), controller.create);
  router.get('/:requestId/history', validateRequest(detailSchema), controller.history);
  router.post('/:requestId/withdraw', requireFeatureActors('advisor'), validateRequest(withdrawalSchema), controller.withdraw);
  router.get('/:requestId', validateRequest(detailSchema), controller.detail);
  router.post('/:requestId/decision', requireFeatureActors('coordinator'), validateRequest(decisionSchema), controller.decide);
  return router;
}
