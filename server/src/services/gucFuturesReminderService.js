import { FutureOpportunity } from '../models/FutureOpportunity.js';
import { Notification } from '../models/Notification.js';
import { Student } from '../models/Student.js';
import { StudentOpportunityTracker } from '../models/StudentOpportunityTracker.js';

const LEAD_DAYS = 3;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

export async function sendGucFuturesOpportunityReminders(now = new Date()) {
  const due = new Date(now);
  due.setUTCDate(due.getUTCDate() + LEAD_DAYS);
  const opportunities = await FutureOpportunity.find({ status: 'PUBLISHED', applicationDeadline: { $gte: now, $lte: due }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).select('_id title applicationDeadline').lean();
  if (!opportunities.length) return;
  const trackers = await StudentOpportunityTracker.find({ opportunityId: { $in: opportunities.map((item) => item._id) }, status: { $nin: ['DECLINED', 'CLOSED'] } }).lean();
  const students = await Student.find({ _id: { $in: trackers.map((item) => item.studentId) } }).select('_id userId').lean();
  const userIdByStudent = new Map(students.map((student) => [String(student._id), student.userId]));
  const opportunityById = new Map(opportunities.map((item) => [String(item._id), item]));
  for (const tracker of trackers) {
    const opportunity = opportunityById.get(String(tracker.opportunityId));
    const recipientUserId = userIdByStudent.get(String(tracker.studentId));
    if (!opportunity || !recipientUserId) continue;
    const deadline = opportunity.applicationDeadline.toISOString().slice(0, 10);
    const dedupeKey = `guc-futures-deadline:${tracker._id}:${deadline}`;
    try {
      await Notification.create({ recipientUserId, type: 'GUC_FUTURES_DEADLINE_REMINDER', message: `Your saved GUC Futures opportunity “${opportunity.title}” has a deadline on ${deadline}.`, relatedEntityType: 'FutureOpportunity', relatedEntityId: opportunity._id, channel: 'IN_APP', deliveryStatus: 'sent', sentAt: now, isRead: false, dedupeKey });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

export function startGucFuturesOpportunityReminders() {
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try { await sendGucFuturesOpportunityReminders(); }
    catch (error) { console.error('GUC Futures deadline reminder check failed:', error.message); }
    finally { running = false; }
  };
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  timer.unref();
  void check();
  return () => clearInterval(timer);
}
