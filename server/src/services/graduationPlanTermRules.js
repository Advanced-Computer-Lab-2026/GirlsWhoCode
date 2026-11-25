const id = (value) => String(value?._id || value || '');
const signature = (a) => JSON.stringify([id(a.courseId), id(a.targetAcademicTermId), a.fulfillmentType || 'COURSE', id(a.exitExamRequestId)]);

export function buildPlanningTerms({ terms = [], student = null, now = new Date() }) {
    const today = new Date(now).getTime();
    const semester = Number(student?.currentSemester);
    const sorted = terms.map((term) => ({ ...term, _id: id(term._id),
        chronoKey: Number(String(term.academicYear).split('/')[0]) * 10 + ({ WINTER: 1, SPRING: 2, SUMMER: 3 }[term.season] || 0),
    })).sort((a, b) => a.chronoKey - b.chronoKey);
    const regular = sorted.filter((t) => t.season !== 'SUMMER');
    const anchor = regular.findLastIndex((t) => t.termStartDate && new Date(t.termStartDate).getTime() <= today);
    const active = sorted.filter((t) => t.termStartDate && t.termEndDate
        && new Date(t.termStartDate).getTime() <= today && new Date(t.termEndDate).getTime() >= today);
    const canNumber = Number.isInteger(semester) && semester > 0 && anchor >= 0 && active.length <= 1;
    const deadline = new Date(now);
    deadline.setUTCFullYear(deadline.getUTCFullYear() + 1);
    return sorted.map((term) => {
        const start = term.termStartDate ? new Date(term.termStartDate).getTime() : NaN;
        const end = term.termEndDate ? new Date(term.termEndDate).getTime() : NaN;
        const dated = Number.isFinite(start) && Number.isFinite(end) && end >= start;
        const index = term.season === 'SUMMER'
            ? regular.findLastIndex((t) => t.chronoKey < term.chronoKey)
            : regular.findIndex((t) => t._id === term._id);
        const planningSemester = canNumber ? semester + index - anchor : null;
        return { ...term, planningSemester,
            semesterNumber: term.season === 'SUMMER' ? null : planningSemester,
            isCurrent: active.length === 1 && active[0]._id === term._id,
            isPast: dated && end < today,
            isLocked: !dated || !canNumber || start <= today,
            withinSubmissionWindow: dated && end >= today && end <= deadline.getTime(),
        };
    });
}

export function validatePlanTermChanges({ previous = [], next = [], termsById }) {
    const locked = (a) => a.fulfillmentType !== 'APPROVED_EXIT_EXAM'
        && (!termsById.has(id(a.targetAcademicTermId)) || termsById.get(id(a.targetAcademicTermId)).isLocked);
    if (JSON.stringify(previous.filter(locked).map(signature).sort()) !== JSON.stringify(next.filter(locked).map(signature).sort())) {
        return ['Current and past semester entries are read-only. Refresh the plan and preserve those entries.'];
    }
    const lockedCourses = new Set(previous.filter((a) => locked(a) && !termsById.get(id(a.targetAcademicTermId))?.isPast).map((a) => id(a.courseId)));
    if (next.some((a) => !locked(a) && lockedCourses.has(id(a.courseId)))) return ['A course in the current semester cannot be reassigned or duplicated.'];
    return [];
}

export function validatePlanCompletionWindow({ assignments = [], termsById, referenceDate = new Date() }) {
    if (!referenceDate || !Number.isFinite(new Date(referenceDate).getTime())) return ['A valid submission date is required to verify the one-year completion window.'];
    const deadline = new Date(referenceDate);
    deadline.setUTCFullYear(deadline.getUTCFullYear() + 1);
    for (const a of assignments) {
        if (a.fulfillmentType === 'APPROVED_EXIT_EXAM') continue;
        const term = termsById.get(id(a.targetAcademicTermId));
        const end = term?.termEndDate ? new Date(term.termEndDate).getTime() : NaN;
        if (!Number.isFinite(end) || end > deadline.getTime()) return ['Longer plans may be saved as private drafts. Submission and acceptance require completion within one year, using configured academic term dates.'];
    }
    return [];
}
