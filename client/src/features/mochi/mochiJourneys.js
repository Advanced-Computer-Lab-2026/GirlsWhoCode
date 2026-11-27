// Declarative guided journeys for Mochi. Content and routing only; the controller lives in
// components/winter/useMochiJourney.js.
//
// Step fields:
//   at      RegExp the step's page must match. When the user is elsewhere, Mochi points at
//           the menu entry for `nav` (or offers to take them there) instead of the target.
//   nav     Route to open when the user is not on `at`.
//   target  Candidate controls, first visible wins: 'css selector' or { selector, text }.
//   say     What Mochi explains while the target is highlighted.
//   done    When the step is complete: { path: RegExp } | { click: true } | { input: true }
//           | { exists: 'selector' } | 'next' (the user presses Next).
//   final   Last step: Mochi points at the decision and lets the user act. The journey ends
//           when `done` fires or the user says thanks. Mochi never presses these controls.
//   within  { selector, unless? } The step lives inside a drawer or dialog. If the user closes
//           it (and is not on a page matching `unless`), Mochi steps back one step.

const ROWS = ['main table tbody tr a[href]', 'main table tbody tr', 'main [role="row"]:not(:first-child)', 'main li a[href]'];
const SEARCH = ['main .guc-directory-search-form input', 'main input[type="search"]', 'main input[placeholder*="Search" i]'];
// DirectoryTabs renders plain buttons in `.guc-directory-tabs` / `.academic-records-tabs`.
const tab = (text) => ({ selector: '.guc-directory-tabs button, .academic-records-tabs button, [role="tablist"] button, [role="tab"]', text });
const button = (text) => ({ selector: 'main button, main a', text });
const DIALOG = 'dialog[open], [role="dialog"], [role="alertdialog"], [data-slot="dialog-content"]';

const inDialog = (text) => ({ selector: 'dialog[open] button, [role="dialog"] button, [role="alertdialog"] button', text });

/**
 * A review queue: open the list, open one item (its own page or a drawer/dialog), then point
 * at the decision controls and let the user decide.
 */
function reviewQueue({ id, label, path, detail, decision = [], decisionSay }) {
  const list = new RegExp(`^${path}/?$`);
  return {
    id, label,
    steps: [
      {
        at: list, nav: path, target: ROWS,
        say: 'Here is the queue. Open a request to look at it properly.',
        done: { path: detail, exists: DIALOG },
      },
      {
        at: detail ? { test: (p) => list.test(p) || detail.test(p) } : list, nav: path,
        target: [inDialog('Approve'), inDialog('Reject'), ...decision, DIALOG],
        within: { selector: DIALOG, unless: detail },
        say: decisionSay, done: 'next', final: true,
      },
    ],
  };
}

const schedule = {
  id: 'student-schedule', label: 'Read my weekly schedule',
  steps: [
    { at: /^\/student\/schedule\/?$/, nav: '/student/schedule', target: ['main [role="combobox"]', 'main select'],
      say: 'First, choose the term you want to see here.', done: 'next' },
    { at: /^\/student\/schedule\/?$/, nav: '/student/schedule', target: ['[aria-label^="Weekly calendar"]', 'main table', 'main'],
      say: 'Each block on this calendar is a class or tutorial. Select one to see where and when it meets.', done: 'next', final: true },
  ],
};

