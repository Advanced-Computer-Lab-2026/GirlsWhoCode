export function createExtraHoursController(service) {
  const handle = fn => async (req, res, next) => { try { await fn(req, res); } catch (error) { next(error); } };
  return {
    context: handle(async (req, res) => res.json({ data: await service.context(req.validated.query, req.user) })),
    create: handle(async (req, res) => res.status(201).json({ data: await service.create(req.validated.body, req.user) })),
    list: handle(async (req, res) => res.json(await service.list(req.validated.query, req.user))),
    options: handle(async (req, res) => res.json({ data: await service.options(req.user) })),
    detail: handle(async (req, res) => res.json({ data: await service.detail(req.validated.params.requestId, req.user) })),
    history: handle(async (req, res) => res.json({ data: await service.history(req.validated.params.requestId, req.user) })),
    withdraw: handle(async (req, res) => res.json({ data: await service.withdraw(req.validated.params.requestId, req.validated.body, req.user) })),
    decide: handle(async (req, res) => res.json({ data: await service.decide(req.validated.params.requestId, req.validated.body, req.user) })),
  };
}
