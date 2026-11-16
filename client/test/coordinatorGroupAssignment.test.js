import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sourcePath = path.resolve(__dirname, '../src/pages/StudentGroupAssignmentPage.jsx');
const source = fs.readFileSync(sourcePath, 'utf8');

describe('Coordinator Hub - Student Group Assignment (Req 30) UI/UX & Functional Tests', () => {
  it('loads source file for StudentGroupAssignmentPage.jsx', () => {
    assert.ok(source.length > 0, 'Source file should not be empty');
  });

  describe('UI/UX Architecture: Design System Standards', () => {
    it('uses the unboxed <section className="space-y-6" aria-labelledby="group-assignment-heading"> container', () => {
      assert.match(
        source,
        /<section\s+className=["']space-y-6["']\s+aria-labelledby=["']group-assignment-heading["']/,
        'Should use space-y-6 container matching coordinator hub design system',
      );
    });

    it('renders AdvisorPageHeader with standardized title, eyebrow, and Refresh button', () => {
      assert.match(source, /<AdvisorPageHeader/, 'Must render AdvisorPageHeader');
      assert.match(source, /eyebrow=["']COORDINATOR PORTAL["']/, 'Must have COORDINATOR PORTAL eyebrow');
      assert.match(source, /title=["']Student Group Assignment["']/, 'Must have Student Group Assignment title');
      assert.match(source, /<RefreshCw/, 'Must have RefreshCw icon in header action');
      assert.match(source, /Refresh/, 'Must have Refresh button text');
    });

    it('wraps the form in a unified white card with border-[#EADACD] and header banner', () => {
      assert.match(source, /border\s*border-\[#EADACD\]\s+bg-white\s+shadow-sm/, 'Card must have border-[#EADACD] and bg-white');
      assert.match(source, /border-b\s*border-\[#EADACD\]\s+bg-\[#FDFBF7\]/, 'Card header banner must have border-b border-[#EADACD]');
      assert.match(source, /id=["']group-assignment-heading["']/, 'Must have group-assignment-heading id');
    });

    it('uses standardized color tokens across the page', () => {
      assert.match(source, /#364B62/, 'Must use Navy #364B62');
      assert.match(source, /#EADACD/, 'Must use Sand/Border #EADACD');
      assert.match(source, /#2D5A43/, 'Must use Forest Green #2D5A43 for success/active');
      assert.match(source, /#9B2226/, 'Must use Crimson #9B2226 for errors/warnings');
      assert.match(source, /#B45309/, 'Must use Amber #B45309 for reassignment notes');
    });
  });

  describe('Form Elements & Interactive Controls', () => {
    it('maintains expected input IDs for academic term, student, and study group template', () => {
      assert.match(source, /id=["']group-term["']/, 'Must provide id="group-term" for academic term select');
      assert.match(source, /id=["']studentId["']/, 'Must provide id="studentId" for student select');
      assert.match(source, /id=["']templateId["']/, 'Must provide id="templateId" for template select');
    });

    it('provides quick filter/search input for finding Normal students', () => {
      assert.match(source, /studentSearch/, 'Must track studentSearch state');
      assert.match(source, /Filter student list by name or ID\.\.\./, 'Must provide student filter placeholder');
    });

    it('renders a student summary card upon selection with major, semester, standing, and current schedule status', () => {
      assert.match(source, /selectedStudent\.fullName/, 'Must display selected student name');
      assert.match(source, /selectedStudent\.studentNumber/, 'Must display selected student number');
      assert.match(source, /selectedStudent\.major/, 'Must display selected student major');
      assert.match(source, /selectedStudent\.currentSemester/, 'Must display selected student semester');
      assert.match(source, /currentSchedule/, 'Must track and display current schedule status');
    });

    it('renders curriculum and slot breakdown preview for selected study group', () => {
      assert.match(source, /Curriculum & Slots Preview/, 'Must provide curriculum and slots preview header');
      assert.match(source, /templateCurriculum/, 'Must calculate and render template curriculum breakdown');
      assert.match(source, /weekdayLabel/, 'Must format slot days using weekdayLabel');
      assert.match(source, /capacity/, 'Must verify and display slot capacity / occupancy');
    });
  });

  describe('Functional Requirement 30 Compliance', () => {
    it('filters students strictly to NORMAL student type', () => {
      assert.match(source, /studentType:\s*["']NORMAL["']/, 'API query must specify studentType NORMAL');
      assert.match(source, /student\.studentType === ["']NORMAL["']/, 'Client memo must filter studentType NORMAL');
    });

    it('filters study group templates to PUBLISHED status and matching student major and semester', () => {
      assert.match(source, /publicationStatus === ["']PUBLISHED["']/, 'Must filter to PUBLISHED templates');
      assert.match(source, /template\.major === selectedStudent\.major/, 'Must match student major');
      assert.match(source, /Number\(template\.semester\) === Number\(selectedStudent\.currentSemester\)/, 'Must match student semester');
    });

    it('executes atomic assignment via assignStandardSchedule', () => {
      assert.match(source, /assignStandardSchedule\(/, 'Must invoke assignStandardSchedule');
      assert.match(source, /selectedStudentId,\s*selectedTermId,\s*selectedTemplateId/, 'Must pass studentId, termId, templateId to assignStandardSchedule');
    });

    it('distinguishes between assignment and atomic reassignment', () => {
      assert.match(source, /isReassignment/, 'Must track isReassignment');
      assert.match(source, /Reassign Student Group/, 'Must support Reassign button label');
      assert.match(source, /Assign Student Group/, 'Must support Assign button label');
    });

    it('displays assignment result confirmation card', () => {
      assert.match(source, /Assignment Result Confirmation/, 'Must display confirmation banner on success');
      assert.match(source, /result\.studyGroupNumber/, 'Must display assigned study group number in result');
      assert.match(source, /result\.state/, 'Must display schedule state in result');
      assert.match(source, /result\.version/, 'Must display version in result');
    });
  });
});
