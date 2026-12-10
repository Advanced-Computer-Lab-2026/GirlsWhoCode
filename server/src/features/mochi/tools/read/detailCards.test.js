import test from 'node:test';
import assert from 'node:assert/strict';
import { ownAcademicDetailCard, planAssignments, lastPlannedTerm, slotAlternativesCard } from './detailCards.js';
test('academic history card preserves grades, attempts and missing data', () => {
    const card = ownAcademicDetailCard('history', { records: [{ courseCode: 'CSEN501', name: 'Database', creditHours: 5, academicYear: '2026/2027', season: 'WINTER', attemptType: 'REGULAR', status: 'completed', grade: '1.3' }, { courseCode: 'CSEN502', grade: null }] });
    assert.equal(card.data.total, 2);
    assert.match(card.data.rows[0].detail, /Grade: 1.3/);
    assert.match(card.data.rows[1].detail, /Grade: Not recorded/);
});
test('remaining courses preserve full bounded list and explicit truncation metadata', () => {
    const courses = Array.from({ length: 105 }, (_, i) => ({ courseCode: `CS${i}`, creditHours: 3 }));
    const card = ownAcademicDetailCard('remaining', { courses });
    assert.equal(card.data.total, 105);
    assert.equal(card.data.rows.length, 100);
});
test('plan target uses recorded term labels, never a course name or guessed date', () => {
    const a = planAssignments([{ courseId: { _id: 'a', courseCode: 'CS1', name: 'Seminar' }, targetAcademicTermId: { _id: 't1', academicYear: '2026/2027', season: 'WINTER' } }, { courseId: 'b', targetAcademicTermId: 't2' }], [{ _id: 't2', academicYear: '2026/2027', season: 'SUMMER' }]);
    assert.deepEqual(lastPlannedTerm(a), { academicYear: '2026/2027', season: 'SUMMER' });
    assert.equal(lastPlannedTerm(planAssignments([{ courseId: 'a', targetAcademicTermId: 'unknown' }], [])), null);
    assert.match(ownAcademicDetailCard('graduation', { acceptedPlan: { courseAssignments: a } }).data.rows[0].detail, /2026\/2027 WINTER/);
});
test('alternative cards show only available groups, with actual sessions', () => {
    const card = slotAlternativesCard({ courseCode: 'CSEN501', componentType: 'TUTORIAL', alternatives: [{ groupNumber: 503, available: true, sessions: [{ day: 3, startTime: '12:00', endTime: '13:00', room: 'B1' }] }, { groupNumber: 10, available: false, sessions: [] }] });
    assert.equal(card.data.total, 1);
    assert.equal(card.data.rows[0].label, 'Group 503');
    assert.match(card.data.rows[0].detail, /Wednesday 12:00–13:00/);
});
