import mongoose from 'mongoose';
import 'dotenv/config';

import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { StudentWallet } from '../models/StudentWallet.js';

const TEST_EMAIL = 'advising.student@student.guc.edu.eg';
const TEST_BALANCE = 1500; // EGP

async function seedTestWallet() {
  try {
    const uri = process.env.MONGO_URI;

    if (!uri) {
      throw new Error('MONGO_URI is missing from environment variables.');
    }

    await mongoose.connect(uri);
    console.log('Connected to MongoDB.');

    const user = await User.findOne({
      normalizedEmail: TEST_EMAIL,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
    });

    if (!user) {
      throw new Error(
        'Test advising student not found. Run seed_auth_test.js first.',
      );
    }

    const student = await Student.findOne({
      userId: user._id,
      studentType: 'ADVISING',
    });

    if (!student) {
      throw new Error('Advising student record not found.');
    }

    const wallet = await StudentWallet.findOneAndUpdate(
      { studentId: student._id },
      {
        $set: {
          balance: TEST_BALANCE,
          updatedAt: new Date(),
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      },
    );

    console.log('Wallet seeded successfully!');
    console.log('Student:', user.fullName);
    console.log('Balance:', wallet.balance, 'EGP');
  } catch (error) {
    console.error('Wallet seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedTestWallet();