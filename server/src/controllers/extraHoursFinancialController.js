import { listMyExtraHoursFinancialHistory } from "../services/extraHoursFinancialService.js";

export async function getMyExtraHoursFinancialHistory(req, res, next) {
  try {
    const result = await listMyExtraHoursFinancialHistory({
      actor: req.user.actor,
      currentStudentId: req.user.studentId,
      page: req.validated.query.page,
      pageSize: req.validated.query.pageSize,
    });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    next(error);
  }
}