import { Types } from "mongoose";
import { ExtraHoursFinancialRecord } from "../models/ExtraHoursFinancialRecord.js";
import { readFinancialReversalEligibility } from "./extraHoursFinancialReversalService.js";
import { Student } from "../models/Student.js";
import { findFinancialRecordBySettlementCode, readFinancialSettlementCodes } from "./financialSettlementCodes.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { buildStudentFinancialHistoryFilter, studentFinancialHistorySort } from "./studentFinancialHistoryQuery.js";
import { refundOutcomesForPage } from "./walletRefundOutcome.js";
function financialError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

/*
 * Requirement 97:
 * Advising Student views their own extra-hours
 * payment and deferred-charge history.
 */
export async function listMyExtraHoursFinancialHistory({
  actor,
  currentStudentId,
  page = 1,
  pageSize = 20,
  search = "",
  recordType = "",
  status = "",
  settlementOption = "",
  academicTermId = "",
  fromDate = "",
  toDate = "",
  sortBy = "date",
  sortOrder = "desc",
}) {
  if (actor !== "advising_student") {
    throw financialError(
      403,
      "FORBIDDEN",
      "Only Advising Students can view their financial history.",
    );
  }

  if (!currentStudentId) {
    throw financialError(
      403,
      "STUDENT_CONTEXT_REQUIRED",
      "Student context is required.",
    );
  }

  const skip =
    (page - 1) * pageSize;

  // Only IDs of this student's requests may be used for academic-term filtering.
  const requestIdsForTerm = academicTermId
    ? (await ExtraHoursRequest.find({
        studentId: currentStudentId,
        academicTermId,
      }).select("_id").lean()).map((request) => request._id)
    : null;

  const filter = buildStudentFinancialHistoryFilter({
    currentStudentId, search, recordType, status, settlementOption,
    fromDate, toDate, requestIdsForTerm,
  });
  const sort = studentFinancialHistorySort(sortBy, sortOrder);

  const [records, total] =
    await Promise.all([
      ExtraHoursFinancialRecord.find(
        filter,
      )
        .sort(sort)
        .skip(skip)
        .limit(pageSize)
        .select(
          [
            "_id",
            "extraHoursRequestId",
            "recordType",
            "status",
            "settlementOption",
            "amount",
            "transactionReference",
            "deferredChargeReference",
            "installmentReference",
            "installmentDueDate",
            "balanceAfter",
            "reversesRecordId",
            "occurredAt",
          ].join(" "),
        )
        .lean(),

      ExtraHoursFinancialRecord.countDocuments(
        filter,
      ),
    ]);

  // Enrich only this page's owned records with human-readable academic terms.
  // Do not expose other students' requests through a financial-history lookup.
  const requestIds = [...new Set(records.map((record) => String(record.extraHoursRequestId)))];
  const reversedIds = [...new Set(records
    .filter((record) => record.recordType === "REFUND" && record.reversesRecordId)
    .map((record) => String(record.reversesRecordId)))];
  const [reversedRecords, ownedRequests] = await Promise.all([
    reversedIds.length
      ? ExtraHoursFinancialRecord.find({
          _id: { $in: reversedIds }, studentId: currentStudentId,
          extraHoursRequestId: { $in: requestIds },
          recordType: "PAYMENT_ATTEMPT",
        }).select("_id extraHoursRequestId occurredAt transactionReference settlementOption").lean()
      : [],
    requestIds.length
      ? ExtraHoursRequest.find({
        _id: { $in: requestIds },
        studentId: currentStudentId,
      })
        .select("_id academicTermId requestedCourses.courseId")
        .populate({ path: "academicTermId", select: "academicYear season" })
        .populate({ path: "requestedCourses.courseId", select: "courseCode name" })
        .lean()
    : [],
  ]);
  // Refunds are separate immutable SUCCEEDED records. Decorate payment rows
  // with their linked outcome rather than changing the original payment status.
  // Query independently of the visible page, so filtering or pagination does not
  // hide a refund that belongs to a displayed payment.
  const paymentIdsOnPage = records
    .filter((record) => record.recordType === "PAYMENT_ATTEMPT" && record.status === "SUCCEEDED")
    .map((record) => record._id);
  const linkedRefunds = paymentIdsOnPage.length
    ? await ExtraHoursFinancialRecord.find({
        studentId: currentStudentId,
        extraHoursRequestId: { $in: requestIds },
        recordType: "REFUND",
        status: "SUCCEEDED",
        reversesRecordId: { $in: paymentIdsOnPage },
      }).select("_id extraHoursRequestId reversesRecordId amount").lean()
    : [];
  const refundOutcomes = refundOutcomesForPage(
    records.filter((record) => record.recordType === "PAYMENT_ATTEMPT" && record.status === "SUCCEEDED"),
    linkedRefunds,
  );
  const reversedById = new Map(reversedRecords.map((record) => [String(record._id), record]));
  const coursesByRequest = new Map(ownedRequests.map((request) => [
    String(request._id),
    (request.requestedCourses ?? []).map((item) => ({
      code: typeof item.courseId === "object" ? item.courseId?.courseCode ?? null : null,
      name: typeof item.courseId === "object" ? item.courseId?.name ?? null : null,
    })).filter((course) => course.code || course.name),
  ]));
  const academicTermsByRequest = new Map(ownedRequests.map((request) => {
    const term = request.academicTermId;
    return [String(request._id),
      term?.academicYear && term?.season
        ? { id: String(term._id), academicYear: term.academicYear, season: term.season }
        : null];
  }));

  return {
    records: records.map(
      (record) => ({
        id: String(record._id),

        extraHoursRequestId:
          String(
            record.extraHoursRequestId,
          ),

        academicTerm: academicTermsByRequest.get(String(record.extraHoursRequestId)) ?? null,
        courses: coursesByRequest.get(String(record.extraHoursRequestId)) ?? [],
        reversedPayment: record.recordType === "REFUND" && record.reversesRecordId
          && reversedById.has(String(record.reversesRecordId))
          ? (() => {
              const payment = reversedById.get(String(record.reversesRecordId));
              return {
                id: String(payment._id),
                occurredAt: payment.occurredAt,
                transactionReference: payment.transactionReference ?? null,
                settlementOption: payment.settlementOption ?? null,
              };
            })()
          : null,

        recordType:
          record.recordType,

        // Display-only outcome; the original financial record stays SUCCEEDED.
        refundOutcome: record.recordType === "PAYMENT_ATTEMPT" && record.status === "SUCCEEDED"
          ? refundOutcomes.get(String(record._id)) ?? null
          : null,

        status:
          record.status,

        settlementOption:
          record.settlementOption,

        amount:
          record.amount,

        transactionReference:
          record.transactionReference ??
          null,

        deferredChargeReference:
          record.deferredChargeReference ??
          null,

        installmentReference:
          record.installmentReference ??
          null,

        installmentDueDate:
          record.installmentDueDate ??
          null,

        balanceAfter:
          record.balanceAfter ??
          null,

        reversesRecordId:
          record.reversesRecordId
            ? String(
                record.reversesRecordId,
              )
            : null,

        occurredAt:
          record.occurredAt,
      }),
    ),

    pagination: {
      page,
      pageSize,
      total,

      totalPages:
        total === 0
          ? 0
          : Math.ceil(
              total / pageSize,
            ),
    },
  };
}

