import { z } from 'zod';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { createInstallmentBillingService } from '../services/installmentBillingService.js';
import { verifyReq92DemoDatabase } from './req92DemoConfig.js';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const manifestSchema = z.object({
  fictional: z.literal(true), datasetId: z.string(), administratorUserId: id,
  installments: z.array(z.object({ studentId: id, academicTermId: id,
    reference: z.string().regex(/^DEMO-[A-Za-z0-9_-]{1,100}$/),
    dueAt: z.string().datetime({ offset: true }), currency: z.literal('EGP'),
    scheduledAmountPiasters: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    acceptsExtraHours: z.boolean(),
  }).strict()).min(1).max(100),
}).strict();

// Explicit command only: existing fictional accounts/terms are required. Never
// seed accounts, reset passwords, infer dates or overwrite an existing row.
export async function provisionReq92Demo({ connection, config, manifest, now = new Date() }) {
  await verifyReq92DemoDatabase(connection, config);
  const parsed = manifestSchema.parse(manifest);
  if (parsed.datasetId !== config.datasetId) throw new Error('Demo dataset mismatch.');
  const admin = await User.findOne({ _id: parsed.administratorUserId, role: 'ADMINISTRATOR', accountStatus: 'ACTIVE' }).lean();
  if (!admin) throw new Error('An existing active fictional administrator is required.');
  const priorMarker = await connection.db.collection('req92_demo_settings').findOne({ _id: 'fictional-only' });
  if (priorMarker && priorMarker.datasetId !== config.datasetId) throw new Error('Existing demo marker mismatch.');
  const rows = [], seen = new Set();
  // Validate the entire manifest and every collision before creating anything.
  for (const row of parsed.installments) {
    if (new Date(row.dueAt) <= now) throw new Error('Explicit future demo due dates are required.');
    if (seen.has(`${row.studentId}:${row.reference}`)) throw new Error('Duplicate manifest reference.');
    seen.add(`${row.studentId}:${row.reference}`);
    const student = await Student.findOne({ _id: row.studentId, studentType: 'ADVISING' }).lean();
    if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' })
        || !await AcademicTerm.exists({ _id: row.academicTermId })) throw new Error('Existing fictional advising student and term required.');
    const sourceReference = `${config.datasetId}:${row.studentId}:${row.reference}`;
    const existing = await StudentInstallment.findOne({ $or: [
      { studentId: row.studentId, reference: row.reference }, { sourceSystem: 'REQ92-DEMO', sourceReference },
    ] }).lean();
    const matches = existing && existing.sourceSystem === 'REQ92-DEMO' && existing.sourceReference === sourceReference
      && existing.demo?.datasetId === config.datasetId && existing.demo.scheduledAmountPiasters === row.scheduledAmountPiasters
      && String(existing.studentId) === row.studentId && String(existing.academicTermId) === row.academicTermId
      && existing.reference === row.reference && existing.currency === row.currency
      && existing.dueAt.getTime() === new Date(row.dueAt).getTime() && existing.acceptsExtraHours === row.acceptsExtraHours;
    if (existing && !matches) throw new Error('Existing installment differs or is not demo data; no overwrite permitted.');
    rows.push({ row, sourceReference, existing });
  }
  await StudentInstallment.createCollection(); await InstallmentDeferredCharge.createCollection();
  await StudentInstallment.createIndexes(); await InstallmentDeferredCharge.createIndexes();
  const billing = createInstallmentBillingService();
  let created = 0;
  for (const { row, sourceReference, existing } of rows) {
    if (existing) continue;
    const { scheduledAmountPiasters, ...fields } = row;
    try {
      await billing.provision({ actor: { actor: 'administrator', id: parsed.administratorUserId }, installment: {
        ...fields, sourceSystem: 'REQ92-DEMO', sourceReference,
        demo: { datasetId: config.datasetId, scheduledAmountPiasters },
      } });
      created++;
    } catch (error) {
      // A competing provisioner cannot overwrite; rerun validates its exact row.
      if (error.code === 11000) throw new Error('Concurrent provisioning detected; rerun to verify existing records.');
      throw error;
    }
  }
  await connection.db.collection('req92_demo_settings').updateOne({ _id: 'fictional-only' }, {
    $setOnInsert: { datasetId: config.datasetId, fictional: true },
    $addToSet: { studentIds: { $each: [...new Set(rows.map(({ row }) => row.studentId))] },
      academicTermIds: { $each: [...new Set(rows.map(({ row }) => row.academicTermId))] } },
  }, { upsert: true });
  return { created, unchanged: rows.length - created, fictional: true };
}
