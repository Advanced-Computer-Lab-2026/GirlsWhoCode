import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlanTermChanges, validatePlanCompletionWindow } from '../src/services/graduationPlanTermRules.js';
const termsById = new Map([
    ['current', { isLocked: true, termEndDate: '2027-01-31' }],
    ['past', { isLocked: true, isPast: true, termEndDate: '2026-06-30' }],
    ['next', { isLocked: false, termEndDate: '2027-06-30' }],
    ['later', { isLocked: false, termEndDate: '2028-01-31' }],
]);
const record = { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 'current' };
describe('Graduation-plan term protections', () => {
    it('preserves current-semester placements while allowing future changes', () => {
        assert.deepEqual(validatePlanTermChanges({ previous: [record], next: [record, { ...record, courseId: 'c2', targetAcademicTermId: 'later' }], termsById }), []);
    });
    it('rejects deleting, moving, duplicating, or adding a current-term placement', () => {
        for (const next of [[], [{ ...record, targetAcademicTermId: 'next' }], [record, record]]) {
            assert.ok(validatePlanTermChanges({ previous: [record], next, termsById }).length);
        }
        assert.ok(validatePlanTermChanges({ next: [record], termsById }).length);
    });
    it('keeps past records while allowing an uncompleted course to be planned again', () => {
        const past = { ...record, targetAcademicTermId: 'past' };
        assert.deepEqual(validatePlanTermChanges({ previous: [past], next: [past, { ...record, targetAcademicTermId: 'next' }], termsById }), []);
    });
    it('permits a longer draft but rejects submission beyond one year', () => {
        const assignments = [{ ...record, targetAcademicTermId: 'later' }];
        assert.deepEqual(validatePlanTermChanges({ next: assignments, termsById }), []);
        assert.ok(validatePlanCompletionWindow({ assignments, termsById, referenceDate: '2026-11-25' }).length);
    });
    it('allows terms within one year and approved exit exams', () => {
        assert.deepEqual(validatePlanCompletionWindow({ assignments: [record, { courseId: 'c2', fulfillmentType: 'APPROVED_EXIT_EXAM' }], termsById, referenceDate: '2026-11-25' }), []);
    });
    it('rejects missing term dates and submission dates', () => {
        assert.ok(validatePlanCompletionWindow({ assignments: [{ ...record, targetAcademicTermId: 'missing' }], termsById, referenceDate: '2026-11-25' }).length);
        assert.ok(validatePlanCompletionWindow({ assignments: [record], termsById, referenceDate: null }).length);
    });
});
