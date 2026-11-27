// Summer is not a regular semester. Missing assessments break a streak.
export function probationWarningTerm(terms, history, now = new Date()) {
  const completed = terms.filter(term => ['WINTER', 'SPRING'].includes(term.season)
    && new Date(term.termEndDate) < now)
    .sort((a, b) => semesterIndex(a) - semesterIndex(b));
  const latest = completed.at(-1);
  const previous = completed.at(-2);
  const older = completed.at(-3);
  if (!previous || !latest || semesterIndex(latest) - semesterIndex(previous) !== 1) return null;
  const standing = term => {
    if (!term) return undefined;
    return history.filter(entry => String(entry.academicTermId) === String(term._id)
      && new Date(entry.assessedAt) <= now)
      .sort((a, b) => new Date(b.assessedAt) - new Date(a.assessedAt))[0]?.standing;
  };
  if (standing(previous) !== 'probation' || standing(latest) !== 'probation') return null;
  if (older && semesterIndex(previous) - semesterIndex(older) === 1 && standing(older) === 'probation') return null;
  return latest._id;
}
function semesterIndex(term) {
  return Number(term.academicYear.split('/')[0]) * 2 + (term.season === 'SPRING' ? 1 : 0);
}
