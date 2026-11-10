import mongoose from 'mongoose';
import { req91LocalConfig } from '../services/req91PaymentRuntime.js';
import { verifyReq92DemoDatabase } from '../demo/req92DemoConfig.js';
import { seedReq92DemoFixture } from '../../test/fixtures/req92DemoFixture.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';

// Explicit local setup only, never startup seeding. Reuse existing fictional
// accounts/credentials and catalogue prerequisites; create ZERO requests.
try {
  const config = req91LocalConfig();
  if (!config) throw new Error('Explicit isolated Pay Now configuration required.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000 });
  await verifyReq92DemoDatabase(mongoose.connection, config);
  if ((await mongoose.connection.db.listCollections().toArray()).length) throw new Error('Empty disposable database required.');
  const fixture = await seedReq92DemoFixture(config.datasetId, { workflow: true });
  for (const model of [ExtraHoursGatewayAttempt, ExtraHoursPaymentEvidence]) { await model.createCollection(); await model.createIndexes(); }
  await mongoose.connection.db.collection('req91_payment_scope').insertOne({ _id: config.datasetId, fictional: true,
    studentIds: [String(fixture.profile._id), String(fixture.otherProfile._id)], academicTermIds: [String(fixture.term._id)] });
  console.log(JSON.stringify({ fictional: true, requestsCreated: 0, advisorEmail: fixture.advisor.gucEmail,
    coordinatorEmail: fixture.coordinator.gucEmail, studentEmail: fixture.user.gucEmail,
    studentNumber: fixture.profile.studentNumber, termId: String(fixture.term._id),
    credentialsSource: 'server/test/fixtures/req92DemoFixture.js', createRequestUrl: `/advisor/students/${fixture.profile._id}/extra-hours/new` }));
} catch {
  console.error('Pay Now fixture preparation refused or failed. Require an empty verified disposable local database and explicit fictional configuration; existing records are never reset.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
