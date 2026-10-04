import { Router } from 'express';
import { createCourseOfferingsController } from '../controllers/courseOfferingsController.js';
import { validateCourseOfferingCreate } from '../validators/courseOfferingCreateSchema.js';

export function createCourseOfferingsRouter({ service, protections }) {
  const router = Router();
  const unavailable = (_req, res) => res.status(503).json({ error: {
    code: 'AUTH_INTEGRATION_REQUIRED',
    message: 'Shared authentication, Administrator authorization and CSRF integration are not available yet.',
  } });
  // Supply the team's requireAuth, requireActor('administrator'), and CSRF/origin
  // protections here. No public endpoint or alternate authentication is provided.
  router.post('/', ...(protections?.length ? protections : [unavailable]),
    validateCourseOfferingCreate, createCourseOfferingsController(service));
  return router;
}
