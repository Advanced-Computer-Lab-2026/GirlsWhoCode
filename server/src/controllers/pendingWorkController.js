
import { readPendingWork } from "../services/pending-work/readPendingWork.js";
import { readPendingWorkGroups } from "../services/pending-work/readPendingWorkGroups.js";

export async function listPendingWork(req, res, next) {
  try {
    const options = req.validated.query;

    const [students, groups] = await Promise.all([
      readPendingWork(options),
      readPendingWorkGroups(options),
    ]);

    return res.status(200).json({
      data: students.data,
      meta: students.meta,
      groups,
    });
  } catch (error) {
    next(error);
  }
}
