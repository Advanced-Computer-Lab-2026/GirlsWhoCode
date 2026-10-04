export function createCourseOfferingsController(service) {
  return async (req, res) => {
    const offering = await service.create(req.validated.body);
    res.status(201).json({ data: offering });
  };
}
