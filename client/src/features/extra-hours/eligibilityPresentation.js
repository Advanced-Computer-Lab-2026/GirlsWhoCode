// Only format persisted evidence. Never infer missing history from current data.
const hasValue = value => value !== undefined && value !== null;
const formatValue = value => typeof value === 'boolean' ? (value ? 'Yes' : 'No') : typeof value === 'object' ? JSON.stringify(value) : String(value);

export function eligibilityEvidence(checks) {
  const recorded = checks && typeof checks === 'object' && !Array.isArray(checks) ? checks : {};
  const fields = [];
  const add = (key, label, format = formatValue) => {
    if (hasValue(recorded[key])) fields.push([label, format(recorded[key])]);
  };
  const hours = value => `${value} hours`;
  add('standardHours', 'Standard allowance', hours);
  add('projectedHours', 'Projected course load', hours);
  add('reservedHours', 'Other reserved hours', hours);
  add('absoluteMaximum', 'Absolute maximum', hours);
  add('probation', 'Academic standing', value => value === true ? 'On probation' : value === false ? 'Not on probation' : formatValue(value));
  add('allowedHours', 'Allowed course load', hours);
  add('requestedHours', 'Requested extra hours', hours);
  const acceptedPlan = hasValue(recorded.acceptedPlanId);
  const unconfirmedPlan = recorded.graduationEvidence === 'accepted_plan_applicability_unconfirmed';
  if (acceptedPlan || unconfirmedPlan) fields.push(['Graduation plan', 'Accepted graduation plan on file; current applicability unconfirmed.']);
  if (recorded.graduationEvidence === 'no_accepted_plan') fields.push(['Graduation-plan evidence', 'No accepted plan recorded at this check']);
  else if (hasValue(recorded.graduationEvidence) && !unconfirmedPlan) fields.push(['Graduation-plan evidence', 'Additional graduation evidence recorded; applicability unconfirmed.']);
  add('graduationStatus', 'Graduation status', value => value === 'unconfirmed' ? 'Unconfirmed' : 'Recorded assessment; current graduation status unconfirmed');
  // Supported historical academic fields. Never render arbitrary Mixed metadata
  // (fixture flags, debug payloads, seed identifiers) as user-facing evidence.
  for (const [key, label] of [
    ['gpa', 'Recorded GPA'], ['standardAllowance', 'Recorded standard allowance'],
    ['selectedBaseHours', 'Recorded selected base hours'], ['requestedTotalHours', 'Recorded requested total hours'],
    ['graduatingWithinOneYear', 'Recorded graduating-within-one-year assessment'],
    ['bachelorProjectEligible', 'Bachelor Project Eligible'], ['termSeason', 'Term season'],
    ['additionalCourseCount', 'Additional course count'],
  ]) add(key, label);
  if (Array.isArray(recorded.selectedOfferingIds)) fields.push(['Recorded course offerings', String(recorded.selectedOfferingIds.length)]);
  if (recorded.source === 'BACHELOR_PROJECT') fields.push(['Request source', 'Bachelor Project']);
  const complete = ['standardHours', 'projectedHours', 'reservedHours', 'absoluteMaximum'].every(key => Number.isFinite(recorded[key]))
    && typeof recorded.probation === 'boolean' && ['allowedHours', 'requestedHours'].every(key => Number.isFinite(recorded[key]))
    && hasValue(recorded.graduationEvidence) && hasValue(recorded.graduationStatus)
    && Object.hasOwn(recorded, 'acceptedPlanId') && typeof recorded.policyNote === 'string';
  return { fields, complete, policyNote: typeof recorded.policyNote === 'string' ? recorded.policyNote : null };
}
