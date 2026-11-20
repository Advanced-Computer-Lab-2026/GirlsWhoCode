import {
  exportExtraHoursFinancialRecords,
  getExtraHoursFinancialRecordDetails,
  listAllExtraHoursFinancialRecords,
  listMyExtraHoursFinancialHistory,
} from "../services/extraHoursFinancialService.js";

import {
  reverseExtraHoursFinancialRecord,
} from "../services/extraHoursFinancialReversalService.js";

export async function getMyExtraHoursFinancialHistory(
  req,
  res,
  next,
) {
  try {
    const result =
      await listMyExtraHoursFinancialHistory({
        actor: req.user.actor,
        currentStudentId:
          req.user.studentId,
        page:
          req.validated.query.page,
        pageSize:
          req.validated.query.pageSize,
        search: req.validated.query.search,
        recordType: req.validated.query.recordType,
        status: req.validated.query.status,
        settlementOption: req.validated.query.settlementOption,
        academicTermId: req.validated.query.academicTermId,
        fromDate: req.validated.query.fromDate,
        toDate: req.validated.query.toDate,
        sortBy: req.validated.query.sortBy,
        sortOrder: req.validated.query.sortOrder,
      });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllExtraHoursFinancialRecords(
  req,
  res,
  next,
) {
  try {
    const result =
      await listAllExtraHoursFinancialRecords({
        actor: req.user.actor,
        page:
          req.validated.query.page,
        pageSize:
          req.validated.query.pageSize,
        search:
          req.validated.query.search,
        fromDate:
          req.validated.query.fromDate,
        toDate:
          req.validated.query.toDate,
        settlementOption:
          req.validated.query
            .settlementOption,
        status:
          req.validated.query.status,
      });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/*
 * Requirement 127:
 * Coordinator/Admin exports all extra-hours
 * financial records matching the applied filters.
 */
export async function exportExtraHoursFinancialRecordsController(
  req,
  res,
  next,
) {
  try {
    const csv =
      await exportExtraHoursFinancialRecords({
        actor: req.user.actor,

        search:
          req.validated.query.search,

        fromDate:
          req.validated.query.fromDate,

        toDate:
          req.validated.query.toDate,

        settlementOption:
          req.validated.query
            .settlementOption,

        status:
          req.validated.query.status,
      });

    const timestamp =
      new Date()
        .toISOString()
        .slice(0, 10);

    res.setHeader(
      "Content-Type",
      "text/csv; charset=utf-8",
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="extra-hours-financial-records-${timestamp}.csv"`,
    );

    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}

export async function getExtraHoursFinancialRecordDetailsController(
  req,
  res,
  next,
) {
  try {
    const result =
      await getExtraHoursFinancialRecordDetails({
        actor: req.user.actor,
        recordId:
          req.validated.params.recordId,
      });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function reverseExtraHoursFinancialRecordController(
  req,
  res,
  next,
) {
  try {
    const result =
      await reverseExtraHoursFinancialRecord({
        actor: req.user,
        recordId:
          req.validated.params.recordId,
        reason:
          req.validated.body.reason,
      });

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    next(error);
  }
}