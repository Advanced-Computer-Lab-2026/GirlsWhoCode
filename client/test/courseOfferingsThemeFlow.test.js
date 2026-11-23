import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const css = read('features/course-offerings/course-offerings.css');
const main = read('pages/CourseOfferingsPage.jsx');
const create = read('features/course-offerings/CreateCourseOfferingForm.jsx');
const update = read('features/course-offerings/OfferingUpdateForm.jsx');
const duplicate = read('pages/DuplicateCourseOfferingsPage.jsx');

test('Course Offerings CSS uses only central index.css palette tokens', () => {
  const index = read('index.css');
  const variables = [...css.matchAll(/var\((--[\w-]+)/g)].map(match => match[1]);
  for (const name of variables) assert.ok(index.includes(`${name}:`), `${name} missing from index.css`);
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\brgba?\(|\bhsla?\(/i);
  assert.doesNotMatch(css, /--(?:primary|background|foreground|card)\s*:/);
});

test('requirements 22–27 retain their user actions and API entry points', () => {
  assert.match(main, /CourseOfferingsList/);
  assert.match(main, /CourseOfferingDetails/);
  assert.match(main, /OfferingDeleteActions/);
  assert.match(main, /OfferingUpdateForm/);
  assert.match(create, /createOffering\(/);
  assert.match(update, /updateOffering\(/);
  assert.match(update, /updateSlot\(/);
  assert.match(duplicate, /previewOfferingDuplication\(/);
  assert.match(duplicate, /duplicateOfferings\(/);
});

test('All Offerings uses a selected-offering card without search or filters', () => {
  assert.match(main, /co-selected-card/);
  assert.match(main, /co-list-card/);
  assert.doesNotMatch(main, /Search courses|Status: All|Filter offerings|Search offerings/);
});

test('create and edit preserve separate server-owned slot mutation and one-card layouts', () => {
  assert.match(create, /co-form-card/);
  assert.match(create, /SlotFields/);
  assert.match(create, /EligibleGroupsFields/);
  assert.match(update, /co-form-card/);
  assert.match(update, /OfferingField/);
});

test('duplication reuses existing animated stepper and retains preview validation', () => {
  assert.match(duplicate, /components\/smoothui\/animated-stepper/);
  assert.match(duplicate, /Select Terms/);
  assert.match(duplicate, /Choose Offerings/);
  assert.match(duplicate, /Preview and Confirm/);
  assert.match(duplicate, /currentPreview/);
  assert.match(duplicate, /selected\.length <= 100/);
});


test('offering list defaults to Winter 2026/2027 and loads on term change without submit', () => {
  assert.match(main, /term\.academicYear === '2026\/2027' && term\.season === 'WINTER'/);
  assert.match(main, /onValueChange=\{handleTermChange\}/);
  assert.match(main, /listUrl\(value, 1\)/);
  assert.doesNotMatch(main, /View Offerings|onSubmit=\{submit\}/);
  assert.match(main, /\[pageSize, setPageSize\] = useState\(7\)/);
  assert.match(main, /ResizeObserver/);
});

test('offering list uses adaptive skeleton rows and keeps term picker inside All Offerings', () => {
  const table = read('features/course-offerings/CourseOfferingsList.jsx');
  assert.match(table, /length: pageSize/);
  assert.match(table, /co-list-skeleton/);
  assert.match(main, /co-summary-skeleton/);
  assert.ok(main.indexOf('className="co-list-card"') < main.indexOf('className="co-term-picker"'));
  assert.match(css, /co-list-pagination/);
});
