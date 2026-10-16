import { creditHourAllowance } from './advising-directory/advisingAcademicRules.js';

// Req 73. Extra hours here means selected hours above the policy allowance;
// it does not mean that an extra-hours request has been approved.
export function calculateAdvisingCreditHours({ semester, gpa, creditHours }) {
  const allowance = creditHourAllowance(semester, gpa);
  if (!allowance) throw new Error('Student credit-hour allowance is unavailable.');
  if (!Array.isArray(creditHours) || creditHours.some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error('All selected courses must have a valid non-negative credit-hour value.');
  }
  const selectedHours = creditHours.reduce((sum, hours) => sum + hours, 0);
  const allowedHours = allowance.allowedHours;
  return {
    selectedHours,
    allowedHours,
    extraHours: Math.max(0, selectedHours - allowedHours),
    remainingHours: Math.max(0, allowedHours - selectedHours),
    probation: allowance.probation,
    // Exceeding an allowance does not authorize/approve extra hours.
    increaseAllowed: allowance.increaseAllowed,
  };
}
