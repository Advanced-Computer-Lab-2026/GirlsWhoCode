import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAdvisingCreditHours as calc } from '../src/services/advisingCreditHoursPolicy.js';

test('empty semester 5 draft: 0 selected, 30 remaining', () => {
  assert.deepEqual(calc({ semester: 5, gpa: 2, creditHours: [] }), {
    selectedHours: 0, allowedHours: 30, extraHours: 0, remainingHours: 30,
    probation: false, increaseAllowed: true,
  });
});
test('sums credit hours once per course', () => {
  const result = calc({ semester: 5, gpa: 2.5, creditHours: [5, 4, 5, 2] });
  assert.equal(result.selectedHours, 16);
  assert.equal(result.remainingHours, 14);
});
test('exact allowance is neither extra nor remaining', () => {
  const result = calc({ semester: 5, gpa: 2, creditHours: [15, 15] });
  assert.equal(result.extraHours, 0);
  assert.equal(result.remainingHours, 0);
});
test('over allowance shows excess, never negative remaining', () => {
  const result = calc({ semester: 5, gpa: 2, creditHours: [20, 15] });
  assert.equal(result.selectedHours, 35);
  assert.equal(result.extraHours, 5);
  assert.equal(result.remainingHours, 0);
});
test('probation uses existing semester 5 rounding rule', () => {
  const result = calc({ semester: 5, gpa: 3.7, creditHours: [10] });
  assert.equal(result.allowedHours, 23);
  assert.equal(result.remainingHours, 13);
  assert.equal(result.increaseAllowed, false);
});
test('semester 3 normal allowance is 34', () => {
  assert.equal(calc({ semester: 3, gpa: 2, creditHours: [] }).allowedHours, 34);
});
test('semester 7 normal allowance is 28', () => {
  assert.equal(calc({ semester: 7, gpa: 2, creditHours: [] }).allowedHours, 28);
});
test('semester 8 normal allowance is 24', () => {
  assert.equal(calc({ semester: 8, gpa: 2, creditHours: [] }).allowedHours, 24);
});
test('reject invalid credit hours', () => {
  assert.throws(() => calc({ semester: 5, gpa: 2, creditHours: [-1] }));
});
test('reject invalid semester for allowance', () => {
  assert.throws(() => calc({ semester: 2, gpa: 2, creditHours: [] }));
});
