import mongoose from "mongoose";
const recordTypeEnum = [ 'PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION', 'PAYMENT_ATTEMPT_CANCELLATION', 'REFUND_CANCELLATION' ];
const statusEnum = ['PENDING', 'SUCCEEDED','FAILED', 'CANCELLED'];
const extraHoursFinancialRecordSchema = new mongoose.Schema({
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    extraHoursRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExtraHoursRequest', required: true },
    walletId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentWallet', nullable: true },
    recordType: { type: String, enum: recordTypeEnum, required: true },
    status: { type: String, enum: statusEnum, required: true, default: 'PENDING' },
    settlementOption: { type: Object, default: {} },
    amount: { type: Number, required: true, min: 0 },
    description: { type: String, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
});

const ExtraHoursFinancialRecord = mongoose.model('ExtraHoursFinancialRecord', extraHoursFinancialRecordSchema);

export { ExtraHoursFinancialRecord };