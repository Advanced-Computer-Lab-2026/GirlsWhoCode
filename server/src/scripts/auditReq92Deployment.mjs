// Read-only Requirement 92 deployment audit.
// Does not create, modify, or delete financial records.

import mongoose from 'mongoose';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentImportAudit } from '../models/InstallmentImportAudit.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';

const uri = process.env.MONGO_URI;

if (!uri) {
  console.error('MONGO_URI not configured');
  process.exitCode = 1;
} else {
  const parsed = new URL(uri);
  const database = parsed.pathname.slice(1);

  const noSecrets = {
    database,
    sourceGates: {
      imports: process.env.REQ92_SHARED_IMPORTS === 'enabled',
      payLater: process.env.REQ92_SHARED_PAY_LATER === 'enabled',
      projectApproved: process.env.REQ92_SHARED_PROJECT === 'acl-fictional-project',
      sourceAllowlistConfigured: Boolean(process.env.REQ92_SHARED_SOURCES),
      expectedHostMatches: parsed.hostname === process.env.REQ92_SHARED_EXPECTED_HOST,
      expectedDatabaseMatches: database === process.env.REQ92_SHARED_EXPECTED_DATABASE,
      approvalReferenceConfigured: Boolean(process.env.REQ92_SHARED_APPROVAL_REFERENCE),
    },
  };

  try {
    await mongoose.connect(uri, {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 10000,
    });

    const installed = await StudentInstallment.find({
      status: 'OPEN',
      acceptsExtraHours: true,
      currency: 'EGP',
      dueAt: { $gte: new Date() },
    }).select('_id sourceSystem demo').lean();

    const groups = {};
    for (const row of installed) {
      const name = row.demo ? '(demo)' : row.sourceSystem;
      groups[name] = (groups[name] || 0) + 1;
    }

    const audits = await InstallmentImportAudit.find({
      installmentIds: { $in: installed.map(row => row._id) },
    }).select('installmentIds sourceSystem').lean();

    const audited = new Set(
      audits.flatMap(row =>
        row.installmentIds.map(id => String(id))
      )
    );

    const indexes = {};

    for (const [name, model] of [
      ['installments', StudentInstallment],
      ['importAudits', InstallmentImportAudit],
      ['deferredCharges', InstallmentDeferredCharge],
      ['financialRecords', ExtraHoursFinancialRecord],
    ]) {
      try {
        indexes[name] = (
          await model.collection.listIndexes().toArray()
        ).filter(index => index.unique).map(index => index.name);
      } catch (error) {
        indexes[name] = `INDEX_READ_ERROR: ${error.code || error.message}`;
      }
    }

    console.log(JSON.stringify({
      ...noSecrets,
      openEligibleInstallments: installed.length,
      openBySource: groups,
      openWithImportAudit: installed.filter(
        row => audited.has(String(row._id))
      ).length,
      uniqueIndexes: indexes,
    }, null, 2));

  } catch (error) {
    console.error(
      'Read-only preflight failed:',
      error.code || error.message
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
