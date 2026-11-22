import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, required: true },
  academicTermId: { type: mongoose.Schema.Types.ObjectId, required: true },
  recordId: { type: mongoose.Schema.Types.ObjectId, required: true },
  amountPiasters: { type: Number, required: true, validate: n => Number.isSafeInteger(n) && n > 0 },
  currency: { type: String, enum: ['EGP'], required: true },
  paymentMethod: { type: String, enum: ['WALLET', 'PAYMENT_GATEWAY'], required: true },
  transactionReference: { type: String, required: true },
  transactionKey: { type: String, required: true },
  provider: { type: String, enum: ['INTERNAL_WALLET', 'PAYMOB', 'STRIPE'], required: true },
  merchantId: String, providerOrderId: String,
  verifiedAt: { type: Date, required: true },
  blocked: { type: Boolean, default: false },
}, { versionKey: false, autoCreate: false, autoIndex: false });
// A refunded request may have multiple legitimate paid events. Each has its own recordId.
schema.index({ requestId: 1 });
schema.index({ recordId: 1 }, { unique: true });
schema.index({ transactionKey: 1 }, { unique: true });
export const ExtraHoursPaymentEvidence = mongoose.model('ExtraHoursPaymentEvidence', schema);
