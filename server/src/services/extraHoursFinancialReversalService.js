import { notifyCoordinatorAction, notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { ExtraHoursFinancialRecord } from "../models/ExtraHoursFinancialRecord.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { StudentWallet } from "../models/StudentWallet.js";
import { InstallmentDeferredCharge } from "../models/InstallmentDeferredCharge.js";
import { Schedule } from "../models/Schedule.js";
import { CourseOffering } from "../models/CourseOffering.js";

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function validDate(value) {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

function sameId(a, b) {
  return String(a) === String(b);
}

function amountToPiasters(value) {
  if (
    !Number.isFinite(value) ||
    value <= 0
  ) {
    fail(
      409,
      "INVALID_FINANCIAL_AMOUNT",
      "The financial record has an invalid amount.",
    );
  }

  const piasters = Math.round(value * 100);

  if (
    !Number.isSafeInteger(piasters) ||
    Math.abs(value * 100 - piasters) > 1e-6
  ) {
    fail(
      409,
      "INVALID_FINANCIAL_AMOUNT",
      "The financial amount cannot be represented exactly.",
    );
  }

  return piasters;
}

function piastersToAmount(value) {
  const amount = value / 100;

  if (amountToPiasters(amount) !== value) {
    fail(
      409,
      "PAYMENT_PRECISION_UNSUPPORTED",
      "The wallet balance cannot be represented exactly.",
    );
  }

  return amount;
}

function validateActor(actor) {
  if (
    !actor ||
    !["coordinator", "administrator"].includes(
      actor.actor,
    ) ||
    !actor.id
  ) {
    fail(
      403,
      "FORBIDDEN",
      "Only Coordinators and Administrators can reverse extra-hours financial actions.",
    );
  }
}

async function removeUnappliedScheduleAdditions({
  request,
  session,
}) {
  const schedule = await Schedule.findOne({
    studentId: request.studentId,
    academicTermId: request.academicTermId,
    state: {
      $in: [
        "DRAFT",
        "READY_FOR_STUDENT_REVIEW",
      ],
    },
  }).session(session);

  if (!schedule) {
    return {
      removedAssignments: 0,
    };
  }

  const matchingAssignments =
    schedule.courseAssignments.filter(
      (assignment) =>
        assignment.addedByExtraHoursRequestId &&
        sameId(
          assignment.addedByExtraHoursRequestId,
          request._id,
        ),
    );

  if (matchingAssignments.length === 0) {
    return {
      removedAssignments: 0,
    };
  }

  /*
   * These assignments may have reserved slot capacity.
   * Release that capacity before removing them.
   */
  for (const assignment of matchingAssignments) {
    for (const slotId of assignment.assignedSlotIds) {
      const result = await CourseOffering.updateOne(
        {
          _id: assignment.courseOfferingId,
          slots: {
            $elemMatch: {
              _id: slotId,
              assignedStudentCount: {
                $gt: 0,
              },
            },
          },
        },
        {
          $inc: {
            "slots.$.assignedStudentCount": -1,
          },
        },
        {
          session,
        },
      );

      if (result.modifiedCount !== 1) {
        fail(
          409,
          "SLOT_COUNT_INCONSISTENT",
          "A reserved schedule slot has an invalid assigned student count.",
        );
      }
    }
  }

  schedule.courseAssignments =
    schedule.courseAssignments.filter(
      (assignment) =>
        !(
          assignment.addedByExtraHoursRequestId &&
          sameId(
            assignment.addedByExtraHoursRequestId,
            request._id,
          )
        ),
    );

  schedule.version += 1;

  await schedule.save({
    session,
  });

  return {
    removedAssignments:
      matchingAssignments.length,
  };
}

async function refundPaidCharge({
  originalRecord,
  request,
  actor,
  reason,
  at,
  session,
}) {
  if (
    request.settlementStatus !== "PAID"
  ) {
    fail(
      409,
      "REFUND_STATE_CONFLICT",
      "The cancelled request is not currently in a paid settlement state.",
    );
  }

  if (
    ![
      "WALLET",
      "PAYMENT_GATEWAY",
    ].includes(originalRecord.settlementOption)
  ) {
    fail(
      409,
      "REFUND_NOT_SUPPORTED",
      "This payment method cannot be refunded through this action.",
    );
  }

  const refundPiasters =
    amountToPiasters(originalRecord.amount);

  let wallet = await StudentWallet.findOne({
    studentId: originalRecord.studentId,
  }).session(session);

  let balanceAfter;

  if (!wallet) {
    balanceAfter =
      piastersToAmount(refundPiasters);

    const created = await StudentWallet.create(
      [
        {
          studentId: originalRecord.studentId,
          balance: balanceAfter,
          updatedAt: at,
        },
      ],
      { session },
    );

    wallet = created[0];
  } else {
   const actualBalancePiasters =
  wallet.balance === 0
    ? 0
    : amountToPiasters(wallet.balance);

    const nextBalancePiasters =
      actualBalancePiasters + refundPiasters;

    balanceAfter =
      piastersToAmount(nextBalancePiasters);

    const updated =
      await StudentWallet.updateOne(
        {
          _id: wallet._id,
          studentId: originalRecord.studentId,
          balance: wallet.balance,
        },
        {
          $set: {
            balance: balanceAfter,
            updatedAt: at,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

    if (updated.modifiedCount !== 1) {
      fail(
        409,
        "WALLET_CHANGED",
        "The student's wallet changed. Refresh before retrying the refund.",
      );
    }
  }

  const refundReference =
    `REFUND-${randomUUID()}`;

  const created =
    await ExtraHoursFinancialRecord.create(
      [
        {
          studentId:
            originalRecord.studentId,

          extraHoursRequestId:
            originalRecord.extraHoursRequestId,

          walletId: wallet._id,

          recordType: "REFUND",

          status: "SUCCEEDED",

          settlementOption:
            originalRecord.settlementOption,

          amount: originalRecord.amount,

          currency: "EGP",

          transactionReference:
            refundReference,

          balanceAfter,

          reversesRecordId:
            originalRecord._id,

          reversalRequestedByUserId:
            actor.id,

          reversalRequestedAt: at,

          reversalReason: reason,

          reversalProcessedByUserId:
            actor.id,

          reversalProcessedAt: at,

          occurredAt: at,

          createdAt: at,
        },
      ],
      {
        session,
      },
    );

  const updatedRequest =
    await ExtraHoursRequest.updateOne(
      {
        _id: request._id,
        studentId: request.studentId,
        requestStatus: "CANCELLED",
        settlementStatus: "PAID",
      },
      {
        $set: {
          settlementStatus: "REFUNDED",
        },

        $push: {
          statusHistory: {
            eventType: "SETTLEMENT_STATUS",
            value: "REFUNDED",
            changedByUserId: actor.id,
            changedAt: at,
            note:
              "Cancelled extra-hours request payment refunded to the student wallet.",
          },
        },
      },
      {
        session,
        runValidators: true,
      },
    );

  if (updatedRequest.modifiedCount !== 1) {
    fail(
      409,
      "REFUND_STATE_CONFLICT",
      "The request changed before the refund could be completed.",
    );
  }

  return {
    reversalRecord: created[0],
    action: "REFUND",
    walletBalanceAfter: balanceAfter,
  };
}

async function cancelDeferredCharge({
  originalRecord,
  request,
  actor,
  reason,
  at,
  session,
}) {
  if (
    request.settlementStatus !==
    "DEFERRED_TO_NEXT_INSTALLMENT"
  ) {
    fail(
      409,
      "DEFERRED_CHARGE_STATE_CONFLICT",
      "The cancelled request is not currently deferred to the next installment.",
    );
  }

  if (
    originalRecord.settlementOption !==
      "NEXT_UNIVERSITY_INSTALLMENT" ||
    !originalRecord.deferredChargeReference
  ) {
    fail(
      409,
      "DEFERRED_CHARGE_INVALID",
      "The selected financial record is not a cancellable deferred charge.",
    );
  }

  const amountPiasters =
    amountToPiasters(originalRecord.amount);

  const charge =
    await InstallmentDeferredCharge.findOne({
      _id:
        originalRecord.deferredChargeReference,

      studentId:
        originalRecord.studentId,

      extraHoursRequestId:
        originalRecord.extraHoursRequestId,

      status: "OUTSTANDING",

      amountPiasters,

      currency: "EGP",
    }).session(session);

  if (!charge) {
    fail(
      409,
      "DEFERRED_CHARGE_NOT_OUTSTANDING",
      "The deferred charge is no longer outstanding.",
    );
  }

  const cancelled =
    await InstallmentDeferredCharge.updateOne(
      {
        _id: charge._id,
        status: "OUTSTANDING",
      },
      {
        $set: {
          status: "CANCELLED",
          cancelledAt: at,
          cancelledByUserId: actor.id,
          cancellationReason: reason,
        },
      },
      {
        session,
        runValidators: true,
      },
    );

  if (cancelled.modifiedCount !== 1) {
    fail(
      409,
      "DEFERRED_CHARGE_CHANGED",
      "The deferred charge changed before it could be cancelled.",
    );
  }

  const created =
    await ExtraHoursFinancialRecord.create(
      [
        {
          studentId:
            originalRecord.studentId,

          extraHoursRequestId:
            originalRecord.extraHoursRequestId,

          recordType:
            "DEFERRED_CHARGE_CANCELLATION",

          status: "SUCCEEDED",

          settlementOption:
            "NEXT_UNIVERSITY_INSTALLMENT",

          amount: originalRecord.amount,

          currency: "EGP",

          deferredChargeReference:
            originalRecord.deferredChargeReference,

          installmentReference:
            originalRecord.installmentReference,

          installmentDueDate:
            originalRecord.installmentDueDate,

          reversesRecordId:
            originalRecord._id,

          reversalRequestedByUserId:
            actor.id,

          reversalRequestedAt: at,

          reversalReason: reason,

          reversalProcessedByUserId:
            actor.id,

          reversalProcessedAt: at,

          occurredAt: at,

          createdAt: at,
        },
      ],
      {
        session,
      },
    );

  const updatedRequest =
    await ExtraHoursRequest.updateOne(
      {
        _id: request._id,
        studentId: request.studentId,
        requestStatus: "CANCELLED",
        settlementStatus:
          "DEFERRED_TO_NEXT_INSTALLMENT",
      },
      {
        $set: {
          settlementStatus: "CANCELLED",
        },

        $push: {
          statusHistory: {
            eventType: "SETTLEMENT_STATUS",
            value: "CANCELLED",
            changedByUserId: actor.id,
            changedAt: at,
            note:
              "Outstanding deferred extra-hours charge cancelled after request cancellation.",
          },
        },
      },
      {
        session,
        runValidators: true,
      },
    );

  if (updatedRequest.modifiedCount !== 1) {
    fail(
      409,
      "DEFERRED_CHARGE_STATE_CONFLICT",
      "The request changed before the deferred charge could be cancelled.",
    );
  }

  return {
    reversalRecord: created[0],
    action: "DEFERRED_CHARGE_CANCELLATION",
    walletBalanceAfter: null,
  };
}

async function runTransaction(work) {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(
      () => work(session),
      {
        readConcern: {
          level: "snapshot",
        },

        writeConcern: {
          w: "majority",
        },

        readPreference: "primary",
      },
    );
  } finally {
    await session.endSession();
  }
}

export async function readFinancialReversalEligibility(record, reversalRecord) {
  const request = record.studentId
    ? await ExtraHoursRequest.findOne({
        _id: record.extraHoursRequestId,
        studentId: record.studentId._id ?? record.studentId,
      }).select("requestStatus settlementStatus").lean()
    : null;
  const requestStatus = request?.requestStatus ?? null;
  const unavailable = (reversalBlockedReason) =>
    ({ requestStatus, reversalAction: null, reversalBlockedReason });

  if (reversalRecord) return unavailable("This financial record has already been reversed.");
  if (record.status !== "SUCCEEDED" ||
      !["PAYMENT_ATTEMPT", "DEFERRED_CHARGE"].includes(record.recordType)) {
    return unavailable(null);
  }
  if (!request) return unavailable("The related extra-hours request is unavailable.");
  if (requestStatus !== "CANCELLED") {
    return unavailable("The extra-hours request must be cancelled before the charge can be reversed.");
  }

  let amountPiasters;
  try {
    amountPiasters = amountToPiasters(record.amount);
  } catch (error) {
    if (error.code !== "INVALID_FINANCIAL_AMOUNT") throw error;
    return unavailable(error.message);
  }

  if (record.recordType === "PAYMENT_ATTEMPT") {
    if (request.settlementStatus !== "PAID" ||
        !["WALLET", "PAYMENT_GATEWAY"].includes(record.settlementOption)) {
      return unavailable("This payment is no longer eligible for a wallet refund.");
    }
    return { requestStatus, reversalAction: "REFUND", reversalBlockedReason: null };
  }

  if (request.settlementStatus !== "DEFERRED_TO_NEXT_INSTALLMENT" ||
      record.settlementOption !== "NEXT_UNIVERSITY_INSTALLMENT" ||
      !mongoose.isObjectIdOrHexString(record.deferredChargeReference)) {
    return unavailable("This record is no longer an eligible deferred charge.");
  }

  const charge = await InstallmentDeferredCharge.exists({
    _id: record.deferredChargeReference,
    studentId: record.studentId._id ?? record.studentId,
    extraHoursRequestId: record.extraHoursRequestId,
    status: "OUTSTANDING",
    amountPiasters,
    currency: "EGP",
  });
  return charge
    ? { requestStatus, reversalAction: "DEFERRED_CHARGE_CANCELLATION", reversalBlockedReason: null }
    : unavailable("The deferred charge is no longer outstanding.");
}

export async function reverseExtraHoursFinancialRecord({
  actor,
  recordId,
  reason,
  now = () => new Date(),
}) {
  validateActor(actor);

  const trimmedReason =
    typeof reason === "string"
      ? reason.trim()
      : "";

  if (
    trimmedReason.length < 3 ||
    trimmedReason.length > 500
  ) {
    fail(
      400,
      "INVALID_REVERSAL_REASON",
      "A reversal reason between 3 and 500 characters is required.",
    );
  }

  try {
    return await runTransaction(
      async (session) => {
        const originalRecord =
          await ExtraHoursFinancialRecord.findById(
            recordId,
          )
            .session(session)
            .lean();

        if (!originalRecord) {
          fail(
            404,
            "FINANCIAL_RECORD_NOT_FOUND",
            "Financial record not found.",
          );
        }

        if (
          originalRecord.status !== "SUCCEEDED" ||
          ![
            "PAYMENT_ATTEMPT",
            "DEFERRED_CHARGE",
          ].includes(originalRecord.recordType)
        ) {
          fail(
            409,
            "FINANCIAL_RECORD_NOT_REVERSIBLE",
            "Only successful payment or deferred-charge records can be reversed.",
          );
        }

        const existingReversal =
          await ExtraHoursFinancialRecord.findOne({
            reversesRecordId:
              originalRecord._id,

            status: "SUCCEEDED",

            recordType: {
              $in: [
                "REFUND",
                "DEFERRED_CHARGE_CANCELLATION",
              ],
            },
          })
            .session(session)
            .lean();

        if (existingReversal) {
          fail(
            409,
            "FINANCIAL_RECORD_ALREADY_REVERSED",
            "This financial record has already been reversed.",
          );
        }

        const request =
          await ExtraHoursRequest.findOne({
            _id:
              originalRecord.extraHoursRequestId,

            studentId:
              originalRecord.studentId,
          })
            .session(session)
            .lean();

        if (!request) {
          fail(
            404,
            "REQUEST_NOT_FOUND",
            "The related extra-hours request could not be found.",
          );
        }

        /*
         * Req 102 only applies after the request itself
         * has already been cancelled.
         */
        if (
          request.requestStatus !== "CANCELLED"
        ) {
          fail(
            409,
            "REQUEST_NOT_CANCELLED",
            "The extra-hours request must be cancelled before its financial action can be reversed.",
          );
        }

        const at = now();

        if (!validDate(at)) {
          fail(
            500,
            "REVERSAL_CLOCK_INVALID",
            "The reversal time is unavailable.",
          );
        }

        const scheduleResult =
          await removeUnappliedScheduleAdditions({
            request,
            session,
          });

        let result;

        if (
          originalRecord.recordType ===
          "PAYMENT_ATTEMPT"
        ) {
          result = await refundPaidCharge({
            originalRecord,
            request,
            actor,
            reason: trimmedReason,
            at,
            session,
          });
        } else {
          result =
            await cancelDeferredCharge({
              originalRecord,
              request,
              actor,
              reason: trimmedReason,
              at,
              session,
            });
        }

        await notifyStudentEvent({ studentId: request.studentId,
          type: result.action === 'REFUND' ? 'EXTRA_HOURS_REFUNDED' : 'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED',
          message: result.action === 'REFUND' ? 'Your extra-hours payment was refunded to your wallet.' : 'Your unpaid extra-hours deferred charge was cancelled.',
          entityType: 'ExtraHoursFinancialRecord', entityId: result.reversalRecord._id,
          eventKey: `extra-hours-reversal:${originalRecord._id}`, session });
        await notifyCoordinatorAction({
          type: 'EXTRA_HOURS_FINANCIAL_REVERSAL_REQUIRES_ACTION',
          message: 'An extra-hours financial reversal was completed and requires reconciliation.',
          entityType: 'ExtraHoursFinancialRecord',
          entityId: result.reversalRecord._id,
          eventKey: `extra-hours-financial-reversal:${originalRecord._id}`,
          session,
        });
        return {
          action: result.action,

          originalRecordId: String(
            originalRecord._id,
          ),

          reversalRecordId: String(
            result.reversalRecord._id,
          ),

          extraHoursRequestId: String(
            request._id,
          ),

          settlementStatus:
            result.action === "REFUND"
              ? "REFUNDED"
              : "CANCELLED",

          amount: originalRecord.amount,

          walletBalanceAfter:
            result.walletBalanceAfter,

          removedScheduleAssignments:
            scheduleResult.removedAssignments,

          reversedAt: at.toISOString(),
        };
      },
    );
  } catch (error) {
    /*
     * The unique reversesRecordId index is the
     * final race-condition protection against two
     * simultaneous successful reversals.
     */
    if (
      error?.code === 11000
    ) {
      fail(
        409,
        "FINANCIAL_RECORD_ALREADY_REVERSED",
        "This financial record has already been reversed.",
      );
    }

    throw error;
  }
}
