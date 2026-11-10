import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      immutable: true,
    },

    installmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentInstallment',
      required: true,
      immutable: true,
    },

    extraHoursRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExtraHoursRequest',
      required: true,
      immutable: true,
    },

    postingKey: {
      type: String,
      required: true,
      immutable: true,
    },

    amountPiasters: {
      type: Number,
      required: true,
      immutable: true,
      validate: value =>
        Number.isSafeInteger(value) && value > 0,
    },

    currency: {
      type: String,
      enum: ['EGP'],
      required: true,
      immutable: true,
    },

    status: {
      type: String,
      enum: ['OUTSTANDING', 'CANCELLED'],
      required: true,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancelledByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    cancellationReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
  },
);

schema.index(
  { postingKey: 1 },
  { unique: true },
);

schema.index(
  { extraHoursRequestId: 1 },
  { unique: true },
);

schema.index({
  studentId: 1,
  installmentId: 1,
});

export const InstallmentDeferredCharge =
  mongoose.model(
    'InstallmentDeferredCharge',
    schema,
  );