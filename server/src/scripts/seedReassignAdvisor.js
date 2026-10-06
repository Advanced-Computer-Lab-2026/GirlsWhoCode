import 'dotenv/config';
import mongoose from 'mongoose';

import { User } from '../models/User.js';
import { Student } from '../models/Student.js';

const TEST_USERS = [
  {
    fullName: 'Advising Student Test',
    gucEmail: 'advising.test@student.guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'STUDENT',
    accountStatus: 'ACTIVE',
  },
  {
    fullName: 'Advisor One',
    gucEmail: 'advisor.one@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: true,
    },
  },
  {
    fullName: 'Advisor Two',
    gucEmail: 'advisor.two@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: true,
    },
  },
  {
    fullName: 'Inactive Advisor',
    gucEmail: 'inactive.advisor@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: false,
    },
  },
];

async function seedAdvisorAssignmentTestData() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    // Create the test Users if they do not already exist.
    for (const userData of TEST_USERS) {
      const normalizedEmail = userData.gucEmail.trim().toLowerCase();

      const existingUser = await User.findOne({
        normalizedEmail,
      });

      if (existingUser) {
        console.log(`${userData.gucEmail} already exists.`);
        continue;
      }

      const user = await User.create(userData);

      console.log(`Created user: ${user.gucEmail}`);
    }

    // Find the User document belonging to our advising student.
    const studentUser = await User.findOne({
      normalizedEmail: 'advising.test@student.guc.edu.eg',
    });

    if (!studentUser) {
      throw new Error('Could not find the test student User.');
    }

    // Create the corresponding Student document.
    const existingStudent = await Student.findOne({
      userId: studentUser._id,
    });

    if (existingStudent) {
      console.log('Advising student record already exists.');
    } else {
      await Student.create({
        userId: studentUser._id,
        studentNumber: 'TEST-ADV-001',
        studentType: 'ADVISING',
        faculty: 'MET',
        major: 'CS',
        currentSemester: 6,

        enrollmentStatus: 'active',
        academicStanding: 'probation',

        assignedAdvisorId: null,
        advisorHistory: [],

        advisingReason: 'PROBATION',

        workflowStatus: 'not_started',
        blockingStep: null,
        workflowLastUpdatedAt: new Date(),

        completedHours: 90,
        gpa: 2.1,

        courseRecords: [],
        academicStandingHistory: [],
      });

      console.log('Advising student record created.');
    }

    console.log('Test data is ready.');
  } catch (error) {
    console.error('Could not seed test data:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

seedAdvisorAssignmentTestData();