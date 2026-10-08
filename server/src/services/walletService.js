import { Student } from '../models/Student.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';

export async function getStudentWallet(userId, { page, limit }) {
  const student = await Student.findOne({
    userId,
    studentType: 'ADVISING',
  })
    .select('_id')
    .lean();

  if (!student) {
    return null;
  }

  const wallet = await StudentWallet.findOne({
    studentId: student._id,
  })
    .select('balance updatedAt')
    .lean();

  const filter = {
    studentId: student._id,
    status: 'SUCCEEDED',
    settlementOption: 'WALLET',
    recordType: { $in: ['REFUND', 'PAYMENT_ATTEMPT'] },
    balanceAfter: { $ne: null },
  };

  const [records, total] = await Promise.all([
    ExtraHoursFinancialRecord.find(filter)
      .sort({ occurredAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(
        '_id recordType amount occurredAt extraHoursRequestId transactionReference balanceAfter',
      )
      .lean(),

    ExtraHoursFinancialRecord.countDocuments(filter),
  ]);

  return {
    balance: wallet?.balance ?? 0,
    currency: 'EGP',

    transactions: records.map((record) => ({
      id: String(record._id),

      type:
        record.recordType === 'REFUND'
          ? 'REFUND_CREDIT'
          : 'PAYMENT_DEBIT',

      amount: record.amount,
      occurredAt: record.occurredAt,

      extraHoursRequestId: String(record.extraHoursRequestId),

      paymentReference: record.transactionReference,

      balanceAfter: record.balanceAfter,
    })),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}