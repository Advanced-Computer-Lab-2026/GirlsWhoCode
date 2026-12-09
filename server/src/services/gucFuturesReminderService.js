import { FutureOpportunity } from '../models/FutureOpportunity.js';
import { Notification } from '../models/Notification.js';
import { Student } from '../models/Student.js';
import { StudentOpportunityTracker } from '../models/StudentOpportunityTracker.js';

const LEAD_DAYS = 3;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

export async function notifyOpportunityLifecycleChange({ opportunity, reason, now = new Date() }) {
  if (!opportunity?._id) return 0;
  const trackers = await StudentOpportunityTracker.find({
    opportunityId: opportunity._id,
    status: { $nin: ['DECLINED', 'CLOSED'] },
  }).lean();
  if (!trackers.length) return 0;
  const students = await Student.find({ _id: { $in: trackers.map((item) => item.studentId) } }).select('_id userId').lean();
  const userIdByStudent = new Map(students.map((student) => [String(student._id), student.userId]));
  const isRemoved = reason === 'REMOVED';
  const unavailableReason = isRemoved
    ? 'has been removed'
    : reason === 'ARCHIVED'
      ? 'has been archived'
      : 'has expired';
  let sentCount = 0;

  for (const tracker of trackers) {
    const recipientUserId = userIdByStudent.get(String(tracker.studentId));
    if (!recipientUserId) continue;
    const dedupeKey = isRemoved
      ? `guc-futures-removed:${tracker._id}:${String(opportunity._id)}`
      : `guc-futures-unavailable:${tracker._id}:${opportunity.status}:${opportunity.expiresAt?.toISOString().slice(0, 10) ?? 'archived'}`;
    const message = `Your saved GUC Futures opportunity “${opportunity.title}” ${unavailableReason} and is no longer available.`;
    try {
      await Notification.create({
        recipientUserId,
        type: 'GUC_FUTURES_OPPORTUNITY_UNAVAILABLE',
        message,
        relatedEntityType: 'FutureOpportunity',
        relatedEntityId: opportunity._id,
        channel: 'IN_APP',
        deliveryStatus: 'sent',
        sentAt: now,
        isRead: false,
        dedupeKey,
      });
      sentCount += 1;
      if (!isRemoved && ['INTERESTED', 'PREPARING'].includes(tracker.status)) {
        await StudentOpportunityTracker.updateOne(
          { _id: tracker._id, status: { $in: ['INTERESTED', 'PREPARING'] } },
          { $set: { status: 'CLOSED' } },
        );
      }
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  return sentCount;
}

export async function sendGucFuturesOpportunityReminders(now = new Date()) {
  const due = new Date(now);
  due.setUTCDate(due.getUTCDate() + LEAD_DAYS);
  const [deadlineOpportunities, unavailableOpportunities] = await Promise.all([
    FutureOpportunity.find({ status: 'PUBLISHED', applicationDeadline: { $gte: now, $lte: due }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).select('_id title applicationDeadline').lean(),
    FutureOpportunity.find({ $or: [{ status: 'ARCHIVED' }, { status: 'PUBLISHED', expiresAt: { $ne: null, $lte: now } }] }).select('_id title status expiresAt').lean(),
  ]);
  const opportunities = [...deadlineOpportunities, ...unavailableOpportunities];
  if (!opportunities.length) return;
  const unavailableIds = new Set(unavailableOpportunities.map((item) => String(item._id)));
  const trackers = await StudentOpportunityTracker.find({ opportunityId: { $in: opportunities.map((item) => item._id) }, status: { $nin: ['DECLINED', 'CLOSED'] } }).lean();
  const students = await Student.find({ _id: { $in: trackers.map((item) => item.studentId) } }).select('_id userId').lean();
  const userIdByStudent = new Map(students.map((student) => [String(student._id), student.userId]));
  const opportunityById = new Map(opportunities.map((item) => [String(item._id), item]));
  for (const tracker of trackers) {
    const opportunity = opportunityById.get(String(tracker.opportunityId));
    const recipientUserId = userIdByStudent.get(String(tracker.studentId));
    if (!opportunity || !recipientUserId) continue;
    const isUnavailable = unavailableIds.has(String(opportunity._id));
    const deadline = opportunity.applicationDeadline?.toISOString().slice(0, 10);
    const dedupeKey = isUnavailable
      ? `guc-futures-unavailable:${tracker._id}:${opportunity.status}:${opportunity.expiresAt?.toISOString().slice(0, 10) ?? 'archived'}`
      : `guc-futures-deadline:${tracker._id}:${deadline}`;
    const type = isUnavailable ? 'GUC_FUTURES_OPPORTUNITY_UNAVAILABLE' : 'GUC_FUTURES_DEADLINE_REMINDER';
    const unavailableReason = opportunity.status === 'ARCHIVED' ? 'has been archived' : 'has expired';
    const message = isUnavailable
      ? `Your saved GUC Futures opportunity “${opportunity.title}” ${unavailableReason} and is no longer available.`
      : `Your saved GUC Futures opportunity “${opportunity.title}” has a deadline on ${deadline}.`;
    try {
      await Notification.create({ recipientUserId, type, message, relatedEntityType: 'FutureOpportunity', relatedEntityId: opportunity._id, channel: 'IN_APP', deliveryStatus: 'sent', sentAt: now, isRead: false, dedupeKey });
      if (isUnavailable && ['INTERESTED', 'PREPARING'].includes(tracker.status)) {
        await StudentOpportunityTracker.updateOne({ _id: tracker._id, status: { $in: ['INTERESTED', 'PREPARING'] } }, { $set: { status: 'CLOSED' } });
      }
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
