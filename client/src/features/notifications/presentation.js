import { Bell, CalendarDays, CheckCircle2, ClipboardList, CreditCard, Timer, UsersRound } from 'lucide-react';

const schedule = { icon: CalendarDays, label: 'Scheduling', tone: 'blue' };
const groups = { icon: UsersRound, label: 'Groups & assignments', tone: 'slate' };
const requests = { icon: ClipboardList, label: 'Requests', tone: 'amber' };
const decisions = { icon: CheckCircle2, label: 'Decision recorded', tone: 'green' };
const finance = { icon: CreditCard, label: 'Payments', tone: 'blue' };
const events = new Map([
  ['SCHEDULE_PROCESSED', schedule],
  ['ADVISING_DEADLINE_REMINDER', { icon: Timer, label: 'Advising deadline', tone: 'amber' }],
  ['GROUP_SWAP_OPEN', groups],
  ['GROUP_SWAP_COMPLETED', groups],
  ['ADVISING_STUDENT_ASSIGNED', groups],
  ...['SLOT_CHANGE_SUBMITTED', 'SLOT_CHANGE_WITHDRAWN', 'GRADUATION_PLAN_SUBMITTED',
    'EXIT_EXAM_SUBMITTED', 'MANDATORY_COURSE_REMOVAL_SUBMITTED', 'EXTRA_HOURS_SUBMITTED']
    .map(type => [type, requests]),
  ...['SLOT_CHANGE_DECIDED', 'EXTRA_HOURS_DECIDED', 'GRADUATION_PLAN_DECIDED', 'EXIT_EXAM_DECIDED',
    'MANDATORY_COURSE_REMOVAL_DECIDED'].map(type => [type, decisions]),
  ...['EXTRA_HOURS_PAYMENT_SUCCEEDED', 'EXTRA_HOURS_CHARGE_DEFERRED', 'EXTRA_HOURS_REFUNDED',
    'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED'].map(type => [type, finance]),
]);

const dates = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short',
});
const shortDates = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', day: 'numeric', month: 'short',
});
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit',
});
const cairoDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
});

function toDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

export function notificationTime(value, full = false) {
  const date = toDate(value);
  return date ? (full ? dates : shortDates).format(date) : 'Time unavailable';
}

export function notificationRowTime(value, now = new Date()) {
  const date = toDate(value);
  return date && cairoDay.format(date) === cairoDay.format(now)
    ? clock.format(date) : notificationTime(value);
}

export function groupNotifications(notifications, now = new Date()) {
  const today = cairoDay.format(now);
  const parts = Object.fromEntries(cairoDay.formatToParts(now).map(part => [part.type, Number(part.value)]));
  // Anchor to noon UTC on the previous calendar day so offset changes do not skip a Cairo date.
  const yesterday = cairoDay.format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day - 1, 12)));
  const groups = new Map();
  for (const notification of notifications) {
    const date = toDate(notification.createdAt);
    const key = date && cairoDay.format(date);
    const title = key === today ? 'Today' : key === yesterday ? 'Yesterday' : 'Earlier';
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(notification);
  }
  return [...groups];
}

function formatName(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function imageUrl(value) {
  if (typeof value !== 'string') return null;
  if (/^\/(?![/\\])/.test(value) && !value.includes('\\')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function describeNotification(notification) {
  const event = events.get(notification.type);
  const sender = notification.sender;
  const name = formatName(sender?.fullName);
  // Only an explicit sender record can identify a person. Related entities and
  // names in message text may refer to somebody other than the sender.
  const person = formatName(sender?.id) && name ? {
    name,
    role: formatName(sender.role),
    photo: imageUrl(sender.avatarUrl),
    initials: name.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase(),
  } : null;

  return {
    ...(event ?? { icon: Bell, label: 'General update', tone: 'neutral' }),
    title: formatName(notification.type)
      .replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()) || 'Notification',
    person,
    origin: person?.name ?? (event ? 'System notification' : 'Sender unavailable'),
  };
}

export function advisingReminder(notification) {
  if (notification.type !== 'ADVISING_DEADLINE_REMINDER' || notification.relatedEntityType !== 'Schedule'
    || typeof notification.relatedEntityId !== 'string' || !/^[a-f\d]{24}$/i.test(notification.relatedEntityId)
    || notification.sender) return null;
  const match = /^The advising schedule for student ([\w-]+) remains open\. Advising deadline: (\d{4}-\d{2}-\d{2}) \(Cairo date\)\.$/
    .exec(notification.message);
  const date = match && toDate(match[2]);
  return date && date.toISOString().slice(0, 10) === match[2]
    ? { studentNumber: match[1], deadline: match[2] } : null;
}

export function notificationSections(page, visible, now) {
  const groups = new Map();
  const reminders = new Map();
  for (const item of page) {
    const reminder = advisingReminder(item);
    if (!reminder) continue;
    reminders.set(item.id, reminder);
    groups.set(reminder.deadline, (groups.get(reminder.deadline) ?? 0) + 1);
  }

  const entries = [];
  const bundles = new Map();
  for (const item of visible) {
    const deadline = reminders.get(item.id)?.deadline;
    if (!deadline || groups.get(deadline) < 2) {
      entries.push({ id: item.id, createdAt: item.createdAt, item });
      continue;
    }
    let bundle = bundles.get(deadline);
    if (!bundle) {
      bundle = { id: `advising:${deadline}`, createdAt: item.createdAt, deadline, items: [] };
      bundles.set(deadline, bundle);
      entries.push(bundle);
    }
    bundle.items.push(item);
  }
  return groupNotifications(entries, now);
}
