import { z } from 'zod';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const ref = z.string().regex(/^[\x21-\x7e]{1,200}$/);
const provisionSchema = z.object({ studentId: id, academicTermId: id, reference: ref,
  dueAt: z.string().datetime({ offset: true }), currency: z.literal('EGP'),
  sourceSystem: ref.max(100), sourceReference: ref, acceptsExtraHours: z.boolean(),
  demo: z.object({ datasetId: ref, scheduledAmountPiasters: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict().optional(),
}).strict();
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());

export function createInstallmentBillingService({ installments = StudentInstallment, charges = InstallmentDeferredCharge,
  students = Student, terms = AcademicTerm, now = () => new Date(), demoDatasetId = null, approvedSourceSystems = null } = {}) {
  const scope = demoDatasetId ? { sourceSystem: 'REQ92-DEMO', 'demo.datasetId': demoDatasetId }
    : approvedSourceSystems ? { sourceSystem: { $in: approvedSourceSystems }, demo: { $exists: false } } : {};
  function time() {
    const at = now();
    if (!validDate(at)) fail(500, 'BILLING_CLOCK_INVALID', 'Billing time is unavailable.');
    return at;
  }
  async function next({ studentId, academicTermId, session = null }) {
    if (!id.safeParse(String(studentId)).success || !id.safeParse(String(academicTermId)).success) fail(409, 'BILLING_CONTEXT_INVALID', 'Student and term are required.');
    return installments.findOne({ ...scope, studentId, academicTermId, status: 'OPEN', acceptsExtraHours: true,
      currency: 'EGP', dueAt: { $gte: time() },
    }).sort({ dueAt: 1, reference: 1, _id: 1 }).session(session).lean();
  }
  return {
    transactional: true,
    // Explicit library command, not an API/seed/import that runs automatically.
    // Actor must have been loaded by existing trusted server authentication.
    async provision({ actor, installment, session = null }) {
      if (actor?.actor !== 'administrator' || !id.safeParse(actor.id).success) fail(403, 'FORBIDDEN', 'An authenticated administrator is required for authoritative provisioning.');
      const parsed = provisionSchema.safeParse(installment);
      if (!parsed.success) fail(400, 'VALIDATION_ERROR', 'Explicit authoritative installment fields are required.');
      const data = parsed.data;
      const studentQuery = students.exists({ _id: data.studentId, studentType: 'ADVISING' });
      const termQuery = terms.exists({ _id: data.academicTermId });
      if (!await (session ? studentQuery.session(session) : studentQuery)) fail(404, 'STUDENT_NOT_FOUND', 'Advising student unavailable.');
      if (!await (session ? termQuery.session(session) : termQuery)) fail(404, 'TERM_NOT_FOUND', 'Academic term unavailable.');
      // Never infer dueAt from a term or create tuition/payment history.
      const row = { ...data, dueAt: new Date(data.dueAt), status: 'OPEN', provisionedByUserId: actor.id };
      return session ? (await installments.create([row], { session }))[0] : installments.create(row);
    },
    async nextInstallment(context) {
      const row = await next(context);
      return row ? { studentId: String(row.studentId), reference: row.reference, dueAt: row.dueAt,
        currency: row.currency, acceptsExtraHours: row.acceptsExtraHours } : null;
    },
    async postExtraHours({ studentId, installmentReference, postingKey, amountPiasters, currency, session }) {
      if (!session?.inTransaction?.()) fail(500, 'BILLING_TRANSACTION_REQUIRED', 'Installment posting requires the deferral transaction.');
      if (!Number.isSafeInteger(amountPiasters) || amountPiasters <= 0 || currency !== 'EGP'
          || !/^extra-hours:[a-f\d]{24}$/.test(postingKey) || !ref.safeParse(installmentReference).success) {
        fail(409, 'BILLING_AMOUNT_INVALID', 'An exact EGP posting and request key are required.');
      }
      const selected = await installments.findOne({ ...scope, studentId, reference: installmentReference }).session(session).lean();
      if (!selected) fail(409, 'NEXT_INSTALLMENT_MISSING', 'The selected installment is unavailable.');
      const current = await next({ studentId, academicTermId: selected.academicTermId, session });
      if (!current || String(current._id) !== String(selected._id)) fail(409, 'INSTALLMENT_CHANGED', 'The next installment changed. Refresh before confirming.');
      // Contend on the installment too, so closing/editing it cannot race a post.
      const lock = await installments.updateOne({ ...scope, _id: current._id, studentId, status: 'OPEN',
        acceptsExtraHours: true, currency: 'EGP', dueAt: current.dueAt, postingVersion: current.postingVersion,
      }, { $inc: { postingVersion: 1 } }, { session, runValidators: true });
      if (lock.modifiedCount !== 1) fail(409, 'INSTALLMENT_CHANGED', 'The installment changed.');
      const [charge] = await charges.create([{ studentId, installmentId: current._id,
        extraHoursRequestId: postingKey.slice('extra-hours:'.length), postingKey, amountPiasters,
        currency, status: 'OUTSTANDING' }], { session });
      return { studentId: String(studentId), installmentReference, postingKey, amountPiasters, currency,
        reference: String(charge._id), outstanding: true };
    },
    async readDeferredCharge({ studentId, requestId, session = null }) {
      const charge = await charges.findOne({ studentId, extraHoursRequestId: requestId, status: 'OUTSTANDING' }).session(session).lean();
      if (!charge) return null;
      const installment = await installments.findOne({ ...scope, _id: charge.installmentId, studentId }).session(session).lean();
      if (!installment) fail(409, 'BILLING_LINK_INVALID', 'The deferred charge has no owned installment.');
      return { reference: String(charge._id), installmentReference: installment.reference, dueAt: installment.dueAt,
        amountPiasters: charge.amountPiasters, currency: charge.currency, outstanding: true };
    },
  };
}
