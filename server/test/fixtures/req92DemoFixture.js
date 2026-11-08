import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../../src/models/User.js';
import { Student } from '../../src/models/Student.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';
import { StudentWallet } from '../../src/models/StudentWallet.js';

// Test-only fictional environment. Provisioner itself never creates accounts.
export async function seedReq92DemoFixture(datasetId) {
  const password = 'FictionalDemo92!';
  const passwordHash = await bcrypt.hash(password, 4);
  const account = (role, local) => User.create({ fullName: `DEMO ONLY ${local}`, gucEmail: `${local}@${role === 'STUDENT' ? 'student.' : ''}guc.edu.eg`,
    passwordHash, role, accountStatus: 'ACTIVE' });
  const admin = await account('ADMINISTRATOR', 'req92-demo-admin');
  const user = await account('STUDENT', 'req92-demo-student');
  const other = await account('STUDENT', 'req92-demo-other');
  const student = async (user, number) => Student.create({ userId: user._id, studentNumber: `DEMO-${number}`, studentType: 'ADVISING',
    faculty: 'DEMO-MET', major: 'CS', currentSemester: 5, enrollmentStatus: 'active', academicStanding: 'good_academic_standing',
    workflowStatus: 'awaiting_payment_choice', workflowLastUpdatedAt: new Date(), completedHours: 80, gpa: 2 });
  const profile = await student(user, '92'), otherProfile = await student(other, 'OTHER-FICTIONAL-IDENTITY');
  const term = await AcademicTerm.create({ academicYear: '2098/2099', season: 'WINTER',
    registrationStartDate: '2098-09-01', registrationEndDate: '2098-09-10', termStartDate: '2098-09-11', termEndDate: '2099-02-01',
    teachingStartDate: '2098-09-12', teachingEndDate: '2099-01-15', advisingDeadline: '2098-09-10', wholeScheduleSwapDeadline: '2098-10-01' });
  const courseId = new mongoose.Types.ObjectId();
  await StudentWallet.create({ studentId: profile._id, balance: 1000 });
  const newRequest = (extra = {}) => ExtraHoursRequest.create({ studentId: profile._id, academicTermId: term._id, requestedByUserId: user._id,
    requestedHours: 1, requestedCourses: [{ courseId, requestedHours: 1, courseCategory: 'NEW', costPerHour: 600.25, calculatedCost: 600.25 }],
    eligibilitySnapshot: { eligible: true, checks: { fictionalDemo: true, datasetId } }, approvedTotalCost: 600.25,
    coordinatorDecision: 'APPROVED', settlementStatus: 'AWAITING_PAYMENT_CHOICE', ...extra });
  const request = await newRequest();
  const manifest = { fictional: true, datasetId, administratorUserId: String(admin._id), installments: [
    { studentId: String(profile._id), academicTermId: String(term._id), reference: 'DEMO-92-SECOND', dueAt: '2099-02-15T12:00:00Z',
      scheduledAmountPiasters: 200000, currency: 'EGP', acceptsExtraHours: true },
    { studentId: String(profile._id), academicTermId: String(term._id), reference: 'DEMO-92-FIRST', dueAt: '2099-01-15T12:00:00Z',
      scheduledAmountPiasters: 200000, currency: 'EGP', acceptsExtraHours: true },
    { studentId: String(otherProfile._id), academicTermId: String(term._id), reference: 'DEMO-92-OTHER', dueAt: '2099-01-15T12:00:00Z',
      scheduledAmountPiasters: 200000, currency: 'EGP', acceptsExtraHours: true },
  ] };
  return { user, other, profile, otherProfile, request, manifest, password, newRequest, courseId, term };
}
