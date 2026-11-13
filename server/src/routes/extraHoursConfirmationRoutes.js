import { extraHoursPaymentVerifier } from '../services/extraHoursPaymentEvidenceService.js';
import { extraHoursPaidReceiptPdf } from '../services/extraHoursPaidReceiptPdf.js';
import { Router } from 'express';
import { requireFeatureUser, requireFeatureActors } from '../middleware/requireFeatureUser.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { extraHoursConfirmationSchema } from '../validation/extraHoursConfirmationSchema.js';
import { createExtraHoursConfirmationService } from '../services/extraHoursConfirmationService.js';
import { extraHoursConfirmationDocument } from '../services/extraHoursConfirmationDocument.js';

// View and download independently authenticate and re-read owned evidence.
export function createExtraHoursConfirmationRouter({ service = createExtraHoursConfirmationService({ paymentVerifier: extraHoursPaymentVerifier }) } = {}) {
  const router = Router();
  router.use(requireFeatureUser, requireFeatureActors('advising_student'));
  router.use((req, res, next) => {
    if (req.user.studentType !== 'ADVISING') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You cannot access this resource.' } });
    }
    next();
  });
  router.get('/:requestId/confirmation', validateRequest(extraHoursConfirmationSchema), async (req, res) => {
    res.json({ data: await service.get({ requestId: req.validated.params.requestId, studentId: req.user.studentId }) });
  });
  router.get('/:requestId/confirmation/download', validateRequest(extraHoursConfirmationSchema), async (req, res) => {
    const confirmation = await service.get({ requestId: req.validated.params.requestId, studentId: req.user.studentId });
    if (confirmation.status !== 'AVAILABLE' || !confirmation.downloadAvailable) {
      return res.status(409).json({ error: { code: 'CONFIRMATION_UNAVAILABLE', message: 'A verified settlement confirmation is not available.' } });
    }
    const paid = confirmation.documentType === 'PAID_RECEIPT';
    const file = paid ? await extraHoursPaidReceiptPdf(confirmation) : extraHoursConfirmationDocument(confirmation);
    res.set('Cache-Control', 'no-store').vary('Cookie').set('X-Content-Type-Options', 'nosniff')
      .attachment(file.filename).type(paid ? 'application/pdf' : 'text/plain; charset=utf-8').send(paid ? file.buffer : file.text);
  });
  return router;
}
