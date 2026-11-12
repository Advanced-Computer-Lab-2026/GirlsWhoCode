import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentImportAudit } from '../models/InstallmentImportAudit.js';
import { createInstallmentBillingService } from './installmentBillingService.js';

const id = z.string().regex(/^[a-f\d]{24}$/i).transform(value => value.toLowerCase());
const reference = z.string().regex(/^[\x21-\x7e]{1,200}$/);
const rowSchema = z.object({ studentId: id, academicTermId: id, reference,
  dueAt: z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)))
    .transform(value => new Date(value).toISOString()),
  currency: z.literal('EGP'), acceptsExtraHours: z.boolean(), sourceReference: reference,
}).strict();
const schema = z.object({ importKey: reference, sourceSystem: reference.max(100),
  verificationReference: reference, installments: z.array(rowSchema).min(1).max(500),
}).strict();
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

// Not mounted by the application and never loads .env or opens a connection.
// approvedSources is trusted deployment policy, never a request field. A source
// evidence reference records operator attestation, not independent verification.
export function createInstallmentImportService({ approvedSources = [], now = () => new Date() } = {}) {
  const sources = new Set(approvedSources);
  const billing = createInstallmentBillingService();
  return {
    async run({ actor, manifest, dryRun = true }) {
      if (typeof dryRun !== 'boolean' || actor?.actor !== 'administrator' || !id.safeParse(actor.id).success) {
        fail(403, 'FORBIDDEN', 'An active administrator is required.');
      }
      const parsed = schema.safeParse(manifest);
      if (!parsed.success) fail(400, 'VALIDATION_ERROR', 'An explicit validated installment manifest is required.');
      const data = parsed.data;
      if (!sources.has(data.sourceSystem) || data.sourceSystem === 'REQ92-DEMO') {
        fail(403, 'SOURCE_NOT_APPROVED', 'This billing source has not been approved.');
      }
      const students = new Set(), provenance = new Set();
      for (const row of data.installments) {
        const studentKey = JSON.stringify([row.studentId, row.reference]);
        if (students.has(studentKey) || provenance.has(row.sourceReference)) fail(409, 'DUPLICATE_INPUT', 'Duplicate installment identity in manifest.');
        students.add(studentKey); provenance.add(row.sourceReference);
      }
      data.installments.sort((a, b) => a.sourceReference < b.sourceReference ? -1 : a.sourceReference > b.sourceReference ? 1 : 0);
      const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex');
      // Indexes are checked for both dry-run and apply; never created implicitly.
      for (const [model, required] of [[StudentInstallment, [{ studentId: 1, reference: 1 }, { sourceSystem: 1, sourceReference: 1 }]],
        [InstallmentImportAudit, [{ importKey: 1 }]]]) {
        const indexes = await model.collection.listIndexes().toArray();
        if (required.some(key => !indexes.some(index => index.unique && !index.partialFilterExpression && !index.sparse
          && JSON.stringify(index.key) === JSON.stringify(key)))) fail(503, 'IMPORT_INDEXES_REQUIRED', 'Required import uniqueness indexes must be deployed explicitly.');
      }
      const session = await mongoose.startSession();
      try {
        return await session.withTransaction(async () => {
          const admin = await User.findOne({ _id: actor.id, role: 'ADMINISTRATOR', accountStatus: 'ACTIVE' }).session(session).lean();
          if (!admin) fail(403, 'FORBIDDEN', 'An active administrator is required.');
          const previous = await InstallmentImportAudit.findOne({ importKey: data.importKey }).session(session).lean();
          if (previous) {
            if (previous.digest !== digest) fail(409, 'IMPORT_KEY_CONFLICT', 'Import key was used with different facts.');
            return { dryRun, replayed: true, createdCount: 0, unchangedCount: previous.installmentIds.length, auditId: String(previous._id) };
          }
          const at = now();
          if (!(at instanceof Date) || !Number.isFinite(at.getTime())) fail(503, 'CLOCK_INVALID', 'Import clock unavailable.');
          const selected = [];
          for (const row of data.installments) {
            if (new Date(row.dueAt) <= at) fail(400, 'UPCOMING_DATE_REQUIRED', 'An explicitly supplied future due date is required.');
            if (!await Student.exists({ _id: row.studentId, studentType: 'ADVISING' }).session(session)) fail(404, 'STUDENT_NOT_FOUND', 'Advising student unavailable.');
            if (!await AcademicTerm.exists({ _id: row.academicTermId }).session(session)) fail(404, 'TERM_NOT_FOUND', 'Academic term unavailable.');
            const matches = await StudentInstallment.find({ $or: [
              { studentId: row.studentId, reference: row.reference },
              { sourceSystem: data.sourceSystem, sourceReference: row.sourceReference },
            ] }).session(session).lean();
            const existing = matches[0];
            if (matches.length > 1 || (existing && (existing.demo || existing.status !== 'OPEN'
              || existing.sourceSystem !== data.sourceSystem || Object.entries(row).some(([key, value]) =>
                key === 'dueAt' ? existing.dueAt.toISOString() !== value : String(existing[key]) !== String(value))))) {
              fail(409, 'INSTALLMENT_CONFLICT', 'Existing installment differs; no overwrite permitted.');
            }
            selected.push({ row, existing });
          }
          const createdCount = selected.filter(item => !item.existing).length;
          const result = { dryRun, replayed: false, createdCount, unchangedCount: selected.length - createdCount };
          if (dryRun) return result; // Snapshot validation only: zero persistent writes.
          const installmentIds = [];
          for (const { row, existing } of selected) {
            const record = existing || await billing.provision({ actor, installment: { ...row, sourceSystem: data.sourceSystem }, session });
            installmentIds.push(record._id);
          }
          const [audit] = await InstallmentImportAudit.create([{ importKey: data.importKey, digest, actorUserId: admin._id,
            sourceSystem: data.sourceSystem, verificationReference: data.verificationReference,
            createdCount, unchangedCount: result.unchangedCount, installmentIds }], { session });
          return { ...result, auditId: String(audit._id) };
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
      } catch (error) {
        if (error.code === 11000) fail(409, 'IMPORT_CONFLICT', 'Concurrent import conflict; retry the same manifest.');
        throw error;
      } finally { await session.endSession(); }
    },
  };
}
