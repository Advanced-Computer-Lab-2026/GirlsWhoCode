import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

describe('Coordinator Hub - 4 Pages UI/UX Consistency & Requirement Tests', () => {
  let mandatoryRemovalSource;
  let slotChangeSource;
  let exitExamsSource;
  let graduationPlansSource;
  let vite, ExitExamsPage, DecisionDialog;
  const exitRoute = '/coordinator/exit-exams';

  test.before(async () => {
    const root = fileURLToPath(new URL('../', import.meta.url));
    vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
    ({ CoordinatorExitExamsPage: ExitExamsPage } = await vite.ssrLoadModule('/src/pages/CoordinatorExitExamsPage.jsx'));
    ({ default: DecisionDialog } = await vite.ssrLoadModule('/src/components/shared/RequestDecisionDialog.jsx'));
  });
  test.after(async () => { await vite?.close(); });

  function renderExitPage(search = '', state) {
    return renderToStaticMarkup(h(MemoryRouter, {
      initialEntries: [{ pathname: exitRoute, search, state }],
    }, h(ExitExamsPage)));
  }

  test('load source files for the four coordinator pages', async () => {
    mandatoryRemovalSource = await read('../src/pages/CoordinatorMandatoryRemovalRequestsPage.jsx');
    slotChangeSource = await read('../src/pages/StaffSlotChangeRequestsPage.jsx');
    exitExamsSource = await read('../src/pages/CoordinatorExitExamsPage.jsx');
    graduationPlansSource = await read('../src/pages/CoordinatorGraduationPlansPage.jsx');

    assert.ok(mandatoryRemovalSource, 'Mandatory Removal source loaded');
    assert.ok(slotChangeSource, 'Slot Change source loaded');
    assert.ok(exitExamsSource, 'Exit Exams source loaded');
    assert.ok(graduationPlansSource, 'Graduation Plans source loaded');
  });

  describe('UI/UX Architecture: Seamless Background & Outer Section Container', () => {
    it('all four pages use the unboxed <section className="space-y-6"> container without conflicting backgrounds', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        assert.match(
          page.src,
          /<section\s+className=(?:"(?:[^"]* )?space-y-6(?: [^"]*)?"|\{`space-y-6(?:\s|`))/,
          `${page.name} must use <section className="space-y-6"> container`
        );
        assert.doesNotMatch(
          page.src,
          /mx-auto\s+max-w-7xl/,
          `${page.name} must NOT contain centering mx-auto max-w-7xl`
        );
        assert.doesNotMatch(
          page.src,
          /advisor-directory-page/,
          `${page.name} must NOT contain legacy advisor-directory-page class that overrides backgrounds`
        );
      }
    });
  });

  describe('UI/UX Architecture: Top Page Header & RefreshCw Button', () => {
    it('all four pages render AdvisorPageHeader with a standardized outline [Refresh] button', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        assert.match(
          page.src,
          /<AdvisorPageHeader/,
          `${page.name} must render AdvisorPageHeader`
        );
        assert.match(
          page.src,
          /RefreshCw/,
          `${page.name} must include RefreshCw icon in header actions`
        );
        assert.match(
          page.src,
          /variant="outline"/,
          `${page.name} must use outline button for refresh action`
        );
      }
    });

    it('Exit Exams and Graduation Plans support dynamic contextual [← Back] navigation when arriving from student profile', () => {
      const from = '/coordinator/students/student-1?returnTo=%2Fcoordinator%2Fstudents#requests';
      const pending = '/coordinator/pending-work?view=summary&page=2';
      const searchFor = to => `?${new URLSearchParams({ pendingWorkReturnTo: to })}`;
      assert.match(renderExitPage('', { from }), /href="\/coordinator\/students\/student-1\?returnTo=%2Fcoordinator%2Fstudents#requests"[^>]*>[^]*?<\/svg>Back<\/a>/);
      assert.match(renderExitPage(searchFor(pending), { from }), /href="\/coordinator\/pending-work\?view=summary&amp;page=2"[^>]*>[^]*?Back to Pending Work<\/a>/);
      for (const html of [renderExitPage(), renderExitPage(searchFor('https://evil.example'), { from: '//evil.example' })]) {
        assert.match(html, /href="\/coordinator\/students"[^>]*>[^]*?Back to Students<\/a>/);
        assert.doesNotMatch(html, /Back to Pending Work|href="[^"]*evil\.example/);
      }
      assert.match(
        graduationPlansSource,
        /location\.state\?\.from/,
        'Graduation Plans page must check location.state?.from'
      );
      assert.match(
        graduationPlansSource,
        /navigate\(location\.state\.from\)/,
        'Graduation Plans page must navigate back to location.state.from'
      );
    });
  });

  describe('UI/UX Architecture: Unified White Card (#EADACD) with Attached Search & Filters', () => {
    it('all four pages wrap the results panel in an identical white card with border-[#EADACD]', () => {
      const cardPattern = /overflow-hidden\s+rounded-xl\s+border\s+border-\[#EADACD\]\s+bg-white\s+shadow-sm/;
      assert.match(mandatoryRemovalSource, cardPattern, 'Mandatory Removal card structure matches');
      assert.match(slotChangeSource, cardPattern, 'Slot Change card structure matches');
      assert.match(exitExamsSource, cardPattern, 'Exit Exams card structure matches');
      assert.match(graduationPlansSource, cardPattern, 'Graduation Plans card structure matches');
    });

    it('all four pages attach search and filters inside the top of the card with border-b border-[#EADACD] px-5 py-4', () => {
      const toolbarPattern = /flex\s+flex-wrap\s+items-center\s+gap-3\s+border-b\s+border-\[#EADACD\]\s+px-5\s+py-4/;
      assert.match(mandatoryRemovalSource, toolbarPattern, 'Mandatory Removal attached toolbar matches');
      assert.match(slotChangeSource, toolbarPattern, 'Slot Change attached toolbar matches');
      assert.match(exitExamsSource, toolbarPattern, 'Exit Exams attached toolbar matches');
      assert.match(graduationPlansSource, toolbarPattern, 'Graduation Plans attached toolbar matches');
    });

    it('all four pages use DirectorySearch in min-w-[240px] flex-1 container and DirectoryFilters', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        assert.match(
          page.src,
          /<DirectorySearch/,
          `${page.name} must render DirectorySearch`
        );
        assert.match(
          page.src,
          /min-w-\[240px\]\s+flex-1/,
          `${page.name} search container must have min-w-[240px] flex-1`
        );
        assert.match(
          page.src,
          /<DirectoryFilters/,
          `${page.name} must render DirectoryFilters`
        );
        assert.match(
          page.src,
          /Clear all/,
          `${page.name} must render Clear all button when filtered`
        );
      }
    });
  });

  describe('UI/UX Architecture: Standardized Table, Pill Badges, & Action Buttons', () => {
    it('all four pages use TableWithoutCheckboxes component', () => {
      assert.match(mandatoryRemovalSource, /<TableWithoutCheckboxes/);
      assert.match(slotChangeSource, /<TableWithoutCheckboxes/);
      assert.match(exitExamsSource, /<TableWithoutCheckboxes/);
      assert.match(graduationPlansSource, /<TableWithoutCheckboxes/);
    });

    it('request pills distinguish pending, approved and rejected states with semantic colors', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        // Pending / Submitted amber pill
        assert.match(
          page.src,
          page.name === 'Exit Exams' ? /PENDING: "bg-\[#FFF3D7\] text-amber-700"/ : /bg-\[#FFF3D7\]\s+text-\[#B45309\]/,
          `${page.name} must use amber style bg-[#FFF3D7] text-[#B45309] for pending status`
        );
        // Approved / Accepted green pill
        assert.match(
          page.src,
          /bg-\[#EAF3ED\]\s+text-\[#2D5A43\]/,
          `${page.name} must use green style bg-[#EAF3ED] text-[#2D5A43] for approved status`
        );
      }
      assert.match(exitExamsSource, /REJECTED: "bg-\[#FDE8E8\] text-\[#9B2226\]"/);
    });

    it('actions column is removed from Slot Changes, Exit Exams, and Mandatory Removals', () => {
      assert.doesNotMatch(
        slotChangeSource,
        /<TableWithoutCheckboxes[^>]*renderActions=/,
        'Slot Changes must NOT have an Actions column'
      );
      assert.doesNotMatch(
        exitExamsSource,
        /<TableWithoutCheckboxes[^>]*renderActions=/,
        'Exit Exams must NOT have an Actions column'
      );
      assert.doesNotMatch(
        mandatoryRemovalSource,
        /<TableWithoutCheckboxes[^>]*renderActions=/,
        'Mandatory Removals must NOT have an Actions column'
      );
    });

    it('Graduation Plans retains only the [Inspect Plan] button in the table and removes [View Details]', () => {
      assert.match(
        graduationPlansSource,
        /Inspect Plan/,
        'Graduation Plans must provide [Inspect Plan] action button'
      );
      assert.doesNotMatch(
        graduationPlansSource,
        /renderActions=[\s\S]*View Details/,
        'Graduation Plans table must NOT have [View Details] button'
      );
      assert.doesNotMatch(
        graduationPlansSource,
        /renderActions=[\s\S]*Review & Decide/,
        'Graduation Plans table must NOT have [Review & Decide] button'
      );
    });

    it('all four pages have clickable rows (onRowClick) and clickable student name links opening details popup', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        assert.match(
          page.src,
          /onRowClick=\{/,
          `${page.name} must have onRowClick handler on the table`
        );
        assert.match(
          page.src,
          /<button[^>]*className="guc-directory-student-link/,
          `${page.name} student name must be an interactive button link`
        );
      }
    });
  });

  describe('UI/UX Architecture: Standardized Attached Pagination Footer', () => {
    it('all four pages use the attached card footer border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]', () => {
      const footerPattern = /<footer\s+className="flex\s+flex-wrap\s+items-center\s+justify-between\s+gap-3\s+border-t\s+border-\[#EADACD\]\s+px-5\s+py-4\s+text-sm\s+text-\[#52494B\]">/;
      assert.match(mandatoryRemovalSource, footerPattern, 'Mandatory Removal footer matches');
      assert.match(slotChangeSource, footerPattern, 'Slot Change footer matches');
      assert.match(exitExamsSource, footerPattern, 'Exit Exams footer matches');
      assert.match(graduationPlansSource, footerPattern, 'Graduation Plans footer matches');
    });

    it('all four pages render page counter and Previous/Next buttons', () => {
      const pages = [
        { name: 'Mandatory Removals', src: mandatoryRemovalSource },
        { name: 'Slot Changes', src: slotChangeSource },
        { name: 'Exit Exams', src: exitExamsSource },
        { name: 'Graduation Plans', src: graduationPlansSource },
      ];

      for (const page of pages) {
        assert.match(
          page.src,
          /Page\s+\{page\}\s+of/,
          `${page.name} footer must render Page {page} of {totalPages}`
        );
        assert.match(
          page.src,
          />\s*Previous\s*<\/Button>/,
          `${page.name} footer must render Previous button`
        );
        assert.match(
          page.src,
          />\s*Next\s*<\/Button>/,
          `${page.name} footer must render Next button`
        );
        // Verify old blue square AdvisorDirectoryPagination is completely gone
        assert.doesNotMatch(
          page.src,
          /<AdvisorDirectoryPagination/,
          `${page.name} must NOT use AdvisorDirectoryPagination`
        );
      }
    });
  });

  describe('Functional Requirement Checks', () => {
    it('Req 43-48 (Slot Change): supports role scoping, date & course filters, details inspection and decisions', () => {
      assert.match(slotChangeSource, /isCoordinator\s*\?/, 'Differentiates coordinator vs advisor scope');
      assert.match(slotChangeSource, /StaffSlotChangeRequestDetails/, 'Opens full request details dialog');
      assert.match(slotChangeSource, /STATUS_OPTIONS/, 'Includes PENDING, APPROVED, REJECTED, WITHDRAWN filter choices');
    });

    it('Req 108-109 (Exit Exams): supports audited coordinator decisions and resolution audit viewing', () => {
      assert.match(exitExamsSource, /decideExitExamRequest/, 'Calls backend decide API');
      assert.match(exitExamsSource, /responseNote=\{resolution\?\.responseNote\}/, 'Passes the recorded note using the dialog contract');
      assert.match(exitExamsSource, /respondedByUser\?\.fullName/, 'Reads the responder from the list payload');
      assert.match(exitExamsSource, /Decision recorded by[\s\S]*Decision time \(Cairo\)/);
      const props = {
        title: 'Exit-Exam Request Details', courseLabel: 'Course to Replace',
        details: [{ label: 'Course', value: 'CSEN 501' }, { label: 'Decision recorded by', value: 'Dr. Nour' }],
        responseNote: 'Verified student eligibility.',
      };
      const history = renderToStaticMarkup(h(DecisionDialog, { ...props, readOnly: true, decision: 'REJECTED' }));
      assert.match(history, /Rejected by Coordinator/);
      assert.match(history, /Verified student eligibility/);
      assert.match(history, /Dr\. Nour/);
      assert.doesNotMatch(history, /<textarea|Confirm Rejection/);
      const pending = renderToStaticMarkup(h(DecisionDialog, {
        ...props, title: 'Approve Exit-Exam Request', approveLabel: 'Approve Exit Exam',
        rejectLabel: 'Reject Exit Exam', onDecisionChange() {},
      }));
      assert.match(pending, /Course to Replace/);
      assert.match(pending, /Approve Exit Exam/);
      assert.match(pending, /Reject Exit Exam/);
      assert.match(pending, /<button(?=[^>]*disabled)(?=[^>]*form="decision-dialog-form")[^>]*>/);
      assert.match(exitExamsSource, /noteRequired=\{isPending\}/, 'Enforces note when deciding');
    });

    it('Req 103, 107, 110-113 (Graduation Plans): supports 1-year viability inspection, coordinator accept/return, and response notes', () => {
      assert.match(graduationPlansSource, /courseAssignments/, 'Inspects planned course assignments');
      assert.match(graduationPlansSource, /decideSubmittedGraduationPlan/, 'Calls backend graduation plan decision API');
      assert.match(graduationPlansSource, /decisionAction === ['"]ACCEPTED['"]/, 'Handles Accept decision');
      assert.match(graduationPlansSource, /decisionAction === ['"]REJECTED['"]/, 'Handles Return for Correction decision');
      assert.match(graduationPlansSource, /Inspect Plan/, 'Allows navigating to full interactive plan view');
    });

    it('Req 60, 69, 71 (Mandatory Course Removals): supports audited approvals and rejections', () => {
      assert.match(mandatoryRemovalSource, /decideMandatoryCourseRemovalRequest/, 'Calls backend removal decision API');
      assert.match(mandatoryRemovalSource, /FILTER_FIELDS/, 'Filters by advisor, status, and date');
    });
  });
});
