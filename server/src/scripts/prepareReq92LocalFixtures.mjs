import mongoose from 'mongoose';
import { open, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { req92LocalConfig } from '../services/req92LocalActivation.js';
import { verifyReq92DemoDatabase } from '../demo/req92DemoConfig.js';
import { seedReq92DemoFixture } from '../../test/fixtures/req92DemoFixture.js';

// Explicit optional development setup using the ALREADY COMMITTED fictional
// fixture definitions/credentials. Never runs on application startup. Existing
// nonempty databases and existing output files are refused, not overwritten.
let output, outputPath, completed = false;
try {
  const config = req92LocalConfig();
  if (!config || !process.argv[2]) throw new Error('Explicit local activation and a new manifest output path are required.');
  outputPath = resolve(process.argv[2]);
  output = await open(outputPath, 'wx');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000 });
  await verifyReq92DemoDatabase(mongoose.connection, config);
  if ((await mongoose.connection.db.listCollections().toArray()).length) throw new Error('Fixture preparation requires an empty isolated database. Existing data is never reset.');
  const workflow = process.argv.includes('--workflow');
  const fixture = await seedReq92DemoFixture(config.datasetId, { workflow });
  await output.writeFile(JSON.stringify(fixture.manifest, null, 2));
  completed = true;
  console.log(JSON.stringify({ fictional: true, studentEmail: fixture.user.gucEmail,
    requestId: fixture.request ? String(fixture.request._id) : null, manifestPath: outputPath,
    studentId: String(fixture.profile._id), studentNumber: fixture.profile.studentNumber, termId: String(fixture.term._id),
    advisorEmail: fixture.advisor?.gucEmail ?? null, coordinatorEmail: fixture.coordinator?.gucEmail ?? null,
    workflow, requestCreateUrl: workflow ? `/advisor/students/${fixture.profile._id}/extra-hours/new` : null,
    credentialsSource: 'server/test/fixtures/req92DemoFixture.js (existing fictional fixture only)' }));
} catch (error) {
  // Controlled errors only; never print connection details or credentials.
  console.error(['EEXIST', 'ENOENT'].includes(error.code) ? 'Choose a new manifest output file in an existing directory.'
    : 'Local fixture preparation refused or failed. Require explicit isolated mode, an empty local replica-set database and a new output path. No existing records were overwritten.');
  process.exitCode = 1;
} finally {
  await output?.close();
  if (output && !completed) await rm(outputPath, { force: true }); // Only our newly-created output file.
  await mongoose.disconnect();
}
