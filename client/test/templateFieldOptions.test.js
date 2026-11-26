import test from 'node:test';
import assert from 'node:assert/strict';
import { majorDisplayLabel, templateFieldOptions } from '../src/features/standard-schedule-templates/templateFieldOptions.js';

test('combines real options and retains an existing edited value', () => {
  const options = templateFieldOptions({ majors: [{ value: 'CS' }], semesters: [{ value: 7 }] },
    [{ eligibleGroups: [{ major: 'DMET', semester: 5 }], slots: [{ groupNumber: 30 }, { groupNumber: 2 }] }],
    [{ major: 'CS', semester: 7, studyGroupNumber: 10 }], { major: 'MET', semester: '9', studyGroupNumber: '42' });
  assert.deepEqual(options, { majors: ['CS', 'DMET', 'MET'], semesters: ['5', '7', '9'], groups: ['2', '10', '30', '42'] });
});
test('empty sources and invalid group numbers do not create fake options', () => {
  assert.deepEqual(templateFieldOptions({}, [{ slots: [{ groupNumber: 0 }, { groupNumber: -1 }] }], [], {}),
    { majors: [], semesters: [], groups: [] });
});

test('deduplicates major case variants and prefers conventional source spelling', () => {
  const options = templateFieldOptions({ majors: ['cs', 'Cs', 'CS', 'chemistry', 'Chemistry', 'met', 'MET'].map(value => ({ value })) }, [], [], {});
  assert.deepEqual(options.majors, ['Chemistry', 'CS', 'MET']);
});
test('preserves existing stored spelling while displaying a consistent label', () => {
  const options = templateFieldOptions({ majors: [{ value: 'CS' }, { value: 'chemistry' }] }, [], [], { major: 'Cs' });
  assert.deepEqual(options.majors, ['chemistry', 'Cs']);
  assert.deepEqual(options.majors.map(majorDisplayLabel), ['Chemistry', 'CS']);
});
