import { readAssignmentCriteria } from './assignmentWorkflow.js';

export function assignmentRecoveryParams({ mode, termId, major, semester }) {
  return new URLSearchParams({ mode, termId, major, semester });
}

export function readAssignmentRecovery(value) {
  if (!value || !['assign', 'reassign'].includes(value.mode) || typeof value.major !== 'string') return null;
  const { mode, termId, major, semester } = readAssignmentCriteria(assignmentRecoveryParams(value));
  return termId && major && semester ? {
    mode, termId, major, semester,
    termLabel: typeof value.termLabel === 'string' ? value.termLabel : '',
  } : null;
}

export function matchesAssignmentCohort(template, cohort) {
  return String(template.academicTermId?._id ?? template.academicTermId) === cohort.termId
    && template.major === cohort.major && Number(template.semester) === Number(cohort.semester);
}

export function compatibleTemplateDrafts(templates, cohort) {
  return templates.filter(template => template.publicationStatus === 'DRAFT' && matchesAssignmentCohort(template, cohort));
}

export function templatePublicationIssues(template, offerings) {
  if (!template.courseAssignments?.length) return ['Add at least one course offering and select its required slots.'];
  const byId = new Map(offerings.map(offering => [String(offering._id), offering]));
  return template.courseAssignments.flatMap(assignment => {
    const id = String(assignment.courseOfferingId?._id ?? assignment.courseOfferingId);
    const offering = byId.get(id);
    if (!offering) return ['Replace the course offering that is no longer available in this term.'];
    const label = offering.courseId?.courseCode ?? offering.courseId?.name ?? 'A selected course offering';
    const slotIds = new Set(offering.slots?.map(slot => String(slot._id)));
    const issues = [];
    if (!assignment.assignedSlotIds?.length || assignment.assignedSlotIds.some(slot => !slotIds.has(String(slot?._id ?? slot)))) {
      issues.push(`${label} needs valid slots. Select the required slots in the editor.`);
    }
    if (!offering.isPublished) issues.push(`${label} is unpublished. Ask an Administrator to publish it or choose a published offering.`);
    return issues;
  });
}
