import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  listAdvisorSharedFutures,
  getAdvisorPathwayCourseRelevance,
  setPathwayAdvisorSharing,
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

test('Req 211 & 212: listAdvisorSharedFutures deduplicates duplicate StudentFutureProfile docs and setPathwayAdvisorSharing avoids duplicate upserts', async (t) => {
  t.after(() => mock.restoreAll());
  const advisorId = id(1), studentId = id(2), userId = id(3), pathwayId = id(4), termId = id(6);

  mock.method(Student, 'find', () => ({
    select: () => ({
      lean: async () => [{ _id: studentId, userId, studentNumber: '61-1945', faculty: 'MET', major: 'CS', currentSemester: 7 }],
    }),
  }));
  mock.method(StudentFutureProfile, 'find', () => ({
    select: () => ({
      lean: async () => [
        { studentId, updatedAt: new Date('2026-12-09T10:00:00Z'), pathwaySharing: [{ pathwayId, sharedWithAdvisor: true, preparationGoal: '' }] },
        { studentId, updatedAt: new Date('2026-12-09T10:05:00Z'), pathwaySharing: [{ pathwayId, sharedWithAdvisor: true, preparationGoal: 'AI internship' }] },
        { studentId, updatedAt: new Date('2026-12-09T10:10:00Z'), pathwaySharing: [{ pathwayId, sharedWithAdvisor: true, preparationGoal: '' }] },
      ],
    }),
  }));
  mock.method(AcademicTerm, 'find', () => ({
    sort: () => ({ select: () => ({ lean: async () => [{ _id: termId, academicYear: '2026/2027', season: 'WINTER' }] }) }),
  }));
  mock.method(User, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: userId, fullName: 'Yasmine Ahmed El Sayed' }] }),
  }));
  mock.method(FuturePathway, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: pathwayId, title: 'AI & Data Career', summary: 'AI track', category: 'CAREER', competencyKeys: [] }] }),
  }));

  const results = await listAdvisorSharedFutures(advisorId);
  assert.equal(results.length, 1, 'Duplicate profile docs for the same student must collapse into 1 student');
  assert.equal(results[0].pathways.length, 1);
  assert.equal(results[0].pathways[0].preparationGoal, 'AI internship');

  // Verify setPathwayAdvisorSharing does not run an upsert when existing entry matched
  mock.method(FuturePathway, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: pathwayId }) }) }));
  let upsertCalls = 0;
  mock.method(StudentFutureProfile, 'updateMany', async () => ({ matchedCount: 1, modifiedCount: 1 }));
  mock.method(StudentFutureProfile, 'findOneAndUpdate', async () => { upsertCalls += 1; return {}; });
  mock.method(StudentFutureProfile, 'findOne', () => ({ lean: async () => ({ savedPathwayIds: [], pathwaySharing: [{ pathwayId, sharedWithAdvisor: true, preparationGoal: 'Updated' }], preferences: {} }) }));

  await setPathwayAdvisorSharing({ studentId, pathwayId, sharedWithAdvisor: true, preparationGoal: 'Updated' });
  assert.equal(upsertCalls, 0, 'Must not upsert a new profile when updating an existing shared pathway');
});
