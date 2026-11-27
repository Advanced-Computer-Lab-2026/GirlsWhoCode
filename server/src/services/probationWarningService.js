import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { ProbationWarning } from '../models/ProbationWarning.js';
import { sendProbationWarningEmail } from './mailer.service.js';
import { probationWarningTerm } from './probationWarningPolicy.js';
import { probationWarningConfig, isSafeProbationRetry, probationWarningDeliveries } from './probationWarningRuntimePolicy.js';

import { affectsProbationEligibility, createProbationCheckQueue } from './probationWarningTrigger.js';

const INTERVAL = 15 * 60 * 1000;
const MAX_ATTEMPTS = 3;

export async function sendProbationWarnings(now = new Date()) {
  const config = probationWarningConfig();
  if (!config.mode) {
    console.info('[probation-warning] Skipped:', config.reason);
    return;
  }
  const { mode, studentNumber } = config;
  if (mode === 'dual' && mongoose.connection.name !== config.database) {
    console.error('[probation-warning] Dual test blocked: database mismatch');
    return;
  }
  await ProbationWarning.init();
  await ProbationWarning.createIndexes();
  const terms = await AcademicTerm.find({ season: { $in: ['WINTER', 'SPRING'] } }).select('academicYear season termEndDate').lean();
  const students = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'active', academicStanding: 'probation',
    ...(studentNumber ? { studentNumber } : {}) }).select('studentNumber userId academicStandingHistory').lean();
  const summary = { mode, checked: students.length, eligible: 0, accepted: 0, alreadySent: 0, pending: 0, review: 0, retryScheduled: 0, missingRecipient: 0, errors: 0 };
  for (const student of students) {
    try {
      const academicTermId = probationWarningTerm(terms, student.academicStandingHistory || [], now);
      if (!academicTermId) continue;
      summary.eligible++;
      const user = await User.findOne({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).select('gucEmail fullName').lean();
      if (!user?.gucEmail) { summary.missingRecipient++; continue; }
      const identity = { studentNumber: student.studentNumber, name: user.fullName, savedEmail: user.gucEmail };
      console.info('[probation-warning] Eligible', identity);
      for (const delivery of probationWarningDeliveries(config, user.gucEmail)) {
      try {
      const key = { studentId: student._id, academicTermId, mode: delivery.mode };
      let claim;
      try {
        claim = await ProbationWarning.create({ ...key, status: 'sending', attempts: 1 });
      } catch (error) {
        if (error.code !== 11000) throw error;
        claim = await ProbationWarning.findOneAndUpdate({ ...key, status: 'retry', retryAt: { $lte: now }, attempts: { $lt: MAX_ATTEMPTS } },
          { $set: { status: 'sending' }, $inc: { attempts: 1 }, $unset: { retryAt: 1 } }, { returnDocument: 'after' });
        if (!claim) {
          const existing = await ProbationWarning.findOne(key).select('status updatedAt').lean();
          if (existing?.status === 'sent') { summary.alreadySent++; console.info('[probation-warning] Already sent', { ...identity, route: delivery.route }); }
          else if (existing?.status === 'failed' || (existing?.status === 'sending' && now - new Date(existing.updatedAt) > INTERVAL)) summary.review++;
          else summary.pending++;
          continue;
        }
      }
      let info;
      try {
        console.info('[probation-warning] Sending', { ...identity, route: delivery.route });
        info = await sendProbationWarningEmail(user, delivery.route);
      } catch (error) {
        const retry = claim.attempts < MAX_ATTEMPTS && isSafeProbationRetry(error);
        await ProbationWarning.updateOne({ _id: claim._id }, { $set: {
          status: retry ? 'retry' : 'failed', lastErrorCode: error.code || 'EMAIL_ERROR',
          ...(retry ? { retryAt: new Date(Date.now() + INTERVAL) } : {}),
        } });
        summary[retry ? 'retryScheduled' : 'review']++;
        console.error('[probation-warning] SMTP failure', { warningId: String(claim._id), retry });
        continue;
      }
      // If persistence fails after SMTP acceptance, leave the claim in sending
      // for review rather than risk submitting the same warning again.
      await ProbationWarning.updateOne({ _id: claim._id }, { $set: { status: 'sent', sentAt: new Date(), messageId: info?.messageId }, $unset: { lastErrorCode: 1, retryAt: 1 } });
      summary.accepted++;
      console.info('[probation-warning] Accepted', { ...identity, route: delivery.route, recipient: info.accepted });
      } catch (error) {
        summary.errors++;
        console.error('[probation-warning] Delivery check failed', { ...identity, route: delivery.route, code: error.code || error.name });
      }
      }
    } catch (error) {
      summary.errors++;
      console.error('[probation-warning] Student check failed', { code: error.code || error.name });
    }
  }
  console.info('[probation-warning] Check complete', summary);
  return summary;
}

export function startProbationWarnings() {
  const config = probationWarningConfig();
  if (!config.mode) {
    console.info('[probation-warning] Not started:', config.reason);
    return () => {};
  }
  console.info('[probation-warning] Started', { mode: config.mode, intervalMinutes: 15 });
  const queue = createProbationCheckQueue(sendProbationWarnings,
    error => console.error('[probation-warning] Check failed', error.code || error.name));
  let stream;
  let stopped = false;
  function watchStudents() {
    if (stopped || stream) return;
    try {
      const watcher = Student.watch([{ $match: { operationType: { $in: ['insert', 'replace', 'update'] } } }]);
      stream = watcher;
      const disconnected = error => {
        if (stream !== watcher) return;
        stream = undefined;
        if (!stopped) console.warn('[probation-warning] Student watcher unavailable; periodic checks remain active', error?.code || error?.name || 'closed');
        void watcher.close().catch(() => {});
      };
      watcher.on('error', disconnected);
      watcher.on('close', disconnected);
      watcher.on('end', disconnected);
      watcher.on('change', change => {
        if (stopped || stream !== watcher || !affectsProbationEligibility(change)) return;
        console.info('[probation-warning] Academic eligibility changed; requesting immediate check', { studentId: String(change.documentKey?._id) });
        void queue.request();
      });
      console.info('[probation-warning] Student change watcher started');
    } catch (error) {
      console.warn('[probation-warning] Student watcher unavailable; periodic checks remain active', error.code || error.name);
    }
  }
  watchStudents();
  void queue.request();
  const timer = setInterval(() => {
    watchStudents();
    void queue.request();
  }, INTERVAL);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
    queue.stop();
    const watcher = stream;
    stream = undefined;
    if (watcher) void watcher.close().catch(() => {});
  };
}
