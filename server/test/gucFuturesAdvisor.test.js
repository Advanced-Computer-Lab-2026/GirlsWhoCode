import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  listAdvisorSharedFutures,
  getAdvisorPathwayCourseRelevance,
} from '../src/services/gucFuturesService.js';
import { Student } from '../src/models/Student.js';
import { StudentFutureProfile } from '../src/models/StudentFutureProfile.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { User } from '../src/models/User.js';
import { FuturePathway } from '../src/models/FuturePathway.js';
import { FutureCompetency } from '../src/models/FutureCompetency.js';

const id = (digit) => String(digit).repeat(24);

test('Req 212: listAdvisorSharedFutures returns only explicitly shared published pathways and never leaks private preferences or grades', async (t) => {
  t.after(() => mock.restoreAll());
  const advisorId = id(1), studentId = id(2), userId = id(3), sharedPathwayId = id(4), privatePathwayId = id(5), termId = id(6);

  mock.method(Student, 'find', () => ({
    select: () => ({
      lean: async () => [{
        _id: studentId, userId, studentNumber: '52-1042', faculty: 'MET', major: 'CS', currentSemester: 7,
      }],
    }),
  }));
  mock.method(StudentFutureProfile, 'find', () => ({
    select: () => ({
      lean: async () => [{
        studentId,
        pathwaySharing: [
          { pathwayId: sharedPathwayId, sharedWithAdvisor: true, preparationGoal: 'Prepare for Germany MSc' },
          { pathwayId: privatePathwayId, sharedWithAdvisor: false, preparationGoal: 'Secret goal' },
        ],
        preferences: { industries: ['FinTech'], sustainableWeeklyHours: 12 },
      }],
    }),
  }));
  mock.method(AcademicTerm, 'find', () => ({
    sort: () => ({ select: () => ({ lean: async () => [{ _id: termId, academicYear: '2026/2027', season: 'SPRING' }] }) }),
  }));
  mock.method(User, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: userId, fullName: 'Nadia Hassan' }] }),
  }));
  mock.method(FuturePathway, 'find', () => ({
    select: () => ({
      lean: async () => [{
        _id: sharedPathwayId,
        title: 'AI & Data Career',
        summary: 'Data and ML engineering track.',
        category: 'CAREER',
        competencyKeys: ['DATA_ANALYSIS'],
        futureRoutes: ['ML Engineer'],
      }],
    }),
  }));
  mock.method(FutureCompetency, 'find', () => ({
    select: () => ({ lean: async () => [{ key: 'DATA_ANALYSIS', label: 'Data Analysis' }] }),
  }));

  const results = await listAdvisorSharedFutures(advisorId);
  assert.equal(results.length, 1);
  assert.equal(results[0].studentName, 'Nadia Hassan');
  assert.equal(results[0].faculty, 'MET');
  assert.equal(results[0].pathways.length, 1);
  assert.equal(results[0].pathways[0].title, 'AI & Data Career');
  assert.equal(results[0].pathways[0].preparationGoal, 'Prepare for Germany MSc');
  assert.equal(results[0].pathways[0].competencies[0].label, 'Data Analysis');
  assert.equal('preferences' in results[0], false);
  assert.equal('gpa' in results[0], false);
});

test('Req 212 & 219: getAdvisorPathwayCourseRelevance blocks unassigned students and revoked/unshared pathways', async (t) => {
  t.after(() => mock.restoreAll());
  const advisorId = id(1), studentId = id(2), pathwayId = id(3), termId = id(4);

  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => null }) }));
  await assert.rejects(
    () => getAdvisorPathwayCourseRelevance({ advisorUserId: advisorId, studentId, pathwayId, termId }),
    (err) => err.code === 'ADVISOR_STUDENT_NOT_FOUND',
  );

  mock.restoreAll();
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId }) }) }));
  mock.method(StudentFutureProfile, 'findOne', () => ({ lean: async () => null }));
  await assert.rejects(
    () => getAdvisorPathwayCourseRelevance({ advisorUserId: advisorId, studentId, pathwayId, termId }),
    (err) => err.code === 'PATHWAY_NOT_SHARED',
  );
});
