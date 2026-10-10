import test from 'node:test';
import assert from 'node:assert/strict';
import { displayAdvisor, displayBlockingStep, displayValue, displayStatus, displayUpdatedAt } from './presentation.js';

test('unassigned advisors are different from missing or unresolved advisor records', () => {
    assert.equal(displayAdvisor({ assignedAdvisorId: null }), 'Unassigned');
    assert.equal(displayAdvisor({ assignedAdvisorId: 'advisor-id' }), 'Not available');
    assert.equal(displayAdvisor({}), 'Not available');
    assert.equal(displayAdvisor({ assignedAdvisorId: 'advisor-id', advisorName: 'Advisor A' }), 'Advisor A');
});

test('missing values remain distinguishable from zero and leading-zero identifiers', () => {
    assert.equal(displayValue(0), '0');
    assert.equal(displayValue('01-01234'), '01-01234');
    assert.equal(displayValue(null), 'Not available');
    assert.equal(displayValue(undefined), 'Not available');
});

test('workflow labels accept database and future API casing in sentence form', () => {
    assert.equal(displayStatus('READY_FOR_STUDENT_REVIEW'), 'Ready for student review');
    assert.equal(displayStatus('ready_for_student_review'), 'Ready for student review');
});

test('timestamps use Cairo time and handle missing or invalid values', () => {
    assert.equal(displayUpdatedAt(null), 'Not available');
    assert.equal(displayUpdatedAt('bad-date'), 'Not available');
    assert.match(displayUpdatedAt('2026-01-01T00:00:00Z'), /02:00/);
});

test('blocking steps are formatted with Title Case words and dash for none', () => {
    assert.equal(displayBlockingStep(null), '—');
    assert.equal(displayBlockingStep('none'), '—');
    assert.equal(displayBlockingStep('slot_change'), 'Slot Change');
    assert.equal(displayBlockingStep('schedule_validation'), 'Schedule Validation');
    assert.equal(displayBlockingStep('advisor_assignment'), 'Advisor Assignment');
    assert.equal(displayBlockingStep('slot_change_request'), 'Slot Change Request');
    assert.equal(displayBlockingStep('ADVISOR_DRAFT_REQUIRED'), 'Advisor Draft Required');
});
