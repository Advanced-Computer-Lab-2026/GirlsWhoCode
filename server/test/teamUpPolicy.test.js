import assert from 'node:assert/strict';
import test from 'node:test';
import {
    WEIGHTS, academicGaps, commonFree, dayWindows, localDate, localInstant, matchFactor, ranked, rankScore, recruitment,
} from '../src/features/teamup/policy.js';
import { meetingSchema, profileSchema, projectSchema } from '../src/features/teamup/validation.js';

test('approved weights are deterministic and unknown factors earn no points', () => {
    const factors = { required: matchFactor(['React', 'SQL'], ['react']), complementary: { value: 1 },
        academic: { value: 1 }, interests: { value: 1 }, availability: { value: null } };
    assert.equal(rankScore(WEIGHTS.teammates, factors), 65);
    assert.equal(rankScore(WEIGHTS.projects, { roles: { value: 1 }, skills: { value: 0.5 }, interests: { value: 1 } }), 60);
    assert.deepEqual(ranked([{ id: 'b', score: 65 }, { id: 'a', score: 65 }]).map(item => item.id), ['a', 'b']);
    assert.deepEqual(factors.required.missing, ['SQL']);
});

test('intersects declarations and subtracts overlapping academic and meeting intervals', () => {
    const span = (start, end) => ({ start: new Date(start * 60000), end: new Date(end * 60000) });
    assert.deepEqual(commonFree([[span(0, 60), span(60, 120)], [span(20, 100)]],
        [span(35, 45), span(40, 55), span(75, 80)]), [span(20, 35), span(55, 75), span(80, 100)]);
    assert.deepEqual(commonFree([[span(0, 60)], []], []), []);
});

test('Cairo dates round trip in winter and summer and match the stored weekday convention', () => {
    for (const date of ['2026-12-07', '2027-06-07']) {
        const start = localInstant(date, '17:30');
        assert.equal(localDate(start), date);
        assert.equal(dayWindows(date, [{ day: 1, start: '17:30', end: '18:30' }])[0].start.getTime(), start.getTime());
    }
    assert.equal(localInstant('2026-12-07', '17:30').toISOString(), '2026-12-07T15:30:00.000Z');
    assert.equal(localInstant('2027-06-07', '17:30').toISOString(), '2027-06-07T14:30:00.000Z');
});

test('capacity counts the owner and accepted seats while academic requirements are mandatory', () => {
    const project = { maxTeamSize: 3, roles: [{ _id: 'r', title: 'Developer', openings: 3 }] };
    assert.equal(recruitment(project, [{ roleId: null }, { roleId: 'r' }]).roles[0].remaining, 1);
    assert.deepEqual(academicGaps({ majors: ['CS'], minimumSemester: 6, completedCourses: ['CS501'] },
        { major: 'DMET', currentSemester: 5, completedCourses: [] }),
    ['Eligible major', 'Minimum semester', 'Required completed coursework']);
});

test('strict input schemas reject supplied ownership, scores and invalid windows', () => {
    assert.equal(projectSchema.safeParse({ ownerStudentId: '1'.repeat(24) }).success, false);
    assert.equal(meetingSchema.safeParse({ title: 'Review', start: '2026-12-07T10:00', end: '2026-12-07T11:00' }).success, false);
    const profile = { skills: [], experience: '', interests: [], preferredRoles: [], discoverable: false, recruiting: false, availability: [] };
    assert.equal(profileSchema.safeParse(profile).success, true);
    assert.equal(profileSchema.safeParse({ ...profile, score: 100 }).success, false);
    assert.equal(profileSchema.safeParse({ ...profile, availability: [{ day: 1, start: '12:00', end: '10:00' }] }).success, false);
});
