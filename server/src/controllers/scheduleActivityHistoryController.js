
import { readScheduleActivityHistory } from "../services/schedule-activity-history/readScheduleActivityHistory.js";

export async function listScheduleActivityHistory(req, res, next) {
  try {
    const result = await readScheduleActivityHistory(
      req.validated.query,
    );

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getStudentScheduleActivityHistory(
  req,
  res,
  next,
) {
  try {
    const result = await readScheduleActivityHistory({
      ...req.validated.query,
      studentId: req.validated.params.studentId,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
