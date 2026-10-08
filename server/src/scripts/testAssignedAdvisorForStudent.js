import 'dotenv/config';
import mongoose from 'mongoose';

import { User } from '../models/User.js';
import { findAssignedAdvisorForStudent } from '../services/studentAdvisorService.js';

async function testAssignedAdvisor() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const studentUser = await User.findOne({
      normalizedEmail: 'advising.test@student.guc.edu.eg',
    });

    if (!studentUser) {
      console.log('Test student user was not found.');
      return;
    }

    const student = await findAssignedAdvisorForStudent(
      studentUser._id,
    );

    if (!student) {
      console.log('Advising student record was not found.');
      return;
    }

    if (!student.assignedAdvisorId) {
      console.log('No advisor is currently assigned.');
      return;
    }

    console.log('Assigned advisor:');
    console.log({
      fullName: student.assignedAdvisorId.fullName,
      gucEmail: student.assignedAdvisorId.gucEmail,
    });
  } catch (error) {
    console.error('Test failed:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

testAssignedAdvisor();