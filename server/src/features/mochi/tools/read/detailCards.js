const MAX_ROWS = 100;
const display = value => value === null || value === undefined || value === '' ? 'Not recorded' : String(value);
const courseLabel = row => [row.courseCode, row.name].filter(Boolean).join(' — ') || 'Course';
const semesterLabel = term => term?.academicYear && term?.season ? `${term.academicYear} ${term.season}` : 'Term not recorded';
export function planAssignments(assignments, terms = [], filterTermId) {
    const byId = new Map((terms ?? []).filter(t => t?._id || t?.id).map(t => [String(t._id ?? t.id), t]));
    return assignments.filter(a => !filterTermId || String(a.targetAcademicTermId?._id ?? a.targetAcademicTermId) === filterTermId).map(a => {
        const termId = a.targetAcademicTermId?._id ?? a.targetAcademicTermId;
        const term = a.targetAcademicTermId?.academicYear ? a.targetAcademicTermId : byId.get(String(termId));
        return { courseId: String(a.courseId?._id ?? a.courseId), courseCode: a.courseId?.courseCode,
            name: a.courseId?.name, creditHours: a.courseId?.creditHours, fulfillmentType: a.fulfillmentType,
            targetAcademicTermId: termId == null ? null : String(termId),
            targetTerm: term?.academicYear && term?.season ? { academicYear: term.academicYear, season: term.season } : null,
            exitExamRequestId: a.exitExamRequestId == null ? null : String(a.exitExamRequestId) };
    });
}
export function lastPlannedTerm(assignments) {
    const order = { WINTER: 0, SPRING: 1, SUMMER: 2 };
    // If a term-dependent assignment lacks a resolved term, do not invent a graduation estimate.
    if (assignments.some(a => a.fulfillmentType !== 'APPROVED_EXIT_EXAM' && (!a.targetTerm || !Object.hasOwn(order, a.targetTerm.season)))) return null;
    const terms = assignments.flatMap(a => a.targetTerm ? [a.targetTerm] : []);
    return terms.sort((a,b) => a.academicYear.localeCompare(b.academicYear) || order[a.season] - order[b.season]).at(-1) ?? null;
}
export function detailCard(kind, title, rows) {
    return { type: 'academic_detail', title, data: { kind, total: rows.length,
        rows: rows.slice(0, MAX_ROWS).map(row => ({ label: String(row.label).slice(0, 400), detail: String(row.detail).slice(0, 800) })) } };
}
export function ownAcademicDetailCard(kind, snapshot) {
    if (kind === 'history') return detailCard('history', 'Your academic history and grades', snapshot.records.map(row => ({
        label: courseLabel(row), detail: `${semesterLabel(row)} · ${display(row.attemptType)} · ${display(row.status)} · Grade: ${display(row.grade)} · ${display(row.creditHours)} credits`,
    })));
    if (kind === 'remaining') return detailCard('remaining', 'Your remaining required courses', snapshot.courses.map(row => ({
        label: courseLabel(row), detail: `${display(row.creditHours)} credits${row.recommendedSemester != null ? ` · Recommended semester ${row.recommendedSemester}` : ''}`,
    })));
    if (kind === 'graduation' && snapshot.acceptedPlan) return detailCard('graduation', 'Your accepted graduation plan', snapshot.acceptedPlan.courseAssignments.map(row => ({
        label: courseLabel(row), detail: `${row.fulfillmentType === 'APPROVED_EXIT_EXAM' ? 'Approved exit exam' : semesterLabel(row.targetTerm)} · ${display(row.creditHours)} credits`,
    })));
    return null;
}
export function slotAlternativesCard(data) {
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
    return detailCard('alternatives', `${data.courseCode} ${data.componentType.toLowerCase()} — available alternatives`,
        data.alternatives.filter(group => group.available).map(group => ({ label: `Group ${group.groupNumber}`,
            detail: group.sessions.map(s => `${days[s.day - 1] ?? display(s.day)} ${display(s.startTime)}–${display(s.endTime)} · ${display(s.room)}`).join('; ') })));
}
