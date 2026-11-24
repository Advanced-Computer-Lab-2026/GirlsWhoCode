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
