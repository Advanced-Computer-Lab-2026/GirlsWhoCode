import test from 'node:test';
import assert from 'node:assert/strict';
import PDFDocument from 'pdfkit';
import { studentSchedulePdf } from '../src/services/studentSchedulePdf.js';

test('schedule PDF preserves raw days and labels day 1 Monday, day 5 Friday, days off Saturday/Sunday',async t=>{
  const lines=[],original=PDFDocument.prototype.text;
  t.mock.method(PDFDocument.prototype,'text',function(text,...args){lines.push(String(text));return original.call(this,text,...args);});
  const schedule={studentNumber:'TEST',academicYear:'2026/2027',season:'WINTER',state:'DRAFT',daysOff:[6,7],courses:[{
    courseCode:'TEST101',courseName:'Test course',slots:[{day:1,startMinute:480,endMinute:600,type:'LECTURE',groupNumber:30,room:'Room A'},
      {day:5,startMinute:720,endMinute:840,type:'LAB',groupNumber:10,room:'Room B'}]}]};
  const before=structuredClone(schedule),pdf=await studentSchedulePdf(schedule);
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');assert.ok(lines.includes('Saturday, Sunday'));
  assert.ok(lines.some(line=>line.startsWith('Monday, 08:00–10:00')));assert.ok(lines.some(line=>line.startsWith('Friday, 12:00–14:00')));
  assert.deepEqual(schedule,before);
});
