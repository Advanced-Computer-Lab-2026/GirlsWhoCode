import assert from 'node:assert/strict';
import test from 'node:test';
import {
    WEIGHTS, academicGaps, academicRelevance, recruitmentState, roleFactor, skillFactor, commonFree, dayWindows, localDate, localInstant, matchFactor, ranked, rankScore, recruitment,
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

test('matching canonicalizes explicit skill aliases without merging distinct technologies', () => {
    assert.deepEqual(skillFactor([' JS ', 'JavaScript', 'TypeScript', 'React Native', 'Java', 'C', 'C++', 'C#', 'SQL'],
        ['javascript', 'JS', ' TS ', 'React', 'C++', 'NoSQL']), {
        value: 3 / 8, matched: [' JS ', 'TypeScript', 'C++'], missing: ['React Native', 'Java', 'C', 'C#', 'SQL'],
    });
    assert.equal(skillFactor(['Custom  Skill'], ['custom skill']).value, 1);
    assert.equal(skillFactor([], ['JS']).value, null);
    assert.equal(skillFactor(['JS'], []).value, 0);
});

test('role matching gives credit only to exact aliases and explicit related pairs', () => {
    assert.deepEqual(roleFactor('UI/UX Designer', [' UI/UX DESIGN ']), { value: 1, matched: ['UI/UX Designer'], missing: [] });
    assert.equal(roleFactor('Frontend Developer', ['Web Development']).value, 0.5);
    assert.equal(roleFactor('AI Developer', ['Artificial Intelligence']).value, 0.5);
    assert.equal(roleFactor('Backend Developer', ['Web Development']).value, 0);
    assert.equal(roleFactor('Frontend Developer', []).value, 0);
});

test('academic relevance uses completed course codes and keeps mandatory requirements separate', () => {
    assert.equal(academicRelevance([], ['CSEN603'], ['React']), 1);
    assert.equal(academicRelevance([], ['CSEN603', 'CSEN603'], ['React']), 1);
    assert.equal(academicRelevance([], ['CSEN603'], ['Robotics']), null);
    assert.equal(academicRelevance([], ['UNKNOWN'], ['React']), 0);
    assert.equal(academicRelevance(['CS501'], ['CSEN603'], ['React']), 0);
    assert.equal(academicRelevance(['CS501'], ['cs501'], []), 1);
    assert.deepEqual(academicGaps({ majors: [], minimumSemester: 5, completedCourses: [] },
        { completedCourses: [] }), ['Minimum semester']);
});

test('recruitment distinguishes deadline equality, full teams and open projects without vacant roles', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const project = { maxTeamSize: 3, roles: [{ _id: 'r', openings: 1 }], recruitmentStatus: 'OPEN', deadline: new Date(+now + 1) };
    const owner = { roleId: null };
    const member = { roleId: 'r' };
    assert.equal(recruitmentState(project, recruitment(project, [owner]), now), 'OPEN');
    assert.equal(recruitmentState(project, recruitment(project, [owner, member]), now), 'NO_VACANCIES');
    assert.equal(recruitmentState(project, recruitment(project, [owner, member, owner]), now), 'FULL');
    assert.equal(recruitmentState({ ...project, deadline: now }, recruitment(project, [owner]), now), 'EXPIRED');
    assert.equal(recruitmentState({ ...project, recruitmentStatus: 'CLOSED' }, recruitment(project, [owner]), now), 'CLOSED');
});

test('Cairo spring gap never grants declared time and autumn repeated class time is blocked conservatively', () => {
    assert.equal(localInstant('2026-04-24', '00:30'), null);
    assert.equal(localInstant('2026-04-24', '01:30').toISOString(), '2026-04-23T22:30:00.000Z');
    const friday = [{ day: 5, start: '00:30', end: '02:00' }];
    assert.deepEqual(dayWindows('2026-04-24', friday), []);
    assert.equal(dayWindows('2026-04-24', friday, true).length, 1);
    const thursday = [{ day: 4, start: '23:10', end: '23:40' }];
    assert.deepEqual(dayWindows('2026-10-29', thursday), []);
    const [busy] = dayWindows('2026-10-29', thursday, true);
    assert.equal((busy.end - busy.start) / 60000, 90);
});
