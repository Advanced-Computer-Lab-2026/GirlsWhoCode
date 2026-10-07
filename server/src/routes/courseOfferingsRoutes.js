import { validateOfferingDelete, validateSlotDelete } from '../validators/courseOfferingDeleteSchema.js';
import { validateOfferingUpdate, validateSlotUpdate } from '../validators/courseOfferingUpdateSchema.js';
import { Router } from 'express';
import { createCourseOfferingsController, listCourseOfferingsController, detailCourseOfferingController, updateOfferingController, updateSlotController, deleteOfferingController, deleteSlotController } from '../controllers/courseOfferingsController.js';
import { validateCourseOfferingCreate } from '../validators/courseOfferingCreateSchema.js';

import { validateCourseOfferingList, validateCourseOfferingDetail } from '../validators/courseOfferingViewSchema.js';

export function createCourseOfferingsRouter({ service, protections, readProtections }) {
  const router = Router();
  const unavailable = (_req, res) => res.status(503).json({ error: {
    code: 'AUTH_INTEGRATION_REQUIRED',
    message: 'Shared authentication, Administrator authorization and CSRF integration are not available yet.',
  } });
  // Supply the team's requireAuth, requireActor('administrator'), and CSRF/origin
  // protections here. No public endpoint or alternate authentication is provided.
  router.post('/', ...(protections?.length ? protections : [unavailable]),
    validateCourseOfferingCreate, createCourseOfferingsController(service));
  const readUnavailable = (_req, res) => res.status(503).json({ error: {
    code: 'AUTH_INTEGRATION_REQUIRED',
    message: 'Shared authentication and Administrator authorization integration are not available yet.',
  } });
  // GET requires shared authentication/Administrator authorization, not mutation CSRF.
  const readChain = readProtections?.length ? readProtections : [readUnavailable];
  router.get('/', ...readChain, validateCourseOfferingList, listCourseOfferingsController(service));
  router.get('/:offeringId', ...readChain, validateCourseOfferingDetail, detailCourseOfferingController(service));
  const mutationChain = protections?.length ? protections : [unavailable];
  router.patch('/:offeringId', ...mutationChain, validateOfferingUpdate, updateOfferingController(service));
  router.patch('/:offeringId/slots/:slotId', ...mutationChain, validateSlotUpdate, updateSlotController(service));
  router.delete('/:offeringId', ...mutationChain, validateOfferingDelete, deleteOfferingController(service));
  router.delete('/:offeringId/slots/:slotId', ...mutationChain, validateSlotDelete, deleteSlotController(service));
  return router;
}
