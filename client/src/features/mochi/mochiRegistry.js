// Maps Mochi's approved content (mochiDialogue.js — pure content, replace freely) onto
// this app's routes, roles and verified on-screen controls. Behaviour (timing, cooldowns,
// bubbles) lives in components/winter/MochiSpeech.jsx.
import { MOCHI_DIALOGUE, MOCHI_LABELS, MOCHI_PAGES, MOCHI_ROLES, MOCHI_ROLE_PAGES } from './mochiDialogue.js';

// The production database is deployed in Tokyo, so real slow loads also draw from the
// Tokyo jokes. Set to false if the deployment moves; never infer region from latency.
const DATABASE_IN_TOKYO = true;

export const LABELS = MOCHI_LABELS;

export const LINES = {
  idle: MOCHI_DIALOGUE.idle,
  loading: DATABASE_IN_TOKYO ? [...MOCHI_DIALOGUE.loading, ...MOCHI_DIALOGUE.loadingTokyo] : MOCHI_DIALOGUE.loading,
  petting: MOCHI_DIALOGUE.pet,
  repeated: MOCHI_DIALOGUE.repeatedClick,
  success: MOCHI_DIALOGUE.success,
  paymentSuccess: MOCHI_DIALOGUE.paymentSuccess,
  error: MOCHI_DIALOGUE.error,
};

const ROLE_KEYS = {
  ADVISING_STUDENT: 'advisingStudent',
  STUDENT: 'student',
  NORMAL_STUDENT: 'student',
  ADVISOR: 'advisor',
  COORDINATOR: 'coordinator',
  ADMINISTRATOR: 'administrator',
};

const startsWith = (pathname, prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * Route contexts, first match wins. `page` is the semantic key in MOCHI_PAGES (its remarks
 * are the once-per-page intro). `guides` point at existing controls; each is offered only
 * if its target is actually on screen for this user.
 */
const CONTEXTS = [
  {
    page: 'schedule',
    match: (p) => startsWith(p, '/student/schedule'),
    guides: [{ selector: 'main [role="combobox"], main select', text: 'This picks the academic term your timetable shows.' }],
  },
  {
    page: 'extraHours',
    match: (p) => startsWith(p, '/student/extra-hours'),
    guides: [
      { selector: '.eh-student-workspace .guc-directory-search-form input', text: MOCHI_PAGES.extraHours.guide.text },
      { selector: '.eh-immediate-method, .eh-immediate-outcome', text: 'Review your payment options here. Nothing happens until you choose and confirm.' },
    ],
  },
  {
    page: 'graduationPlan',
    match: (p) => startsWith(p, '/student/graduation-plan') || startsWith(p, '/student/exit-exams'),
    guides: [{ selector: '.student-plan-semesters', text: MOCHI_PAGES.graduationPlan.guide.text }],
  },
  {
    page: 'wallet',
    match: (p) => startsWith(p, '/student/wallet'),
    guides: [{ selector: '.wallet-page .guc-directory-search-form input', text: MOCHI_PAGES.wallet.guide.text }],
  },
  {
    page: 'academicRecords',
    match: (p) => startsWith(p, '/student/academic-records'),
    guides: [{ selector: '.academic-records-layout [role="tablist"], .academic-records-layout nav', text: 'Switch between current, completed and remaining courses, or your transcript.' }],
  },
  { page: 'registeredCourses', match: (p) => startsWith(p, '/student/registered-courses') },
  {
    page: 'schedulingPreferences',
    match: (p) => startsWith(p, '/student/scheduling-preferences'),
    guides: [{ selector: '.sp-planner', text: 'Mark the days and times that suit you here, then review before you submit.' }],
  },
  {
    page: 'notifications',
    match: (p) => startsWith(p, '/notifications'),
    guides: [{ selector: '.notice-inbox-toolbar', text: MOCHI_PAGES.notifications.guide.text }],
  },
  { page: 'profile', match: (p) => startsWith(p, '/profile') },
  { page: 'staff', match: (p) => startsWith(p, '/advisor') || startsWith(p, '/coordinator') || startsWith(p, '/admin') },
];

// Any page with the shared directory search gets a generic, verified guide.
const GENERIC_GUIDES = [
  { selector: 'main .guc-directory-search-form input', text: 'Use this search to find what you need on this page.' },
];

export function contextFor(pathname, role) {
  const context = CONTEXTS.find((item) => item.match(pathname));
  const roleKey = ROLE_KEYS[role];
  const roleLines = MOCHI_ROLES[roleKey] ?? [];
  const page = context?.page;
  const remarks = page === 'staff' ? roleLines : [
    ...(MOCHI_PAGES[page]?.remarks ?? []),
    ...(MOCHI_ROLE_PAGES[roleKey]?.[page] ?? []),
  ];
  return {
    key: page ?? pathname,
    intro: remarks,
    roleLines,
    guides: [...(context?.guides ?? []), ...GENERIC_GUIDES],
  };
}

/** Pages where unsolicited dialogue is suppressed (active payment workflows). */
export function isSensitiveRoute(pathname) {
  return /\/(pay-now|deferred-payment|payment-choice)(\/|$)/.test(pathname);
}
