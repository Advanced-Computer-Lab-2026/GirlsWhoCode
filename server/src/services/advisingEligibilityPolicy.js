// Req 70: pure eligibility rules. The course catalogue uses faculty + major placements.
export function findApplicablePlacement(course, student) {
  const placements = course.curriculumPlacements ?? [];
  return placements.find(p => p.faculty === student.faculty && p.major === student.major)
    ?? placements.find(p => p.faculty === student.faculty && p.major === student.faculty)
    ?? null;
}

export function eligibleOtherCourses({ student, term, offerings, mandatoryCourseIds = [], selectedCourseIds = [] }) {
  const completed = new Set((student.courseRecords ?? [])
    .filter(record => record.status === 'completed').map(record => String(record.courseId)));
  const excluded = new Set([...mandatoryCourseIds, ...selectedCourseIds].map(String));
  const matching = [];
  for (const offering of offerings) {
    if (!offering.isPublished || String(offering.academicTermId) !== String(term._id)) continue;
    const course = offering.courseId;
    if (!course?._id || completed.has(String(course._id)) || excluded.has(String(course._id))) continue;
    if (!(course.offeringSeasons ?? []).includes(term.season)) continue;
    const placement = findApplicablePlacement(course, student);
    if (!placement || !Number.isInteger(placement.recommendedSemester) ||
        placement.recommendedSemester > student.currentSemester) continue;
    if ((course.prerequisites ?? []).some(id => !completed.has(String(id)))) continue;
    // Respect specific offering group restrictions where present.
    if (offering.eligibleGroups?.length && !offering.eligibleGroups.some(group =>
      (group.major === student.major || group.major === student.faculty) &&
      group.semester === student.currentSemester)) continue;
    matching.push({
      courseId: String(course._id),
      courseOfferingId: String(offering._id),
      courseCode: course.courseCode,
      name: course.name,
      courseType: course.courseType,
      creditHours: course.creditHours,
      recommendedSemester: placement.recommendedSemester,
    });
  }
  return matching.sort((a,b) => a.courseCode.localeCompare(b.courseCode));
}
