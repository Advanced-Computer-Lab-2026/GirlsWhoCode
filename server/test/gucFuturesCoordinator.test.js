import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  listCoordinatorCourseMappings,
  createCourseCompetencyMap,
  createMilestoneCompetencyMap,
  getAcademicEvidenceMap,
  getCoordinatorPathwayCourseRelevance,
} from '../src/services/gucFuturesService.js';
import { Course } from '../src/models/Course.js';
import { CourseCompetencyMap } from '../src/models/CourseCompetencyMap.js';
import { AcademicMilestoneCompetencyMap } from '../src/models/AcademicMilestoneCompetencyMap.js';
import { FutureCompetency } from '../src/models/FutureCompetency.js';
import { FuturePathway } from '../src/models/FuturePathway.js';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { GraduationPlan } from '../src/models/graduationPlan.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { StudentPersonalEvidence } from '../src/models/StudentPersonalEvidence.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';

const id = (digit) => String(digit).repeat(24);

test('Req 201: listCoordinatorCourseMappings attaches pathway usage and flags retired competencies on preserved mappings', async (t) => {
  t.after(() => mock.restoreAll());
  const courseId = id(1), mapActiveId = id(2), mapRetiredId = id(3), pathwayId = id(4);

  mock.method(Course, 'find', () => ({
    select: () => ({
      sort: () => ({
        lean: async () => [{
          _id: courseId, courseCode: 'CSEN915', name: 'Applied Data Science', courseType: 'ELECTIVE', creditHours: 4,
          curriculumPlacements: [{ faculty: 'MET', major: 'CS' }],
        }],
      }),
    }),
  }));
  mock.method(CourseCompetencyMap, 'find', () => ({
    populate: () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: mapActiveId, competencyKey: 'DATA_ANALYSIS',
            courseId: { _id: courseId, courseCode: 'CSEN915', name: 'Applied Data Science', courseType: 'ELECTIVE', creditHours: 4, curriculumPlacements: [{ faculty: 'MET' }] },
          },
          {
            _id: mapRetiredId, competencyKey: 'OLD_SKILL',
            courseId: { _id: courseId, courseCode: 'CSEN915', name: 'Applied Data Science', courseType: 'ELECTIVE', creditHours: 4, curriculumPlacements: [{ faculty: 'MET' }] },
          },
        ],
      }),
    }),
  }));
  mock.method(AcademicMilestoneCompetencyMap, 'find', () => ({
    sort: () => ({ lean: async () => [] }),
  }));
  mock.method(FutureCompetency, 'find', () => ({
    select: () => ({
      sort: () => ({
        lean: async () => [
          { key: 'DATA_ANALYSIS', label: 'Data Analysis', category: 'Technical', description: 'Quantitative modeling', retiredAt: null },
          { key: 'OLD_SKILL', label: 'Legacy Skill', category: 'Technical', description: 'Retired definition', retiredAt: new Date('2026-11-01') },
        ],
      }),
    }),
  }));
  mock.method(FuturePathway, 'find', () => ({
    select: () => ({
      sort: () => ({
        lean: async () => [
          { _id: pathwayId, title: 'AI & Data Career', category: 'CAREER', competencyKeys: ['DATA_ANALYSIS'] },
        ],
      }),
    }),
  }));

  const data = await listCoordinatorCourseMappings();
  assert.equal(data.competencies.length, 1, 'Only active competencies are selectable for new mappings');
  assert.equal(data.competencies[0].pathways[0].title, 'AI & Data Career');
  assert.equal(data.mappings.length, 2, 'Both active and historically retired mappings remain preserved');
  assert.equal(data.mappings[0].competencyRetired, false);
  assert.equal(data.mappings[1].competencyRetired, true);
  assert.equal(data.publishedPathwayCount, 1);
});

test('Req 201: createCourseCompetencyMap and createMilestoneCompetencyMap report created, reactivated, and alreadyActive outcomes', async (t) => {
  t.after(() => mock.restoreAll());
  const courseId = id(1), userId = id(9), mapId = id(5);

  mock.method(Course, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: courseId }) }) }));
  mock.method(FutureCompetency, 'find', () => ({ select: () => ({ lean: async () => [{ key: 'DATA_ANALYSIS' }] }) }));

  let existingCourseMap = null;
  mock.method(CourseCompetencyMap, 'findOne', () => ({ select: () => ({ lean: async () => existingCourseMap }) }));
  mock.method(CourseCompetencyMap, 'findOneAndUpdate', async () => ({ _id: mapId, competencyKey: 'DATA_ANALYSIS' }));

  const first = await createCourseCompetencyMap({ courseId, competencyKey: 'DATA_ANALYSIS', userId });
  assert.equal(first.outcome, 'created');

  existingCourseMap = { _id: mapId, retiredAt: new Date() };
  const second = await createCourseCompetencyMap({ courseId, competencyKey: 'DATA_ANALYSIS', userId });
  assert.equal(second.outcome, 'reactivated');

  existingCourseMap = { _id: mapId, retiredAt: null };
  const third = await createCourseCompetencyMap({ courseId, competencyKey: 'DATA_ANALYSIS', userId });
  assert.equal(third.outcome, 'alreadyActive');

  mock.method(AcademicMilestoneCompetencyMap, 'findOne', () => ({ select: () => ({ lean: async () => null }) }));
  mock.method(AcademicMilestoneCompetencyMap, 'findOneAndUpdate', () => ({
    lean: async () => ({ _id: id(6), milestoneType: 'BACHELOR_PROJECT', label: 'Senior Thesis', faculty: 'MET', competencyKey: 'DATA_ANALYSIS' }),
  }));
  const milestone = await createMilestoneCompetencyMap({
    milestoneType: 'BACHELOR_PROJECT', label: 'Senior Thesis', faculty: 'MET', competencyKey: 'DATA_ANALYSIS', userId,
  });
  assert.equal(milestone.outcome, 'created');
  assert.equal(milestone.faculty, 'MET');
});

