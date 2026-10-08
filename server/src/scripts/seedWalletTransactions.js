import mongoose from 'mongoose';
import 'dotenv/config';

import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
const TEST_EMAIL = 'advising.student@student.guc.edu.eg';

async function seedWalletTransactions() {
  try {
    const uri = process.env.MONGO_URI;

    if (!uri) {
      throw new Error('MONGO_URI is missing from environment variables.');
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Cannot run wallet test seed in production.');
    }

    // Connect using the same .env as seedTestWallet.js
    await mongoose.connect(uri);
    console.log('Connected to MongoDB.');

    // Find test advising student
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

    // Find existing wallet
    const wallet = await StudentWallet.findOne({
      studentId: student._id,
    });

    if (!wallet) {
      throw new Error('Wallet not found. Run seedTestWallet.js first.');
    }

    // Find an existing extra-hours request for this student
    let request = await ExtraHoursRequest.findOne({
  studentId: student._id,
});

if (!request) {
  const academicTerm = await AcademicTerm.findOne({
    // Use an existing term from your development database
  });

  if (!academicTerm) {
    throw new Error(
      'No academic term found. Seed an academic term first.',
    );
  }

  request = await ExtraHoursRequest.create({
    studentId: student._id,
    academicTermId: academicTerm._id,
    requestedByUserId: user._id,
    requestedCourses: [],
    requestedHours: 0,
    eligibilitySnapshot: {
      eligible: true,
      checks: {
        testFixture: true,
      },
    },
    requestStatus: 'SUBMITTED',
    coordinatorDecision: 'PENDING',
    settlementOption: 'WALLET',
    settlementStatus: 'PAID',
  });

  console.log('Created test extra-hours request:', request._id);
}

    // Avoid inserting the same test transactions more than once
    const existingTestRecords =
      await ExtraHoursFinancialRecord.countDocuments({
        studentId: student._id,
        transactionReference: {
          $in: [
            'TEST-WALLET-PAYMENT-001',
            'TEST-WALLET-REFUND-001',
          ],
        },
      });

    if (existingTestRecords > 0) {
      throw new Error(
        'Test wallet transactions already exist. Do not seed duplicates.',
      );
    }

    // Avoid mixing test balances with other wallet transactions
    const existingWalletRecords =
      await ExtraHoursFinancialRecord.countDocuments({
        studentId: student._id,
        settlementOption: 'WALLET',
      });

    if (existingWalletRecords > 0) {
      throw new Error(
        'Student already has wallet transactions. Use a fresh test student.',
      );
    }

    // Test scenario:
    // Starting balance: 1250 EGP
    // Payment: -250 EGP => 1000 EGP
    // Refund: +500 EGP => 1500 EGP

    const now = Date.now();

    const paymentRecord = {
      studentId: student._id,
      extraHoursRequestId: request._id,
      walletId: wallet._id,
      recordType: 'PAYMENT_ATTEMPT',
      status: 'SUCCEEDED',
      settlementOption: 'WALLET',
      amount: 250,
      transactionReference: 'TEST-WALLET-PAYMENT-001',
      balanceAfter: 1000,
      occurredAt: new Date(now - 60_000),
    };

    const refundRecord = {
      studentId: student._id,
      extraHoursRequestId: request._id,
      walletId: wallet._id,
      recordType: 'REFUND',
      status: 'SUCCEEDED',
      settlementOption: 'WALLET',
      amount: 500,
      transactionReference: 'TEST-WALLET-REFUND-001',
      balanceAfter: 1500,
      occurredAt: new Date(now),
    };

    await ExtraHoursFinancialRecord.insertMany([
      paymentRecord,
      refundRecord,
    ]);

    // Set the wallet to the final balance
    wallet.balance = 1500;
    wallet.updatedAt = new Date();

    await wallet.save();

    console.log('Wallet transaction test completed successfully!');
    console.log('Student:', user.fullName);
    console.log('Starting balance: 1250 EGP');
    console.log('Payment deduction: -250 EGP');
    console.log('Balance after payment: 1000 EGP');
    console.log('Refund addition: +500 EGP');
    console.log('Balance after refund: 1500 EGP');
    console.log('Final wallet balance:', wallet.balance, 'EGP');

  } catch (error) {
    console.error('Wallet transaction test failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedWalletTransactions();