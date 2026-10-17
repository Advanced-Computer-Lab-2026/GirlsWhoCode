import { createOfferingDuplicationService, createOfferingDuplicationPreviewService } from '../services/courseOfferingDuplicationService.js';
export function offeringDuplicationController(duplicate = createOfferingDuplicationService()) {
  return async (req, res) => res.status(200).json({ data: await duplicate(req.validated.body) });
}

export function offeringDuplicationPreviewController(preview = createOfferingDuplicationPreviewService()) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    return res.json({ data: await preview(req.validated.query) });
  };
}
