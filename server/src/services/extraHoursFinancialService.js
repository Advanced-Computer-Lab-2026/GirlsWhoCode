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
  if (actor !== "advising_student") {
    throw financialError(
      403,
      "FORBIDDEN",
      "Only Advising Students can view their own extra-hours financial history.",
    );
  }

  if (!currentStudentId) {
    throw financialError(
      403,
      "STUDENT_PROFILE_REQUIRED",
      "An Advising Student profile is required.",
    );
  }

  const student = await Student.findOne({
    _id: currentStudentId,
    studentType: "ADVISING",
  })
    .select("_id studentNumber")
    .lean();

  if (!student) {
    throw financialError(
      404,
      "ADVISING_STUDENT_NOT_FOUND",
      "Advising Student profile not found.",
    );
  }

  const filter = {
    studentId: student._id,
  };

  const skip = (page - 1) * pageSize;

  const [records, total] = await Promise.all([
    ExtraHoursFinancialRecord.find(filter)
      .sort({
        occurredAt: -1,
        _id: -1,
      })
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

  return {
    studentId: String(student._id),
    studentNumber: student.studentNumber,

    records: records.map((record) => ({
      id: String(record._id),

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