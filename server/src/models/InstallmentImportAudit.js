import mongoose from 'mongoose';

// Deployment must explicitly create this collection/index; importing is inert.
const schema = new mongoose.Schema({
  importKey: { type: String, required: true, immutable: true },
  digest: { type: String, required: true, immutable: true },
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  sourceSystem: { type: String, required: true, immutable: true },
  verificationReference: { type: String, required: true, immutable: true },
  createdCount: { type: Number, required: true, immutable: true },
  unchangedCount: { type: Number, required: true, immutable: true },
  installmentIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'StudentInstallment' }], required: true, immutable: true },
}, { timestamps: true, autoCreate: false, autoIndex: false });
schema.index({ importKey: 1 }, { unique: true });
export const InstallmentImportAudit = mongoose.model('InstallmentImportAudit', schema);
