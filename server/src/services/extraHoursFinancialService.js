import { ExtraHoursFinancialRecord } from "../models/ExtraHoursFinancialRecord.js";
import { Student } from "../models/Student.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { buildStudentFinancialHistoryFilter, studentFinancialHistorySort } from "./studentFinancialHistoryQuery.js";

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
  const ownedRequests = requestIds.length
    ? await ExtraHoursRequest.find({
        _id: { $in: requestIds },
        studentId: currentStudentId,
      })
        .select("_id academicTermId")
        .populate({ path: "academicTermId", select: "academicYear season" })
        .lean()
    : [];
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

  const normalizedSearch =
    search.trim();

  const filter = {};

  if (normalizedSearch) {
    const matchingStudents =
      await Student.find({
        studentNumber: {
          $regex:
            normalizedSearch,
          $options: "i",
        },
      })
        .select("_id")
        .lean();

    const matchingStudentIds =
      matchingStudents.map(
        (student) =>
          student._id,
      );

    filter.$or = [
      {
        transactionReference: {
          $regex:
            normalizedSearch,
          $options: "i",
        },
      },
      {
        deferredChargeReference: {
          $regex:
            normalizedSearch,
          $options: "i",
        },
      },
    ];

    if (
      matchingStudentIds.length >
      0
    ) {
      filter.$or.push({
        studentId: {
          $in:
            matchingStudentIds,
        },
      });
    }

    if (
      /^[a-f\d]{24}$/i.test(
        normalizedSearch,
      )
    ) {
      filter.$or.push({
        extraHoursRequestId:
          normalizedSearch,
      });
    }
  }

  if (settlementOption) {
    filter.settlementOption =
      settlementOption;
  }

  if (status) {
    filter.status = status;
  }

  if (fromDate || toDate) {
    filter.occurredAt = {};

    if (fromDate) {
      const start =
        new Date(
          `${fromDate}T00:00:00.000Z`,
        );

      if (
        Number.isNaN(
          start.getTime(),
        )
      ) {
        throw financialError(
          400,
          "INVALID_FROM_DATE",
          "Invalid fromDate value.",
        );
      }

      filter.occurredAt.$gte =
        start;
    }

    if (toDate) {
      const end =
        new Date(
          `${toDate}T23:59:59.999Z`,
        );

      if (
        Number.isNaN(
          end.getTime(),
        )
      ) {
        throw financialError(
          400,
          "INVALID_TO_DATE",
          "Invalid toDate value.",
        );
      }

      filter.occurredAt.$lte =
        end;
    }
  }

  if (
    filter.occurredAt?.$gte &&
    filter.occurredAt?.$lte &&
    filter.occurredAt.$gte >
      filter.occurredAt.$lte
  ) {
    throw financialError(
      400,
      "INVALID_DATE_RANGE",
      "fromDate cannot be after toDate.",
    );
  }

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

  const normalizedSearch =
    search.trim();

  const filter = {};

  /*
   * Reuse the same search behavior as Req 99:
   * - student number
   * - transaction reference
   * - deferred-charge reference
   * - request ID
   */
  if (normalizedSearch) {
    const matchingStudents =
      await Student.find({
        studentNumber: {
          $regex: normalizedSearch,
          $options: "i",
        },
      })
        .select("_id")
        .lean();

    const matchingStudentIds =
      matchingStudents.map(
        (student) => student._id,
      );

    filter.$or = [
      {
        transactionReference: {
          $regex: normalizedSearch,
          $options: "i",
        },
      },
      {
        deferredChargeReference: {
          $regex: normalizedSearch,
          $options: "i",
        },
      },
    ];

    if (
      matchingStudentIds.length > 0
    ) {
      filter.$or.push({
        studentId: {
          $in: matchingStudentIds,
        },
      });
    }

    if (
      /^[a-f\d]{24}$/i.test(
        normalizedSearch,
      )
    ) {
      filter.$or.push({
        extraHoursRequestId:
          normalizedSearch,
      });
    }
  }

  /*
   * Reuse the same filters as Req 100.
   */
  if (settlementOption) {
    filter.settlementOption =
      settlementOption;
  }

  if (status) {
    filter.status = status;
  }

  if (fromDate || toDate) {
    filter.occurredAt = {};

    if (fromDate) {
      const start =
        new Date(
          `${fromDate}T00:00:00.000Z`,
        );

      if (
        Number.isNaN(
          start.getTime(),
        )
      ) {
        throw financialError(
          400,
          "INVALID_FROM_DATE",
          "Invalid fromDate value.",
        );
      }

      filter.occurredAt.$gte =
        start;
    }

    if (toDate) {
      const end =
        new Date(
          `${toDate}T23:59:59.999Z`,
        );

      if (
        Number.isNaN(
          end.getTime(),
        )
      ) {
        throw financialError(
          400,
          "INVALID_TO_DATE",
          "Invalid toDate value.",
        );
      }

      filter.occurredAt.$lte =
        end;
    }
  }

  if (
    filter.occurredAt?.$gte &&
    filter.occurredAt?.$lte &&
    filter.occurredAt.$gte >
      filter.occurredAt.$lte
  ) {
    throw financialError(
      400,
      "INVALID_DATE_RANGE",
      "fromDate cannot be after toDate.",
    );
  }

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