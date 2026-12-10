import { Bell, CalendarDays, CheckCircle2, ClipboardList, CreditCard, Timer, UsersRound, MessagesSquare } from 'lucide-react';

const schedule = { icon: CalendarDays, label: 'Scheduling', tone: 'blue' };
const groups = { icon: UsersRound, label: 'Groups & assignments', tone: 'slate' };
const requests = { icon: ClipboardList, label: 'Requests', tone: 'amber' };
const decisions = { icon: CheckCircle2, label: 'Decision recorded', tone: 'green' };
const finance = { icon: CreditCard, label: 'Payments', tone: 'blue' };
const events = new Map([
  ...['MESSAGE','VOICE'].map(type => [`ADVISING_CONNECT_${type}`, {icon:MessagesSquare,label:'Advising messages',tone:'neutral'}]),
  ...['APPOINTMENT','APPOINTMENT_REQUESTED','APPOINTMENT_CONFIRMED','APPOINTMENT_DECLINED','APPOINTMENT_CANCELLED','APPOINTMENT_RESCHEDULED','APPOINTMENT_REMINDER'].map(type => [`ADVISING_CONNECT_${type}`, {...schedule,label:'Advising appointment',tone:'neutral'}]),
  ...['TASK','TASK_COMPLETE','TASK_DUE','TASK_OVERDUE'].map(type => [`ADVISING_CONNECT_${type}`, {...requests,label:'Advising follow-up task',tone:'neutral'}]),
  ...['APPLICATION_RECEIVED', 'APPLICATION_DECIDED', 'APPLICATION_WITHDRAWN', 'INVITATION_RECEIVED', 'INVITATION_DECIDED', 'MEMBER_JOINED', 'MEMBERSHIP_CHANGED'].map(type => [`TEAMUP_${type}`, { ...groups, label: 'TeamUp' }]),
  ...['MEETING_CHANGED', 'MEETING_REMINDER'].map(type => [`TEAMUP_${type}`, { ...schedule, label: 'TeamUp meeting' }]),
  ['SCHEDULE_PROCESSED', schedule],
  ['GUC_FUTURES_DEADLINE_REMINDER', { icon: Timer, label: 'GUC Futures deadline', tone: 'amber' }],
  ['GUC_FUTURES_OPPORTUNITY_UNAVAILABLE', { icon: Bell, label: 'GUC Futures opportunity closed', tone: 'slate' }],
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
    'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED', 'EXTRA_HOURS_FINANCIAL_REVERSAL_REQUIRES_ACTION'].map(type => [type, finance]),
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

const cairoMonth = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo', month: 'long', year: 'numeric',
});
const millisecondsPerDay = 86_400_000;

function cairoCalendarDay(date) {
  const parts = Object.fromEntries(cairoDay.formatToParts(date).map(part => [part.type, Number(part.value)]));
  // Use UTC only to represent Cairo calendar dates so DST does not affect day arithmetic.
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function groupNotifications(notifications, now = new Date()) {
  const calendar = cairoCalendarDay(toDate(now) ?? new Date());
  const today = calendar.getTime();
  const yesterday = today - millisecondsPerDay;
  const thisWeek = today - ((calendar.getUTCDay() + 6) % 7) * millisecondsPerDay;
  const lastWeek = thisWeek - 7 * millisecondsPerDay;
  const year = calendar.getUTCFullYear();
  const month = calendar.getUTCMonth();
  const thisMonth = Date.UTC(year, month, 1);
  const lastMonth = Date.UTC(year, month - 1, 1);

  function sectionTitle(date) {
    if (!date) return 'Date unavailable';
    const day = cairoCalendarDay(date).getTime();
    if (day === today) return 'Today';
    if (day === yesterday) return 'Yesterday';
    if (day < today) {
      if (day >= thisWeek) return 'This Week';
      if (day >= lastWeek) return 'Last Week';
      if (day >= thisMonth) return 'Earlier This Month';
      if (day >= lastMonth) return 'Last Month';
    }
    return cairoMonth.format(date);
  }

  const sorted = notifications.map(item => ({ item, date: toDate(item.createdAt) }))
    .sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity));
  const groups = new Map();
  for (const { item, date } of sorted) {
    const title = sectionTitle(date);
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(item);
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
  const visibleById = new Map(visible.map(item => [item.id, item]));

  return groupNotifications(page, now).flatMap(([title, items]) => {
    const deadlines = new Map();
    const counts = new Map();
    for (const item of items) {
      const deadline = advisingReminder(item)?.deadline;
      if (!deadline) continue;
      deadlines.set(item.id, deadline);
      counts.set(deadline, (counts.get(deadline) ?? 0) + 1);
    }

    const entries = [];
    const bundles = new Map();
    for (const { id } of items) {
      const item = visibleById.get(id);
      if (!item) continue;
      const deadline = deadlines.get(id);
      if (!deadline || counts.get(deadline) < 2) {
        entries.push({ id, createdAt: item.createdAt, item });
        continue;
      }
      let bundle = bundles.get(deadline);
      if (!bundle) {
        bundle = { id: `advising:${deadline}:${title}`, createdAt: item.createdAt, deadline, items: [] };
        bundles.set(deadline, bundle);
        entries.push(bundle);
      }
      bundle.items.push(item);
    }
    return entries.length ? [[title, entries]] : [];
  });
}
