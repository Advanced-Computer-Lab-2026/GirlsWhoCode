import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeAvailableSlots } from '../src/services/advisingAvailableSlotsPolicy.js';

const slot = (overrides = {}) => ({
  _id: '507f1f77bcf86cd799439011', type: 'LAB', groupNumber: 2,
  day: 3, startTime: '10:00', endTime: '12:00', room: 'C7.201',
  maximumCapacity: 30, assignedStudentCount: 27, ...overrides,
});
test('shows exact remaining seats for partially filled slot', () => {
  const [result] = serializeAvailableSlots([slot()]);
  assert.equal(result.remainingCapacity, 3);
  assert.equal(result.isFull, false);
});
test('shows a full slot with zero remaining seats', () => {
  const [result] = serializeAvailableSlots([slot({ assignedStudentCount: 30 })]);
  assert.equal(result.remainingCapacity, 0);
  assert.equal(result.isFull, true);
});
test('empty slot has all seats free', () => {
  assert.equal(serializeAvailableSlots([slot({ assignedStudentCount: 0 })])[0].remainingCapacity, 30);
});
test('supports offering without any slots', () => {
  assert.deepEqual(serializeAvailableSlots([]), []);
});
test('lists lectures, tutorials and labs in a predictable order', () => {
  const result = serializeAvailableSlots([
    slot({ type: 'LAB' }), slot({ type: 'LECTURE', groupNumber: 1 }),
    slot({ type: 'TUTORIAL', groupNumber: 1 }),
  ]);
  assert.deepEqual(result.map(s => s.type), ['LECTURE', 'TUTORIAL', 'LAB']);
});
test('does not alter original database slot data', () => {
  const source = slot();
  serializeAvailableSlots([source]);
  assert.equal(source.assignedStudentCount, 27);
  assert.equal(source.remainingCapacity, undefined);
});
test('rejects overbooked slot data', () => {
  assert.throws(() => serializeAvailableSlots([slot({ assignedStudentCount: 31 })]));
});
test('rejects negative counts', () => {
  assert.throws(() => serializeAvailableSlots([slot({ assignedStudentCount: -1 })]));
});
test('rejects fractional seat counts', () => {
  assert.throws(() => serializeAvailableSlots([slot({ maximumCapacity: 30.5 })]));
});
