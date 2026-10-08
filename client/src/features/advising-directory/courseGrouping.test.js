import test from 'node:test';
import assert from 'node:assert/strict';
import { groupRemainingCourses } from './courseGrouping.js';

test('elective choices remain separate from non-electives with details and ordering preserved', () => {
    const core = { courseCode: 'CORE1', courseType: 'CORE', creditHours: 4 };
    const elective = { courseCode: 'OPTION1', courseType: 'ELECTIVE', prerequisites: ['CORE1'], offeringSeasons: ['WINTER'] };
    const huma = { courseCode: 'HUMA1', courseType: 'HUMA' };
    const input = [core, elective, huma];
    assert.deepEqual(groupRemainingCourses(input), { nonElectives: [core, huma], electives: [elective] });
    assert.deepEqual(input, [core, elective, huma]);
});

test('empty and elective-only lists do not invent mandatory courses or elective quotas', () => {
    assert.deepEqual(groupRemainingCourses(), { nonElectives: [], electives: [] });
    const choice = { courseCode: 'OPTION1', courseType: 'ELECTIVE' };
    assert.deepEqual(groupRemainingCourses([choice]), { nonElectives: [], electives: [choice] });
});
