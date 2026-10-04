import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User.js';

const TEST_USERS = [
  {
    fullName: 'Active Test Advisor',
    gucEmail: 'active.advisor@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: true,
    },
  },
  {
    fullName: 'Inactive Test Advisor',
    gucEmail: 'inactive.advisor@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: false,
    },
  },
  {
    fullName: 'Test Coordinator',
    gucEmail: 'test.coordinator@guc.edu.eg',
    passwordHash: 'test-only-not-a-real-password-hash',
    role: 'COORDINATOR',
    accountStatus: 'ACTIVE',
  },
   {
    fullName: 'may abolwafa',
    gucEmail: 'may.student@guc.edu.eg',
    passwordHash: 'mai-only-not-v-hi-pass-block',
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    advisorMembership: {
      isActive: true,
    },
  },
];

async function seedTestUsers() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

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

      console.log(`Created: ${user.gucEmail}`);
    }

    console.log('Test data created successfully.');
  } catch (error) {
    console.error('Could not create test data:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

seedTestUsers();