test('Req 201: faculty-specific milestone does not leak to a student with missing faculty while ALL-faculty milestone still applies', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(Student, 'findById', () => ({
    select: () => ({ lean: async () => ({ faculty: null, currentSemester: 8, academicStanding: 'good_academic_standing', courseRecords: [] }) }),
  }));
  mock.method(Schedule, 'find', () => ({ populate: () => ({ lean: async () => [] }) }));
  mock.method(GraduationPlan, 'findOne', () => ({ select: () => ({ lean: async () => null }) }));
  mock.method(ExitExamRequest, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: id(8) }) }) }));
  mock.method(Course, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  mock.method(CourseCompetencyMap, 'find', () => ({ lean: async () => [] }));
  mock.method(StudentPersonalEvidence, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  mock.method(AcademicMilestoneCompetencyMap, 'find', () => ({
    lean: async () => [
      { milestoneType: 'EXIT_EXAM_APPROVED', faculty: 'MET', label: 'MET Exit Exam', competencyKey: 'MET_ONLY_SKILL' },
      { milestoneType: 'EXIT_EXAM_APPROVED', faculty: 'ALL', label: 'University Exit Exam', competencyKey: 'UNIVERSAL_SKILL' },
    ],
  }));

  const evidence = await getAcademicEvidenceMap(id(7));
  const keys = evidence.map((e) => e.competencyKey);
  assert.deepEqual(keys, ['UNIVERSAL_SKILL']);
});

test('Req 219: getCoordinatorPathwayCourseRelevance reports totalEligibleElectives and covered vs uncovered skills', async (t) => {
  t.after(() => mock.restoreAll());
  const studentId = id(2), pathwayId = id(3), termId = id(4), elec1 = id(5), elec2 = id(6);

  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId }) }) }));
  mock.method(FuturePathway, 'findOne', () => ({
    select: () => ({ lean: async () => ({ _id: pathwayId, title: 'AI Track', competencyKeys: ['DATA_ANALYSIS', 'ML_OPS'] }) }),
  }));
  mock.method(AcademicTerm, 'findById', () => ({
    select: () => ({
      session: () => ({ lean: async () => ({ _id: termId, academicYear: '2026/2027', season: 'SPRING' }) }),
      lean: async () => ({ _id: termId, academicYear: '2026/2027', season: 'SPRING' }),
    }),
  }));
  mock.method(Student, 'findById', () => ({
    select: () => ({
      session: () => ({ lean: async () => ({ _id: studentId, studentType: 'ADVISING', faculty: 'MET', major: 'CS', currentSemester: 7, courseRecords: [] }) }),
    }),
  }));
  mock.method(Schedule, 'findOne', () => ({ select: () => ({ session: () => ({ lean: async () => null }) }) }));
  mock.method(MandatoryCourseRemovalRequest, 'find', () => ({ select: () => ({ session: () => ({ lean: async () => [] }) }) }));
  mock.method(Course, 'find', () => ({ select: () => ({ session: () => ({ lean: async () => [] }) }) }));
  mock.method(CourseOffering, 'find', () => ({
    select: () => ({
      populate: () => ({
        session: () => ({
          lean: async () => [
            {
              _id: id(8), academicTermId: termId, isPublished: true, eligibleGroups: [],
              courseId: { _id: elec1, courseCode: 'CSEN915', name: 'Data Science', creditHours: 4, courseType: 'ELECTIVE', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }], prerequisites: [], offeringSeasons: ['SPRING'] },
            },
            {
              _id: id(9), academicTermId: termId, isPublished: true, eligibleGroups: [],
              courseId: { _id: elec2, courseCode: 'CSEN920', name: 'Computer Graphics', creditHours: 4, courseType: 'ELECTIVE', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }], prerequisites: [], offeringSeasons: ['SPRING'] },
            },
          ],
        }),
      }),
    }),
  }));
  mock.method(CourseCompetencyMap, 'find', () => ({
    lean: async () => [{ courseId: elec1, competencyKey: 'DATA_ANALYSIS' }],
  }));

  const guidance = await getCoordinatorPathwayCourseRelevance({ studentId, pathwayId, termId });
  assert.equal(guidance.totalEligibleElectives, 2);
  assert.equal(guidance.courses.length, 1);
  assert.deepEqual(guidance.coveredCompetencyKeys, ['DATA_ANALYSIS']);
  assert.deepEqual(guidance.uncoveredCompetencyKeys, ['ML_OPS']);
});
