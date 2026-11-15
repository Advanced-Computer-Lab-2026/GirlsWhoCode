import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { resolveActiveCoordinator } from './coordinatorNotificationService.js';
import { createInAppNotification } from './studentFeatureService.js';

const REMINDER_LEAD_DAYS = 3;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const cairoDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export async function sendAdvisingDeadlineReminders(now = new Date()) {
  // AcademicTerm stores calendar dates at UTC midnight.
  const today = new Date(`${cairoDate.format(now)}T00:00:00.000Z`);
  const lastDay = new Date(today);
  lastDay.setUTCDate(lastDay.getUTCDate() + REMINDER_LEAD_DAYS);

  const terms = await AcademicTerm.find({
    advisingDeadline: { $gte: today, $lte: lastDay },
  }).select('_id advisingDeadline').lean();
  if (!terms.length) return;

  const schedules = await Schedule.find({
    academicTermId: { $in: terms.map(term => term._id) },
    scheduleType: 'ADVISING',
    state: { $in: ['DRAFT', 'READY_FOR_STUDENT_REVIEW'] },
  }).select('_id academicTermId studentId').lean();
  if (!schedules.length) return;

  const students = await Student.find({
    _id: { $in: schedules.map(schedule => schedule.studentId) },
    studentType: 'ADVISING',
    enrollmentStatus: 'active',
    assignedAdvisorId: { $ne: null },
  }).select('_id studentNumber assignedAdvisorId').lean();
  if (!students.length) return;

  const advisors = await User.find({
    _id: { $in: students.map(student => student.assignedAdvisorId) },
    role: 'ADVISOR',
    accountStatus: 'ACTIVE',
    'advisorMembership.isActive': true,
  }).select('_id').lean();

  const coordinatorId = await resolveActiveCoordinator().catch(error => {
    if (!['COORDINATOR_UNAVAILABLE', 'COORDINATOR_AMBIGUOUS'].includes(error.code)) {
      throw error;
    }
    console.warn('Advising deadline reminders:', error.message);
    return null;
  });

  const activeAdvisorIds = new Set(advisors.map(advisor => String(advisor._id)));
  const studentsById = new Map(students.map(student => [String(student._id), student]));
  const termsById = new Map(terms.map(term => [String(term._id), term]));

  for (const schedule of schedules) {
    const student = studentsById.get(String(schedule.studentId));
    if (!student) continue;

    const term = termsById.get(String(schedule.academicTermId));
    const deadline = term.advisingDeadline.toISOString().slice(0, 10);
    const recipients = [];

    if (activeAdvisorIds.has(String(student.assignedAdvisorId))) {
      recipients.push(student.assignedAdvisorId);
    }
    if (coordinatorId) recipients.push(coordinatorId);

    for (const recipientUserId of recipients) {
      try {
        await createInAppNotification({
          recipientUserId,
          type: 'ADVISING_DEADLINE_REMINDER',
          message: `The advising schedule for student ${student.studentNumber} remains open. Advising deadline: ${deadline} (Cairo date).`,
          relatedEntityType: 'Schedule',
          relatedEntityId: schedule._id,
          dedupeKey: `advising-deadline:${schedule._id}:${deadline}`,
        });
      } catch (error) {
        // Another API instance may have inserted the same reminder first.
        if (error.code !== 11000 || !error.keyPattern?.dedupeKey) throw error;
      }
    }
  }
}

export function startAdvisingDeadlineReminders() {
  let running = false;

  async function check() {
    if (running) return;
    running = true;
    try {
      await sendAdvisingDeadlineReminders();
    } catch (error) {
      console.error('Advising deadline reminder check failed:', error.message);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(check, CHECK_INTERVAL_MS);
  timer.unref();
  void check();

  return () => clearInterval(timer);
}