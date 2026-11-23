import { isAuthenticated } from '../middleware/isAuthenticated.js';
import { requireAdministrator } from '../middleware/requireAdministrator.js';
import { requireCsrfToken } from '../middleware/csrfProtection.js';
import { validateOfferingDuplication, validateOfferingDuplicationPreview } from '../validators/courseOfferingDuplicationSchema.js';
import { offeringDuplicationController, offeringDuplicationPreviewController } from '../controllers/courseOfferingDuplicationController.js';
import { CourseOfferingError, listOfferingInstructors } from '../services/courseOfferingsService.js';
import { validateOfferingDelete, validateSlotDelete } from '../validators/courseOfferingDeleteSchema.js';
import { validateOfferingUpdate, validateSlotUpdate, validateSlotAddition } from '../validators/courseOfferingUpdateSchema.js';
import { Router } from 'express';
import { createCourseOfferingsController, listCourseOfferingsController, detailCourseOfferingController, updateOfferingController, updateSlotController, addSlotController, deleteOfferingController, deleteSlotController } from '../controllers/courseOfferingsController.js';
import { validateCourseOfferingCreate } from '../validators/courseOfferingCreateSchema.js';

import { validateCourseOfferingList, validateCourseOfferingDetail, validateInstructorLookup } from '../validators/courseOfferingViewSchema.js';
import { instructorLookupController } from '../controllers/courseOfferingsController.js';

export function createCourseOfferingsRouter({ service, protections, readProtections, listProtections, instructorLookup = listOfferingInstructors, duplicate, preview }) {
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
  const listChain = listProtections?.length ? listProtections : readChain;
  router.get('/', ...listChain, validateCourseOfferingList, listCourseOfferingsController(service));
  router.get('/lookups/instructors', ...readChain, validateInstructorLookup, instructorLookupController(instructorLookup));
  router.get('/duplication-preview', ...readChain, validateOfferingDuplicationPreview, offeringDuplicationPreviewController(preview));
  router.get('/:offeringId', ...readChain, validateCourseOfferingDetail, detailCourseOfferingController(service));
  const mutationChain = protections?.length ? protections : [unavailable];
  router.post('/duplicate', ...mutationChain, validateOfferingDuplication, offeringDuplicationController(duplicate));
  router.patch('/:offeringId', ...mutationChain, validateOfferingUpdate, updateOfferingController(service));
  router.post('/:offeringId/slots', ...mutationChain, validateSlotAddition, addSlotController(service));
  router.patch('/:offeringId/slots/:slotId', ...mutationChain, validateSlotUpdate, updateSlotController(service));
  router.delete('/:offeringId', ...mutationChain, validateOfferingDelete, deleteOfferingController(service));
  router.delete('/:offeringId/slots/:slotId', ...mutationChain, validateSlotDelete, deleteSlotController(service));
  router.use((error, _req, res, next) => {
    if (!(error instanceof CourseOfferingError)) return next(error);
    return res.status(error.status).json({ error: {
      code: error.code, message: error.message,
      ...(error.details ? { details: error.details } : {}),
    } });
  });
  return router;
}

// Production composition uses the same trusted session loader and role check as
// the shared Administrator endpoints. The unconfigured factory stays fail-closed.
export function createAuthenticatedCourseOfferingsRouter({ service, duplicate, preview }) {
  return createCourseOfferingsRouter({ service, duplicate, preview,
    listProtections: [isAuthenticated, (req, res, next) => {
      if (req.user?.role === 'COORDINATOR') return next();
      return requireAdministrator(req, res, next);
    }],
    readProtections: [isAuthenticated, requireAdministrator],
    protections: [isAuthenticated, requireAdministrator, requireCsrfToken],
  });
}
