/**
 * replaceYasmineEvidence.js
 * Wipes all existing personal evidence for Yasmine Ahmed El Sayed and
 * inserts realistic replacement items.
 *
 * Usage:
 *   node --env-file=.env src/scripts/replaceYasmineEvidence.js
 */

import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';

const YASMINE_EMAIL = 'yasmine.ahmed@student.guc.edu.eg';

const EVIDENCE = [
  // ── Projects ──────────────────────────────────────────────────────────────
  {
    type: 'PROJECT',
    title: 'GUC Campus Navigation App',
    completedOn: new Date('2025-05-20'),
    competencyKeys: ['SOFTWARE_ENGINEERING', 'UI_UX'],
    sourceUrl: null,
  },
  {
    type: 'PROJECT',
    title: 'Inventory Management System for Local Bakery',
    completedOn: new Date('2024-12-10'),
    competencyKeys: ['SOFTWARE_ENGINEERING', 'DATA_ANALYSIS'],
    sourceUrl: null,
  },
  {
    type: 'PROJECT',
    title: 'Air Quality Monitoring Dashboard',
    completedOn: new Date('2025-11-01'),
    competencyKeys: ['DATA_ANALYSIS', 'AI_DATA'],
    sourceUrl: null,
  },
  // ── Certifications ────────────────────────────────────────────────────────
  {
    type: 'CERTIFICATION',
    title: 'Google Data Analytics Professional Certificate',
    completedOn: new Date('2025-08-15'),
    competencyKeys: ['DATA_ANALYSIS'],
    sourceUrl: 'https://www.coursera.org/professional-certificates/google-data-analytics',
  },
  {
    type: 'CERTIFICATION',
    title: 'AWS Cloud Practitioner Essentials',
    completedOn: new Date('2025-03-22'),
    competencyKeys: ['CLOUD', 'CYBERSECURITY'],
    sourceUrl: 'https://aws.amazon.com/training/learn-about/cloud-practitioner/',
  },
  // ── External experience ───────────────────────────────────────────────────
  {
    type: 'EXTERNAL_EXPERIENCE',
    title: 'Software Intern — Mentor Digital, Cairo',
    completedOn: new Date('2025-09-30'),
    competencyKeys: ['SOFTWARE_ENGINEERING', 'TEAMWORK', 'CAREER_READINESS'],
    sourceUrl: null,
  },
  {
    type: 'EXTERNAL_EXPERIENCE',
    title: 'Teaching Assistant — CSEN102 Introduction to Computer Science',
    completedOn: new Date('2026-05-01'),
    competencyKeys: ['COMMUNICATION', 'TEAMWORK'],
    sourceUrl: null,
  },
];

async function run() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI env var is required.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });

  // Find Yasmine's user — try the email from the UI first, then fall back to
  // a name-based search in case the email format differs.
  let user = await User.findOne({ email: YASMINE_EMAIL }).select('_id').lean();

  if (!user) {
    // Fuzzy fallback: match on first name in case the seed email is different
    user = await User.findOne({ fullName: /yasmine ahmed/i }).select('_id').lean();
  }

  if (!user) {
    // Last resort: list all students so the caller can pick the right email
    const allStudents = await User.find({ role: 'STUDENT' }).select('email fullName').lean();
    console.error('Could not find Yasmine. All student accounts:');
    for (const s of allStudents) console.error(' ', s.email, '—', s.fullName);
    throw new Error('User not found. Update YASMINE_EMAIL in this script and retry.');
  }

  const student = await Student.findOne({ userId: user._id }).select('_id').lean();
  if (!student) throw new Error(`No Student record for userId ${user._id}`);

  const studentId = student._id;

  // Hard-delete all existing evidence (retired or not) for this student
  const deleted = await StudentPersonalEvidence.deleteMany({ studentId });
  console.log(`Deleted ${deleted.deletedCount} existing evidence item(s) for student ${studentId}.`);

  // Insert the clean set
  const docs = EVIDENCE.map((item) => ({ ...item, studentId }));
  await StudentPersonalEvidence.insertMany(docs, { runValidators: true });
  console.log(`Inserted ${docs.length} evidence items:`);
  for (const item of EVIDENCE) {
    console.log(`  [${item.type}] ${item.title} (${item.completedOn.toISOString().slice(0, 10)})`);
  }

  console.log('\nDone.');
}

run()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
