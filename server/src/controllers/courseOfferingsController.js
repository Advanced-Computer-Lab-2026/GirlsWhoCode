export function createCourseOfferingsController(service) {
  return async (req, res) => {
    const offering = await service.create(req.validated.body);
    res.status(201).json({ data: offering });
  };
}

export function instructorLookupController(lookup) {
  return async (req, res) => res.json(await lookup(req.validated.query));
}

export function listCourseOfferingsController(service) {
  return async (req, res) => res.json(await service.list(req.validated.query));
}

export function detailCourseOfferingController(service) {
  return async (req, res) => res.json({ data: await service.detail({ ...req.validated.query, ...req.validated.params }) });
}

export function updateOfferingController(service) {
  return async (req, res) => res.json({ data: await service.updateOffering({ ...req.validated.params, ...req.validated.query, patch: req.validated.body }) });
}
export function updateSlotController(service) {
  return async (req, res) => res.json({ data: await service.updateSlot({ ...req.validated.params, ...req.validated.query, patch: req.validated.body }) });
}

export function addSlotController(service) {
  return async (req, res) => res.status(201).json({ data: await service.addSlot({
    ...req.validated.params, ...req.validated.query, slot: req.validated.body,
  }) });
}

export function deleteOfferingController(service) {
  return async (req, res) => {
    await service.deleteOffering({ ...req.validated.params, ...req.validated.query });
    res.status(204).end();
  };
}
export function deleteSlotController(service) {
  return async (req, res) => {
    await service.deleteSlot({ ...req.validated.params, ...req.validated.query });
    res.status(204).end();
  };
}
