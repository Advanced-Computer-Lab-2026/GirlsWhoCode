/**
 * seedTestStudent.js
 * Creates a brand-new NORMAL student with zero GUC Futures data —
 * perfect for testing the onboarding flow end-to-end.
 *
 * Usage:
 *   node --env-file=.env src/scripts/seedTestStudent.js
 *
 * Login:
 *   Email:    sara.hassan@student.guc.edu.eg
 *   Password: Test1234!
 */

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { StudentFutureProfile } from '../models/StudentFutureProfile.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';

const EMAIL    = 'sara.hassan@student.guc.edu.eg';
const PASSWORD = 'Test1234!';

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI env var is required.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });

  const normalizedEmail = EMAIL.toLowerCase();

  // ── User ──────────────────────────────────────────────────────────────────
  let user = await User.findOne({ normalizedEmail }).lean();
  if (user) {
    console.log(`User ${normalizedEmail} already exists — resetting password.`);
    await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(PASSWORD, 10), accountStatus: 'ACTIVE' } });
  } else {
    user = await User.create({
      fullName: 'Sara Hassan',
      gucEmail: EMAIL,
      normalizedEmail,
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
    });
    console.log(`Created user: ${EMAIL}`);
  }

  // ── Student record ────────────────────────────────────────────────────────
  let student = await Student.findOne({ userId: user._id }).lean();
  if (!student) {
    student = await Student.create({
      userId: user._id,
      studentNumber: 'TEST-SARA-001',
      studentType: 'NORMAL',
      faculty: 'MET',
      major: 'CS',
      currentSemester: 5,
      enrollmentStatus: 'active',
      academicStanding: 'good_academic_standing',
      workflowStatus: 'not_started',
      workflowLastUpdatedAt: new Date(),
      completedHours: 90,
      gpa: 3.4,
    });
    console.log(`Created student record: ${student.studentNumber}`);
  } else {
    console.log(`Student record already exists: ${student.studentNumber}`);
  }

  // ── Wipe any leftover GUC Futures data so it's truly a fresh start ────────
  const deleted = await StudentFutureProfile.deleteMany({ studentId: student._id });
  const deletedEvidence = await StudentPersonalEvidence.deleteMany({ studentId: student._id });
  if (deleted.deletedCount || deletedEvidence.deletedCount) {
    console.log(`Cleared ${deleted.deletedCount} profile(s) and ${deletedEvidence.deletedCount} evidence item(s).`);
  }

  console.log('\n──────────────────────────────────────────');
  console.log('  Test account ready. Login details:');
  console.log(`  Email:    ${EMAIL}`);
  console.log(`  Password: ${PASSWORD}`);
  console.log('  This account has ZERO GUC Futures data.');
  console.log('  Go through onboarding and watch it reflect.');
  console.log('──────────────────────────────────────────');
}

run()
  .catch((err) => { console.error(err.message ?? err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
