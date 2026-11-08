import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleActivityHistoryCsv } from './exportScheduleActivityHistory.js';

test('Req 126 exports the supplied rows, escapes quoted notes and protects against spreadsheet formulas', () => {
  const csv = scheduleActivityHistoryCsv([{
    studentNumber: '64-10005',
    studentId: 'record',
    action: 'REOPENED',
    scheduleVersion: 1,
    staffName: 'Staff Member',
    staffEmail: 'staff@guc.edu.eg',
    staffRole: 'COORDINATOR',
    occurredAt: '2026-01-02T10:00:00Z',
    reopeningReason: '=HYPERLINK("example","unsafe")',
  }]);
  assert.equal(csv.trimEnd().split('\r\n').length, 2);
  assert.match(csv, /"64-10005","record","Reopened","1"/);
  assert.match(csv, /"Coordinator","02\/01\/2026, 12:00:00"/);
  assert.match(csv, /"'=HYPERLINK\(""example"",""unsafe""\)"/);
});
