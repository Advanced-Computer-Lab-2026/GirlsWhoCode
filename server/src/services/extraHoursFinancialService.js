import { ExtraHoursFinancialRecord } from "../models/ExtraHoursFinancialRecord.js";
import { Student } from "../models/Student.js";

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

}) {
  // ... your existing Req 97 code exactly as is
}

/*
 * Requirement 98:
 * Coordinator/Admin views all extra-hours financial records.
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
const normalizedSearch = search.trim();

const filter = {};

if (normalizedSearch) {
  const matchingStudents = await Student.find({
    studentNumber: {
      $regex: normalizedSearch,
      $options: "i",
    },
  })
    .select("_id")
    .lean();

  const matchingStudentIds = matchingStudents.map(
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

  if (matchingStudentIds.length > 0) {
    filter.$or.push({
      studentId: {
        $in: matchingStudentIds,
      },
    });
  }

  if (/^[a-f\d]{24}$/i.test(normalizedSearch)) {
    filter.$or.push({
      extraHoursRequestId: normalizedSearch,
    });
  }
}
if (settlementOption) {
  filter.settlementOption = settlementOption;
}

if (status) {
  filter.status = status;
}

if (fromDate || toDate) {
  filter.occurredAt = {};

  if (fromDate) {
    const start = new Date(`${fromDate}T00:00:00.000Z`);

    if (Number.isNaN(start.getTime())) {
      throw financialError(
        400,
        "INVALID_FROM_DATE",
        "Invalid fromDate value.",
      );
    }

    filter.occurredAt.$gte = start;
  }

  if (toDate) {
    const end = new Date(`${toDate}T23:59:59.999Z`);

    if (Number.isNaN(end.getTime())) {
      throw financialError(
        400,
        "INVALID_TO_DATE",
        "Invalid toDate value.",
      );
    }

    filter.occurredAt.$lte = end;
  }
}

if (
  filter.occurredAt?.$gte &&
  filter.occurredAt?.$lte &&
  filter.occurredAt.$gte > filter.occurredAt.$lte
) {
  throw financialError(
    400,
    "INVALID_DATE_RANGE",
    "fromDate cannot be after toDate.",
  );
}
  const skip = (page - 1) * pageSize;
  

  const [records, total] = await Promise.all([
    ExtraHoursFinancialRecord.find(filter)
      .sort({
        occurredAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(pageSize)
      .populate({
  path: "studentId",
  select: "studentNumber userId",
  populate: {
    path: "userId",
    select: "fullName gucEmail",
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

   ExtraHoursFinancialRecord.countDocuments(filter),
  ]);

  return {
    records: records.map((record) => ({
      id: String(record._id),

      student: record.studentId
        ? {
            id: String(record.studentId._id),
            studentNumber:
              record.studentId.studentNumber ?? null,
           name:
  record.studentId.userId?.fullName ?? null,
email:
  record.studentId.userId?.gucEmail ?? null,
          }
        : null,

      extraHoursRequestId: String(
        record.extraHoursRequestId,
      ),

      recordType: record.recordType,
      status: record.status,
      settlementOption:
        record.settlementOption,

      amount: record.amount,

      transactionReference:
        record.transactionReference ?? null,

      deferredChargeReference:
        record.deferredChargeReference ?? null,

      installmentReference:
        record.installmentReference ?? null,

      installmentDueDate:
        record.installmentDueDate ?? null,

      balanceAfter:
        record.balanceAfter ?? null,

      reversesRecordId:
        record.reversesRecordId
          ? String(record.reversesRecordId)
          : null,

      occurredAt: record.occurredAt,
    })),

    pagination: {
      page,
      pageSize,
      total,
      totalPages:
        total === 0
          ? 0
          : Math.ceil(total / pageSize),
    },
  };
}
/*
 * Requirement 101:
 * Coordinator/Admin views one extra-hours financial record in detail.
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

  const record = await ExtraHoursFinancialRecord.findById(
    recordId,
  )
    .populate({
      path: "studentId",
      select: "studentNumber userId",
      populate: {
        path: "userId",
        select: "fullName gucEmail",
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

  return {
    id: String(record._id),

    student: record.studentId
      ? {
          id: String(record.studentId._id),
          studentNumber:
            record.studentId.studentNumber ?? null,
          name:
            record.studentId.userId?.fullName ?? null,
          email:
            record.studentId.userId?.gucEmail ?? null,
        }
      : null,

    extraHoursRequestId: String(
      record.extraHoursRequestId,
    ),

    recordType: record.recordType,
    status: record.status,
    settlementOption:
      record.settlementOption,

    amount: record.amount,

    transactionReference:
      record.transactionReference ?? null,

    deferredChargeReference:
      record.deferredChargeReference ?? null,

    installmentReference:
      record.installmentReference ?? null,

    installmentDueDate:
      record.installmentDueDate ?? null,

    balanceAfter:
      record.balanceAfter ?? null,

    reversesRecordId:
      record.reversesRecordId
        ? String(record.reversesRecordId)
        : null,

    occurredAt: record.occurredAt,
  };
}