import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { getRequiredMandatoryCourses } from './advisingMandatoryCourseSelectionService.js';
import { eligibleOtherCourses } from './advisingEligibilityPolicy.js';
import { classifyBachelorCourse, validateBachelorProjectSelection } from './bachelorProjectPolicy.js';

const id = value => String(value?._id ?? value);
const fail = (code, message) => { throw Object.assign(new Error(message), { status: 409, code }); };

export async function loadBachelorAllowance({ student, term, schedule, session = null }) {
  const mandatory = await getRequiredMandatoryCourses({ student, termId: term._id, session });
  const mandatoryIds = new Set(mandatory.map(c => id(c.courseId)));
  const offerings = await CourseOffering.find({ academicTermId: term._id }).populate('courseId').session(session).lean();
  const assigned = new Set((schedule?.courseAssignments ?? []).filter(a => a.selectionType !== 'BACHELOR_PROJECT').map(a => id(a.courseOfferingId)));
  const requests = await ExtraHoursRequest.find({ studentId: student._id, academicTermId: term._id, requestStatus: 'SUBMITTED', coordinatorDecision: { $in: ['PENDING', 'APPROVED'] }, settlementStatus: { $nin: ['CANCELLED', 'REFUNDED'] } }).session(session).lean();
  const reserved = new Set(requests.flatMap(r => r.requestedCourses.map(c => id(c.courseId))));
  const assignedCourses = new Set(offerings.filter(o => assigned.has(id(o))).map(o => id(o.courseId)));
  const countedIds = new Set([...offerings.filter(o => o.isPublished && mandatoryIds.has(id(o.courseId))).map(o => id(o.courseId)), ...assignedCourses, ...reserved]);
  const counted = await Course.find({ _id: { $in: [...countedIds] } }).session(session).lean();
  if (counted.length !== countedIds.size) fail('INVALID_BACHELOR_REFERENCE', 'A counted course is missing from the catalogue.');
  const eligible = new Set(eligibleOtherCourses({ student, term, offerings, mandatoryCourseIds: [...mandatoryIds], selectedCourseIds: [...assignedCourses] }).map(c => c.courseOfferingId));
  const candidates = offerings.filter(o => o.isPublished && o.courseId && !reserved.has(id(o.courseId)) && !/bachelor[\s-]*project/i.test(o.courseId.name ?? '') && (mandatoryIds.has(id(o.courseId)) || eligible.has(id(o))) && classifyBachelorCourse(o.courseId) !== 'NOT_ALLOWED');
  const validation = validateBachelorProjectSelection({ eligible: true, season: term.season, additionalCourses: counted });
  return { counted, candidates, mandatoryIds, reserved, assignedCourses, allowance: { total: counted.length, core: validation.coreCount, humanities: validation.humanitiesCount, valid: validation.valid, errors: validation.errors } };
}

export function assertBachelorAllowance(context, offerings, season) {
  const allowed = new Set(context.candidates.map(id));
  if (offerings.some(o => !allowed.has(id(o)))) fail('BACHELOR_COURSE_NOT_ELIGIBLE', 'A course is not eligible or already belongs to an active request.');
  const combined = new Map(context.counted.map(c => [id(c), c]));
  for (const o of offerings) combined.set(id(o.courseId), o.courseId);
  const result = validateBachelorProjectSelection({ eligible: true, season, additionalCourses: [...combined.values()] });
  if (!result.valid) fail('BACHELOR_ALLOWANCE_EXCEEDED', result.errors.join(' '));
}