// Financial history can outlive the original request. Rank unique request IDs
// from the ledger before applying filters or pagination.
function findNumberedFinancialRequests(match) {
  return ExtraHoursFinancialRecord.aggregate([
    { $group: { _id: "$extraHoursRequestId" } },
    { $setWindowFields: { sortBy: { _id: 1 }, output: { requestNumber: { $documentNumber: {} } } } },
    { $match: match },
  ]);
}

async function readRequestNumbers(records) {
  const requestIds = [...new Set(records.map((record) => String(record.extraHoursRequestId)))];
  if (!requestIds.length) return new Map();

  const requests = await findNumberedFinancialRequests({
    _id: { $in: requestIds.map((id) => new Types.ObjectId(id)) },
  });
  return new Map(requests.map((request) => [String(request._id), request.requestNumber]));
}

async function buildStaffFinancialRecordFilter({ search, fromDate, toDate, settlementOption, status }) {
  const normalizedSearch = search.trim();
  const filter = {};

  if (normalizedSearch) {
    const contains = {
      $regex: normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
    const matchingStudents = await Student.find({ studentNumber: contains }).select("_id").lean();

    filter.$or = [
      { transactionReference: contains },
      { deferredChargeReference: contains },
    ];
    if (matchingStudents.length) {
      filter.$or.push({ studentId: { $in: matchingStudents.map((student) => student._id) } });
    }
    const numberedSettlement = await findFinancialRecordBySettlementCode(normalizedSearch);
    if (numberedSettlement) filter.$or.push({ _id: numberedSettlement._id });
    if (/^[a-f\d]{24}$/i.test(normalizedSearch)) {
      filter.$or.push({ extraHoursRequestId: normalizedSearch });
    } else if (/^#?[1-9]\d*$/.test(normalizedSearch)) {
      const requestNumber = Number(normalizedSearch.replace(/^#/, ""));
      if (Number.isSafeInteger(requestNumber)) {
        const [request] = await findNumberedFinancialRequests({ requestNumber });
        if (request) filter.$or.push({ extraHoursRequestId: request._id });
      }
    }
  }

  if (settlementOption) {
    filter.settlementOption =
      settlementOption;
  }

  if (status) {
    filter.status = status;
  }

  for (const [value, code, label] of [
    [fromDate, "INVALID_FROM_DATE", "From date"],
    [toDate, "INVALID_TO_DATE", "To date"],
  ]) {
    if (!value) continue;
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value) {
      throw financialError(400, code, `${label} must be a valid date.`);
    }
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw financialError(400, "INVALID_DATE_RANGE", "From date cannot be after to date.");
  }

  if (fromDate || toDate) {
    const cairoDay = {
      $dateToString: { date: "$occurredAt", format: "%Y-%m-%d", timezone: "Africa/Cairo" },
    };
    filter.$expr = { $and: [
      ...(fromDate ? [{ $gte: [cairoDay, fromDate] }] : []),
      ...(toDate ? [{ $lte: [cairoDay, toDate] }] : []),
    ] };
  }

  return filter;
}

/*
 * Requirement 98:
 * Coordinator/Admin views all extra-hours financial records.
 *
 * Requirement 99:
 * Search by student number, request ID,
 * transaction reference or deferred-charge reference.
 *
 * Requirement 100:
 * Filter by date, settlement option and status.
 */
export async function listAllExtraHoursFinancialRecords({
  actor,
  page = 1,
  pageSize = 20,
  search = "",
  fromDate = "",
  toDate = "",
  settlementOption = "",
  status = "",
}) {
  if (
    actor !== "coordinator" &&
    actor !== "administrator"
  ) {
    throw financialError(
      403,
      "FORBIDDEN",
      "Only Coordinators and Administrators can view all extra-hours financial records.",
    );
  }

  const filter = await buildStaffFinancialRecordFilter({ search, fromDate, toDate, settlementOption, status });

  const skip =
    (page - 1) * pageSize;

  const [records, total] =
    await Promise.all([
      ExtraHoursFinancialRecord.find(
        filter,
      )
        .sort({
          occurredAt: -1,
          _id: -1,
        })
        .skip(skip)
        .limit(pageSize)
        .populate({
          path: "studentId",
          select:
            "studentNumber userId",
          populate: {
            path: "userId",
            select:
              "fullName gucEmail",
          },
        })
        .select(
          [
            "_id",
            "studentId",
            "extraHoursRequestId",
            "recordType",
            "status",
            "settlementOption",
            "amount",
            "transactionReference",
            "deferredChargeReference",
            "installmentReference",
            "installmentDueDate",
            "balanceAfter",
            "reversesRecordId",
            "occurredAt",
          ].join(" "),
        )
        .lean(),

      ExtraHoursFinancialRecord.countDocuments(
        filter,
      ),
    ]);

  const [requestNumbers, settlementCodes] = await Promise.all([
    readRequestNumbers(records),
    readFinancialSettlementCodes(records),
  ]);

  return {
    records: records.map(
      (record) => ({
        id: String(record._id),

        student:
          record.studentId
            ? {
                id: String(
                  record
                    .studentId
                    ._id,
                ),

                studentNumber:
                  record
                    .studentId
                    .studentNumber ??
                  null,

                name:
                  record
                    .studentId
                    .userId
                    ?.fullName ??
                  null,

                email:
                  record
                    .studentId
                    .userId
                    ?.gucEmail ??
                  null,
              }
            : null,

        extraHoursRequestId:
          String(
            record.extraHoursRequestId,
          ),

        requestNumber: requestNumbers.get(String(record.extraHoursRequestId)) ?? null,
        settlementCode: settlementCodes.get(String(record._id)) ?? null,

        recordType:
          record.recordType,

        status:
          record.status,

        settlementOption:
          record.settlementOption,

        amount:
          record.amount,

        transactionReference:
          record.transactionReference ??
          null,

        deferredChargeReference:
          record.deferredChargeReference ??
          null,

        installmentReference:
          record.installmentReference ??
          null,

        installmentDueDate:
          record.installmentDueDate ??
          null,

        balanceAfter:
          record.balanceAfter ??
          null,

        reversesRecordId:
          record.reversesRecordId
            ? String(
                record.reversesRecordId,
              )
            : null,

        occurredAt:
          record.occurredAt,
      }),
    ),

    pagination: {
      page,
      pageSize,
      total,

      totalPages:
        total === 0
          ? 0
          : Math.ceil(
              total / pageSize,
            ),
    },
  };
}

/*
 * Requirement 101:
 * Coordinator/Admin views one extra-hours
 * financial record in detail.
 *
 * Requirement 102:
 * Also exposes whether the record has
 * already been reversed.
 */
export async function getExtraHoursFinancialRecordDetails({
  actor,
  recordId,
}) {
  if (
    actor !== "coordinator" &&
    actor !== "administrator"
  ) {
    throw financialError(
      403,
      "FORBIDDEN",
      "Only Coordinators and Administrators can view financial record details.",
    );
  }

  const record =
    await ExtraHoursFinancialRecord.findById(
      recordId,
    )
      .populate({
        path: "studentId",
        select:
          "studentNumber userId",

        populate: {
          path: "userId",
          select:
            "fullName gucEmail",
        },
      })
      .select(
        [
          "_id",
          "studentId",
          "extraHoursRequestId",
          "recordType",
          "status",
          "settlementOption",
          "amount",
          "transactionReference",
          "deferredChargeReference",
          "installmentReference",
          "installmentDueDate",
          "balanceAfter",
          "reversesRecordId",
          "reversalReason",
          "occurredAt",
        ].join(" "),
      )
      .lean();

  if (!record) {
    throw financialError(
      404,
      "FINANCIAL_RECORD_NOT_FOUND",
      "Financial record not found.",
    );
  }

  /*
   * Req 102:
   * Find a successful reversal that
   * points to this financial record.
   */
  const reversalRecord =
    await ExtraHoursFinancialRecord.findOne(
      {
        reversesRecordId:
          record._id,

        status:
          "SUCCEEDED",

        recordType: {
          $in: [
            "REFUND",
            "DEFERRED_CHARGE_CANCELLATION",
          ],
        },
      },
    )
      .select(
        "_id recordType occurredAt",
      )
      .lean();

  const [eligibility, requestNumbers, settlementCodes] = await Promise.all([
    readFinancialReversalEligibility(record, reversalRecord),
    readRequestNumbers([record]),
    readFinancialSettlementCodes([record]),
  ]);

  return {
    id:
      String(record._id),

    student:
      record.studentId
        ? {
            id: String(
              record.studentId
                ._id,
            ),

            studentNumber:
              record.studentId
                .studentNumber ??
              null,

            name:
              record.studentId
                .userId
                ?.fullName ??
              null,

            email:
              record.studentId
                .userId
                ?.gucEmail ??
              null,
          }
        : null,

    extraHoursRequestId:
      String(
        record.extraHoursRequestId,
      ),

    requestNumber: requestNumbers.get(String(record.extraHoursRequestId)) ?? null,
    settlementCode: settlementCodes.get(String(record._id)) ?? null,

    recordType:
      record.recordType,

    status:
      record.status,

    settlementOption:
      record.settlementOption,

    amount:
      record.amount,

    transactionReference:
      record.transactionReference ??
      null,

    deferredChargeReference:
      record.deferredChargeReference ??
      null,

    installmentReference:
      record.installmentReference ??
      null,

    installmentDueDate:
      record.installmentDueDate ??
      null,

    balanceAfter:
      record.balanceAfter ??
      null,

    /*
     * Used when THIS record itself
     * reverses another record.
     */
    reversesRecordId:
      record.reversesRecordId
        ? String(
            record.reversesRecordId,
          )
        : null,

    reversalReason: record.reversalReason ?? null,
    ...eligibility,

    occurredAt:
      record.occurredAt,

    /*
     * Req 102 metadata describing
     * whether THIS record has been
     * reversed by another record.
     */
    isReversed:
      Boolean(
        reversalRecord,
      ),

    reversalRecordId:
      reversalRecord
        ? String(
            reversalRecord._id,
          )
        : null,

    reversalType:
      reversalRecord
        ?.recordType ??
      null,

    reversedAt:
      reversalRecord
        ?.occurredAt ??
      null,
  };
}
/*
 * Requirement 127:
 * Coordinator/Admin exports all extra-hours financial
 * records matching the currently applied filters.
 */
export async function exportExtraHoursFinancialRecords({
  actor,
  search = "",
  fromDate = "",
  toDate = "",
  settlementOption = "",
  status = "",
}) {
  if (
    actor !== "coordinator" &&
    actor !== "administrator"
  ) {
    throw financialError(
      403,
      "FORBIDDEN",
      "Only Coordinators and Administrators can export extra-hours financial records.",
    );
  }

  const filter = await buildStaffFinancialRecordFilter({ search, fromDate, toDate, settlementOption, status });

  /*
   * Unlike Req 98, export has NO pagination.
   * Every matching filtered record is exported.
   */
  const records =
    await ExtraHoursFinancialRecord.find(
      filter,
    )
      .sort({
        occurredAt: -1,
        _id: -1,
      })
      .populate({
        path: "studentId",
        select:
          "studentNumber userId",

        populate: {
          path: "userId",
          select:
            "fullName gucEmail",
        },
      })
      .select(
        [
          "_id",
          "studentId",
          "extraHoursRequestId",
          "recordType",
          "status",
          "settlementOption",
          "amount",
          "transactionReference",
          "deferredChargeReference",
          "installmentReference",
          "installmentDueDate",
          "balanceAfter",
          "reversesRecordId",
          "occurredAt",
        ].join(" "),
      )
      .lean();

  const [requestNumbers, settlementCodes] = await Promise.all([
    readRequestNumbers(records),
    readFinancialSettlementCodes(records),
  ]);

  /*
   * Escape values safely for CSV.
   */
  const csvValue = (value) => {
    if (
      value === null ||
      value === undefined
    ) {
      return "";
    }

    let text =
      value instanceof Date
        ? value.toISOString()
        : String(value);

    /*
     * Avoid spreadsheet formula execution when
     * opening exported CSV files.
     */
    if (
      /^[=+\-@]/.test(text)
    ) {
      text = `'${text}`;
    }

    return `"${text.replace(
      /"/g,
      '""',
    )}"`;
  };

  const headers = [
    "Record ID",
    "Date",
    "Student Name",
    "Student Email",
    "Student Number",
    "Extra-Hours Request ID",
    "Extra-Hours Request Number",
    "Record Type",
    "Status",
    "Settlement Option",
    "Amount (EGP)",
    "Transaction Reference",
    "Deferred Charge Reference",
    "Installment Reference",
    "Installment Due Date",
    "Balance After (EGP)",
    "Reverses Record ID",
    "Settlement Code",
  ];

  const rows =
    records.map((record) => [
      record._id,

      record.occurredAt,

      record.studentId
        ?.userId
        ?.fullName ?? "",

      record.studentId
        ?.userId
        ?.gucEmail ?? "",

      record.studentId
        ?.studentNumber ?? "",

      record.extraHoursRequestId,
      requestNumbers.get(String(record.extraHoursRequestId)),

      record.recordType,

      record.status,

      record.settlementOption,

      record.amount,

      record.transactionReference ??
        "",

      record.deferredChargeReference ??
        "",

      record.installmentReference ??
        "",

      record.installmentDueDate ??
        "",

      record.balanceAfter ??
        "",

      record.reversesRecordId ??
        "",

      settlementCodes.get(String(record._id)),
    ]);

  return [
    headers
      .map(csvValue)
      .join(","),

    ...rows.map(
      (row) =>
        row
          .map(csvValue)
          .join(","),
    ),
  ].join("\r\n");
}