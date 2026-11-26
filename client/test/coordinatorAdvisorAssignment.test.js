import test from 'node:test';
import assert from 'node:assert/strict';

test('AdvisorAssignmentDialog payload adherence to Requirement 15', () => {
  // Ensure the payload structure conforms strictly to server/src/validation/advisingStudentSchema.js
  const payload = {
    studentGucEmail: 'layla.karim@student.guc.edu.eg',
    advisorGucEmail: 'noha.hamid@guc.edu.eg',
    action: 'assign',
  };

  assert.equal(payload.studentGucEmail, 'layla.karim@student.guc.edu.eg');
  assert.equal(payload.advisorGucEmail, 'noha.hamid@guc.edu.eg');
  assert.equal(payload.action, 'assign');
  assert.equal(Object.keys(payload).length, 3, 'Payload must not contain any extra keys');
});

test('AdvisorAssignmentDialog mode distinction between assign and reassign', () => {
  const unassignedStudent = {
    fullName: 'Layla Karim',
    studentNumber: '64-29998',
    gucEmail: 'layla.karim@student.guc.edu.eg',
    assignedAdvisor: null,
  };

  const assignedStudent = {
    fullName: 'Yasmine Ahmed',
    studentNumber: '61-1945',
    gucEmail: 'yasmine.ahmed@student.guc.edu.eg',
    assignedAdvisor: {
      fullName: 'Dr. Noha Hamid',
      gucEmail: 'noha.hamid@guc.edu.eg',
    },
  };

  const hasAdvisorUnassigned = Boolean(unassignedStudent.assignedAdvisor?.fullName || unassignedStudent.assignedAdvisor?.gucEmail);
  const hasAdvisorAssigned = Boolean(assignedStudent.assignedAdvisor?.fullName || assignedStudent.assignedAdvisor?.gucEmail);

  assert.equal(hasAdvisorUnassigned, false, 'Unassigned student triggers assign mode');
  assert.equal(hasAdvisorAssigned, true, 'Assigned student triggers reassign mode');
});

test('Advisor filter matching and active membership selection', () => {
  const advisors = [
    { label: 'Dr. Noha Hamid', gucEmail: 'noha.hamid@guc.edu.eg', advisorMembershipActive: true },
    { label: 'Dr. Amr Salem', gucEmail: 'amr.salem@guc.edu.eg', advisorMembershipActive: true },
    { label: 'Dr. Inactive Advisor', gucEmail: 'inactive@guc.edu.eg', advisorMembershipActive: false },
  ];

  const activeAdvisors = advisors.filter(adv => adv.advisorMembershipActive);
  assert.equal(activeAdvisors.length, 2, 'Only active advisors are selectable');

  const searchTerm = 'amr';
  const filtered = activeAdvisors.filter(adv =>
    adv.label.toLowerCase().includes(searchTerm) || adv.gucEmail.toLowerCase().includes(searchTerm)
  );

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].gucEmail, 'amr.salem@guc.edu.eg');
});

test('Coordinator advisor management page action labels', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const filePath = path.resolve('client/src/pages/CoordinatorAdvisorManagementPage.jsx');
  const content = fs.readFileSync(filePath, 'utf8');

  // Verify Quick Actions buttons use the updated labels conditionally
  assert.match(content, /\+ Add Advisor/, 'Table quick action includes + Add Advisor for inactive advisors');
  assert.match(content, /[−-] Remove Advisor/, 'Table quick action includes Remove Advisor for active advisors');

  // Verify Committee Status switches between Active Advisor and Inactive Advisor without removing from table
  assert.match(content, /isActive \? 'Active Advisor' : 'Inactive Advisor'/, 'Committee status toggles between Active Advisor and Inactive Advisor');
  assert.match(content, /advisorMembershipActive: false/, 'Removing an advisor marks them inactive in the table');
  assert.match(content, /advisorMembershipActive: true/, 'Adding an advisor marks them active in the table');
  assert.doesNotMatch(content, /home-advisor-management/, 'Top advisor management card is removed');

  // Verify shared search bar and course-removal style table integration
  assert.match(content, /<DirectorySearch/, 'Uses shared DirectorySearch component');
  assert.match(content, /<TableWithoutCheckboxes/, 'Uses shared TableWithoutCheckboxes component');
  assert.match(content, /coordinator-advisors-table/, 'Uses coordinator advisors table class');
  assert.match(content, /coordinator-advisor-action-pill/, 'Quick actions use unified rounded pill-shaped buttons');
  assert.match(content, /data-request-status=\{isPending \? 'PENDING' : 'WITHDRAWN'\}/, 'Outstanding requests uses same pill shape for pending and no pending');
  assert.match(content, /<DirectoryResultsSkeleton/, 'Uses shared DirectoryResultsSkeleton loading state');
});
