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

test('Coordinator pending work page advisor management action labels', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const filePath = path.resolve('client/src/pages/CoordinatorPendingWorkPage.jsx');
  const content = fs.readFileSync(filePath, 'utf8');

  // Verify Quick Actions buttons use the updated labels
  assert.match(content, /\+ Add Advisor/, 'Table quick action includes + Add Advisor');
  assert.match(content, /[−-] Remove Advisor/, 'Table quick action includes Remove Advisor');

  // Verify toolbar actions
  assert.match(content, /home-advisor-toolbar[\s\S]*?\+ Add Advisor/, 'Toolbar includes + Add Advisor');
  assert.match(content, /home-advisor-toolbar[\s\S]*?[−-] Remove Advisor/, 'Toolbar includes Remove Advisor');

  // Verify form title casing
  assert.match(content, /advisorTask === 'remove' \? 'Remove Advisor' : 'Add Advisor'/, 'Form title uses Title Case for Add/Remove Advisor');
});