export const JOURNEYS = {
  ADVISING_STUDENT: [
    {
      id: 'student-extra-hours', label: 'Review an Extra Hours request',
      steps: [
        { at: /^\/student\/extra-hours\/?$/, nav: '/student/extra-hours', target: ['.eh-student-ledger-link', '.eh-student-ledger-table tbody tr', ...ROWS],
          say: 'These are your Extra Hours requests. Open one to see its details.',
          done: { path: /^\/student\/extra-hours\/[^/]+\/?$/, exists: '.eh-schedule-request-drawer[open]' } },
        { at: /^\/student\/extra-hours(\/[^/]+)?\/?$/, nav: '/student/extra-hours',
          target: [{ selector: '.eh-schedule-request-drawer[open] button', text: 'payment' }, '.eh-schedule-request-drawer[open] .eh-sidepanel-state', '.eh-student-payment'],
          within: { selector: '.eh-schedule-request-drawer[open]', unless: /^\/student\/extra-hours\/[^/]+\/?$/ },
          say: "This shows where the request stands. If a payment choice is open, the payment button is where you pick Pay Now or your next installment. Nothing is charged until you confirm — and I won't press anything for you.",
          done: 'next', final: true },
      ],
    },
    {
      id: 'student-preferences', label: 'Submit scheduling preferences',
      steps: [
        { at: /^\/student\/scheduling-preferences\/?$/, nav: '/student/scheduling-preferences', target: ['.sp-planner', 'main form', 'main'],
          say: 'Work through each step of the planner. Continue moves you forward; Back never loses your choices.', done: 'next' },
        { at: /^\/student\/scheduling-preferences\/?$/, nav: '/student/scheduling-preferences', target: ['.sp-workspace-footer'],
          say: 'When you reach the review, the submit button lives here. Check your choices first, then submit when you are ready.', done: 'next', final: true },
      ],
    },
    {
      id: 'student-graduation', label: 'Explore my graduation plan',
      steps: [
        { at: /^\/student\/graduation-plan\/?$/, nav: '/student/graduation-plan', target: ['.student-plan-semesters'],
          say: 'Select a semester here to see the courses planned for it.', done: { click: true } },
        { at: /^\/student\/graduation-plan\/?$/, nav: '/student/graduation-plan', target: [button('Plan Decisions'), tab('Plan Decisions'), '.student-plan-semesters'],
          say: 'Plan Decisions shows the decisions recorded on your plan, if you want the full story.', done: 'next', final: true },
      ],
    },
    schedule,
  ],
  NORMAL_STUDENT: [
    schedule,
    {
      id: 'student-registered', label: 'Check my registered courses',
      steps: [
        { at: /^\/student\/registered-courses\/?$/, nav: '/student/registered-courses', target: SEARCH,
          say: 'Type a course name or code to narrow the list.', done: { input: true } },
        { at: /^\/student\/registered-courses\/?$/, nav: '/student/registered-courses', target: ['main table', 'main ul', 'main'],
          say: 'Your matching courses appear here, with their groups and credit hours.', done: 'next', final: true },
      ],
    },
  ],
  ADVISOR: [
    {
      id: 'advisor-student', label: "Look up a student's records",
      steps: [
        { at: /^\/advisor\/students\/?$/, nav: '/advisor/students', target: SEARCH,
          say: 'Search for the student by name or ID.', done: { input: true } },
        { at: /^\/advisor\/students\/?$/, nav: '/advisor/students', target: ROWS,
          say: 'Now open the student from the list.', done: { path: /^\/advisor\/students\/[^/]+/ } },
        { at: /^\/advisor\/students\/[^/]+/, nav: '/advisor/students', target: ['.guc-directory-tabs', '.academic-records-tabs', 'main nav', 'main h1'],
          say: "Everything about this student is here: records, schedule, graduation plan and requests. Switch sections with these tabs.", done: 'next', final: true },
      ],
    },
    reviewQueue({ id: 'advisor-extra-hours', label: 'Follow up an Extra Hours request', path: '/advisor/extra-hours', detail: /^\/advisor\/extra-hours\/[^/]+\/?$/,
      decision: ['main h1', 'main'], decisionSay: "Here is the request's status, charges and history. The coordinator records the decision, and you will be notified when it changes." }),
    reviewQueue({ id: 'advisor-slot-change', label: 'Review slot-change requests', path: '/advisor/slot-change-requests',
      decisionSay: 'Open a request to read it. The approve and reject buttons are inside — that decision is yours.' }),
  ],
  COORDINATOR: [
    {
      id: 'coordinator-extra-hours', label: 'Decide an Extra Hours request',
      steps: [
        { at: /^\/coordinator\/extra-hours\/?$/, nav: '/coordinator/extra-hours', target: ROWS,
          say: 'These requests are waiting for the council. Open one to review it.', done: { path: /^\/coordinator\/extra-hours\/[^/]+\/?$/ } },
        { at: /^\/coordinator\/extra-hours\/[^/]+\/?$/, nav: '/coordinator/extra-hours', target: ['.ceh-summary'],
          say: 'Start with the summary: the student, the courses and the cost.', done: 'next' },
        { at: /^\/coordinator\/extra-hours\/[^/]+\/?$/, nav: '/coordinator/extra-hours', target: [tab('Eligibility')],
          say: 'Check eligibility before deciding.', done: { click: true } },
        { at: /^\/coordinator\/extra-hours\/[^/]+\/?$/, nav: '/coordinator/extra-hours', target: [tab('Record decision'), tab('Decision')],
          say: 'When you are satisfied, open the decision section.', done: { click: true } },
        { at: /^\/coordinator\/extra-hours\/[^/]+\/?$/, nav: '/coordinator/extra-hours', target: ['.eh-decision-actions', '.eh-response-field', '[aria-label="Decision and response"]'],
          say: 'Write a response note, then choose Approve or Reject. The decision is entirely yours — my paws stay firmly off the buttons.', done: 'next', final: true },
      ],
    },
    reviewQueue({ id: 'coordinator-slot-change', label: 'Review slot-change requests', path: '/coordinator/slot-change-requests',
      decisionSay: 'Open a request to read it. The approve and reject buttons are inside — that decision is yours.' }),
    reviewQueue({ id: 'coordinator-removals', label: 'Review course-removal requests', path: '/coordinator/mandatory-course-removals',
      decisionSay: 'Open a request to read the reasons. You decide whether to approve or reject it.' }),
  ],
  ADMINISTRATOR: [
    {
      id: 'admin-student', label: 'Find a student',
      steps: [
        { at: /^\/admin\/students\/?$/, nav: '/admin/students', target: SEARCH,
          say: 'Search by name, ID or email.', done: { input: true } },
        { at: /^\/admin\/students\/?$/, nav: '/admin/students', target: ROWS,
          say: 'Open the student you are looking for.', done: { path: /^\/admin\/students\/[^/]+/ } },
        { at: /^\/admin\/students\/[^/]+/, nav: '/admin/students', target: ['main h1', 'main'],
          say: "This is the student's profile. Any change you make here is saved only when you save it yourself.", done: 'next', final: true },
      ],
    },
    {
      id: 'admin-course', label: 'Add a course',
      steps: [
        { at: /^\/admin\/courses\/?$/, nav: '/admin/courses', target: [button('Add Course')],
          say: 'Add Course opens the form. Fill it in and save when you are ready — I will not save anything for you.', done: { click: true }, final: true },
      ],
    },
    {
      id: 'admin-term', label: 'Add an academic term',
      steps: [
        { at: /^\/admin\/academic-terms\/?$/, nav: '/admin/academic-terms', target: [button('Add Academic Term')],
          say: 'Add Academic Term opens the form for a new term. Check the dates carefully before you save.', done: { click: true }, final: true },
      ],
    },
  ],
};
JOURNEYS.STUDENT = JOURNEYS.NORMAL_STUDENT;

export const JOURNEY_COPY = {
  choose: 'Where shall we go? Pick a journey and I will lead.',
  goTo: (label) => `First, open ${label} from the menu.`,
  goToHidden: (label) => `First, open the menu and choose ${label}.`,
  takeMeThere: 'Take me there',
  waiting: 'The page is still arriving. I shall wait right here.',
  missing: "I can't find that control on this page right now. It may not apply to this item.",
  next: 'Next',
  skip: 'Skip this step',
  finished: 'Journey complete. You did all the work; I supervised magnificently.',
};
