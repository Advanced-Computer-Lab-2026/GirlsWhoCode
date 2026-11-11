import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, required: true },
  academicTermId: { type: mongoose.Schema.Types.ObjectId, required: true },
  recordId: { type: mongoose.Schema.Types.ObjectId, required: true },
  initiatedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  amountPiasters: { type: Number, required: true, validate: n => Number.isSafeInteger(n) && n > 0 },
  currency: { type: String, enum: ['EGP'], required: true },
  merchantId: { type: String, required: true },
  status: { type: String, enum: ['CREATING', 'PENDING', 'UNKNOWN', 'FAILED', 'CANCELLED', 'EXPIRED', 'SUCCEEDED'], required: true },
  provider: { type: String, enum: ['PAYMOB', 'STRIPE'] },
  creationKey: String,
  // Event IDs are added in the same transaction as settlement or review holds.
  processedEventIds: [String],
  // For Stripe, providerOrderId is the Checkout Session; transactionReference is the PaymentIntent.
  providerOrderId: String, providerIntentionId: String,
  checkoutUrl: { type: String, select: false },
  expiresAt: { type: Date, required: true },
  verifiedAt: Date, transactionReference: String,
  reconciliationRequired: { type: Boolean, default: false },
  reconciliationReason: { type: String, maxlength: 100 },
  conflictingTransactionReference: String,
}, { timestamps: true, autoCreate: false, autoIndex: false });
// One durable checkout per request. A processed checkout is not offered again;
// ambiguous creation is never repeated against a non-idempotent API.
schema.index({ requestId: 1 }, { unique: true });
schema.index({ providerOrderId: 1 }, { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string' } } });
export const ExtraHoursGatewayAttempt = mongoose.model('ExtraHoursGatewayAttempt', schema);
