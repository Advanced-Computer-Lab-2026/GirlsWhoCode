import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';

await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });

const user = await User.findOne({ fullName: /yasmine ahmed/i }).select('_id').lean();
const student = await Student.findOne({ userId: user._id }).select('_id').lean();

const result = await StudentPersonalEvidence.updateOne(
  { studentId: student._id, title: 'Air Quality Monitoring Dashboard' },
  { $set: { retiredAt: null } }
);

console.log(result.modifiedCount === 1
  ? 'Restored: Air Quality Monitoring Dashboard is active again.'
  : 'Nothing changed — entry may already be active.');

await mongoose.disconnect();
