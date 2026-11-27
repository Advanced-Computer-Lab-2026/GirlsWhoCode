import test from 'node:test';
import assert from 'node:assert/strict';
import { probationWarningTerm } from '../src/services/probationWarningPolicy.js';
const terms = [
  { _id: 'a', academicYear: '2024/2025', season: 'SPRING', termEndDate: '2025-06-30' },
  { _id: 'summer', academicYear: '2024/2025', season: 'SUMMER', termEndDate: '2025-08-30' },
  { _id: 'b', academicYear: '2025/2026', season: 'WINTER', termEndDate: '2026-01-31' },
  { _id: 'c', academicYear: '2025/2026', season: 'SPRING', termEndDate: '2026-06-30' },
];
const now = new Date('2026-07-01');
const history = (...ids) => ids.map(academicTermId => ({ academicTermId, standing: 'probation', assessedAt: now }));
test('second consecutive regular semester triggers', () => assert.equal(probationWarningTerm(terms, history('b','c'), now), 'c'));
test('one semester does not trigger', () => assert.equal(probationWarningTerm(terms, history('c'), now), null));
test('missing semester breaks streak', () => assert.equal(probationWarningTerm(terms, history('a','c'), now), null));
test('third consecutive semester does not trigger', () => assert.equal(probationWarningTerm(terms, history('a','b','c'), now), null));
test('good standing breaks streak', () => assert.equal(probationWarningTerm(terms, [...history('b'), { academicTermId:'c', standing:'good_academic_standing', assessedAt:now }], now), null));
test('summer ignored and cross-year pair triggers', () => assert.equal(probationWarningTerm(terms.slice(0,3), history('a','b'), now), 'b'));
test('unfinished semester excluded', () => assert.equal(probationWarningTerm(terms, history('b','c'), new Date('2026-06-01')), null));
test('missing academic term cannot create consecutive pair', () => assert.equal(probationWarningTerm([terms[0],terms[3]], history('a','c'), now), null));
