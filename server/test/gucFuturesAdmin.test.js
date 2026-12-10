import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  updateFuturePathway,
  updateFutureOpportunity,
  deleteFutureOpportunity,
  createFutureCompetency,
  updateFutureCompetency,
  reverifyFutureOpportunity,
  updateFutureResourceStatus,
  getPrivacySafeFutureInsights,
} from '../src/services/gucFuturesService.js';
import {
  createFutureOpportunitySchema,
  reverifyFutureOpportunitySchema,
} from '../src/validation/gucFuturesSchemas.js';
import { FuturePathway } from '../src/models/FuturePathway.js';
import { FutureOpportunity } from '../src/models/FutureOpportunity.js';
import { FutureCompetency } from '../src/models/FutureCompetency.js';
import { StudentFutureProfile } from '../src/models/StudentFutureProfile.js';
import { StudentOpportunityTracker } from '../src/models/StudentOpportunityTracker.js';
import { Student } from '../src/models/Student.js';
import { Notification } from '../src/models/Notification.js';

const id = (digit) => String(digit).repeat(24);

test('Req 199 & 214: updateFuturePathway preserves existing retired competencies and rejects newly added retired keys', async (t) => {
  t.after(() => mock.restoreAll());
  const pathwayId = id(1);
  const originalPublishedAt = new Date('2026-10-01T10:00:00Z');

  mock.method(FuturePathway, 'findById', () => ({
    lean: async () => ({
      _id: pathwayId,
      title: 'Research Track',
      summary: 'Original summary text.',
      category: 'RESEARCH',
      competencyKeys: ['LEGACY_SKILL'],
      status: 'PUBLISHED',
      publishedAt: originalPublishedAt,
    }),
  }));

  mock.method(FutureCompetency, 'find', () => ({
    select: () => ({ lean: async () => [{ key: 'ACTIVE_SKILL' }] }),
  }));

  let capturedSet = null;
  mock.method(FuturePathway, 'findByIdAndUpdate', (_id, update) => {
    capturedSet = update.$set;
    return {
      lean: async () => ({
        _id: pathwayId,
        title: update.$set.title,
        summary: 'Original summary text.',
        category: 'RESEARCH',
        competencyKeys: update.$set.competencyKeys,
        suggestedExperiences: [],
        futureRoutes: [],
        status: 'PUBLISHED',
        publishedAt: originalPublishedAt,
        updatedAt: new Date(),
      }),
    };
  });

  const updated = await updateFuturePathway({
    resourceId: pathwayId,
    input: { title: 'Research Track Updated', competencyKeys: ['LEGACY_SKILL', 'ACTIVE_SKILL'], status: 'PUBLISHED' },
  });
  assert.deepEqual(updated.competencyKeys, ['LEGACY_SKILL', 'ACTIVE_SKILL']);
  assert.equal(capturedSet.publishedAt, undefined, 'publishedAt must not be overwritten on routine edit');

  await assert.rejects(
    () => updateFuturePathway({
      resourceId: pathwayId,
      input: { competencyKeys: ['LEGACY_SKILL', 'NEW_RETIRED_KEY'] },
    }),
    (err) => err.code === 'FUTURE_COMPETENCY_NOT_FOUND',
  );
});

test('Req 200: schema rejects non-http(s) sourceUrl, expiresAt before deadline, and invalid schedule times', () => {
  const base = {
    params: {},
    query: {},
    body: {
      title: 'Berlin Systems Internship',
      summary: 'Verified summer internship in Berlin with faculty oversight.',
      type: 'INTERNSHIP',
      gucRelationship: 'GUC_PARTNER',
      sourceUrl: 'javascript:alert(1)',
      country: 'Germany',
      eligibilityRules: {},
    },
  };

  assert.equal(createFutureOpportunitySchema.safeParse(base).success, false);

  const badDates = {
    ...base,
    body: {
      ...base.body,
      sourceUrl: 'https://example.org/internship',
      applicationDeadline: '2027-06-15',
      expiresAt: '2027-06-01',
    },
  };
  assert.equal(createFutureOpportunitySchema.safeParse(badDates).success, false);

  const badTimes = {
    ...base,
    body: {
      ...base.body,
      sourceUrl: 'https://example.org/internship',
      scheduleStartTime: '14:00',
      scheduleEndTime: '10:00',
    },
  };
  assert.equal(createFutureOpportunitySchema.safeParse(badTimes).success, false);

  const valid = {
    ...base,
    body: {
      ...base.body,
      sourceUrl: 'https://example.org/internship',
      applicationDeadline: '2027-06-01',
      expiresAt: '2027-06-15',
      scheduleDays: [2, 4],
      scheduleStartTime: '10:00',
      scheduleEndTime: '14:00',
    },
  };
  assert.equal(createFutureOpportunitySchema.safeParse(valid).success, true);

  const badReverifyDates = reverifyFutureOpportunitySchema.safeParse({
    params: { resourceId: id(1) },
    query: {},
    body: { applicationDeadline: '2027-08-10', expiresAt: '2027-08-01' },
  });
  assert.equal(badReverifyDates.success, false);
});

test('Req 200: routine edit of PUBLISHED opportunity does not silently re-verify unless reverify=true', async (t) => {
  t.after(() => mock.restoreAll());
  const oppId = id(2);
  const adminId = id(9);
  const oldVerifiedAt = new Date('2026-09-01T10:00:00Z');

  mock.method(FutureOpportunity, 'findById', () => ({
    lean: async () => ({
      _id: oppId,
      title: 'Cairo Embedded Lab',
      status: 'PUBLISHED',
      publishedAt: oldVerifiedAt,
      lastVerifiedAt: oldVerifiedAt,
      eligibilityRules: { requiredCompetencyKeys: [] },
      pathwayIds: [],
    }),
  }));

  let capturedUpdate = null;
  mock.method(FutureOpportunity, 'findByIdAndUpdate', (_id, update) => {
    capturedUpdate = update.$set;
    return {
      lean: async () => ({
        _id: oppId,
        title: update.$set.title ?? 'Cairo Embedded Lab',
        status: 'PUBLISHED',
        expiresAt: null,
        lastVerifiedAt: update.$set.lastVerifiedAt ?? oldVerifiedAt,
      }),
    };
  });

  await updateFutureOpportunity({
    resourceId: oppId,
    input: { title: 'Cairo Embedded Lab v2', status: 'PUBLISHED' },
    userId: adminId,
  });
  assert.equal(capturedUpdate.lastVerifiedAt, undefined, 'Routine edit must not forge verification timestamp');

  await updateFutureOpportunity({
    resourceId: oppId,
    input: { title: 'Cairo Embedded Lab v2', status: 'PUBLISHED', reverify: true },
    userId: adminId,
  });
  assert.ok(capturedUpdate.lastVerifiedAt instanceof Date);
  assert.equal(capturedUpdate.lastVerifiedByUserId, adminId);
});

test('Req 214: createFutureCompetency rejects duplicate/retired keys with FUTURE_COMPETENCY_EXISTS and updateFutureCompetency retires/reactivates cleanly', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(FutureCompetency, 'findOne', () => ({
    select: () => ({ lean: async () => ({ key: 'DATA_ANALYSIS', retiredAt: new Date() }) }),
    lean: async () => ({ key: 'DATA_ANALYSIS', label: 'Data Analysis', description: 'Quantitative analysis', category: 'Technical', retiredAt: null }),
  }));

  await assert.rejects(
    () => createFutureCompetency({ key: 'data_analysis', label: 'Data Analysis', description: 'Duplicate attempt', category: 'Technical' }),
    (err) => err.code === 'FUTURE_COMPETENCY_EXISTS',
  );

  let updatedFields = null;
  mock.method(FutureCompetency, 'findOneAndUpdate', (_filter, update) => {
    updatedFields = update.$set;
    return {
      lean: async () => ({
        key: 'DATA_ANALYSIS',
        ...update.$set,
      }),
    };
  });

  const retired = await updateFutureCompetency({
    key: 'DATA_ANALYSIS',
    input: { label: 'Data Analysis', description: 'Quantitative analysis', category: 'Technical', retired: true },
  });
  assert.ok(retired.retiredAt instanceof Date);

  const reactivated = await updateFutureCompetency({
    key: 'DATA_ANALYSIS',
    input: { label: 'Data Analysis', description: 'Quantitative analysis', category: 'Technical', retired: false },
  });
  assert.equal(reactivated.retiredAt, null);
  assert.equal(updatedFields.retiredAt, null);
});

test('Req 216: reverifyFutureOpportunity requires future expiry date when expired and updates verification metadata', async (t) => {
  t.after(() => mock.restoreAll());
  const oppId = id(3);
  const adminId = id(8);

  mock.method(FutureOpportunity, 'findOne', () => ({
    lean: async () => ({
      _id: oppId,
      title: 'DAAD Exchange',
      status: 'PUBLISHED',
      expiresAt: new Date('2026-01-01T00:00:00Z'),
      applicationDeadline: new Date('2025-12-15T00:00:00Z'),
      publishedAt: new Date('2025-10-01T00:00:00Z'),
    }),
  }));

  await assert.rejects(
    () => reverifyFutureOpportunity({ resourceId: oppId, userId: adminId }),
    (err) => err.code === 'FUTURE_OPPORTUNITY_EXPIRED',
  );

  await assert.rejects(
    () => reverifyFutureOpportunity({ resourceId: oppId, userId: adminId, expiresAt: new Date('2026-02-01T00:00:00Z') }),
    (err) => err.code === 'FUTURE_OPPORTUNITY_EXPIRED',
  );

  const futureDate = new Date('2027-06-30T00:00:00Z');
  mock.method(FutureOpportunity, 'findByIdAndUpdate', (_id, update) => ({
    lean: async () => ({
      _id: oppId,
      ...update.$set,
    }),
  }));

  const verified = await reverifyFutureOpportunity({ resourceId: oppId, userId: adminId, expiresAt: futureDate });
  assert.equal(verified.status, 'PUBLISHED');
  assert.deepEqual(verified.expiresAt, futureDate);
  assert.ok(verified.lastVerifiedAt instanceof Date);
});

test('Req 216 & 217: archiving and removing opportunities immediately notify affected students', async (t) => {
  t.after(() => mock.restoreAll());
  const oppId = id(4);
  const studentA = id(5);
  const userA = id(6);
  const trackerId = id(7);

  mock.method(FutureOpportunity, 'findById', () => ({
    lean: async () => ({ _id: oppId, title: 'Munich Research Lab', status: 'PUBLISHED', expiresAt: null }),
  }));
  mock.method(FutureOpportunity, 'findByIdAndUpdate', () => ({
    lean: async () => ({ _id: oppId, title: 'Munich Research Lab', status: 'ARCHIVED', expiresAt: null }),
  }));
  mock.method(FutureOpportunity, 'findByIdAndDelete', () => ({
    lean: async () => ({ _id: oppId, title: 'Munich Research Lab' }),
  }));
  mock.method(StudentOpportunityTracker, 'find', () => ({
    lean: async () => [{ _id: trackerId, studentId: studentA, opportunityId: oppId, status: 'INTERESTED' }],
  }));
  mock.method(StudentOpportunityTracker, 'updateOne', async () => ({ modifiedCount: 1 }));
  mock.method(StudentOpportunityTracker, 'deleteMany', async () => ({ deletedCount: 1 }));
  mock.method(Student, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: studentA, userId: userA }] }),
  }));

  const notices = [];
  mock.method(Notification, 'create', async (doc) => {
    notices.push(doc);
    return doc;
  });

  await updateFutureResourceStatus({ kind: 'opportunity', resourceId: oppId, status: 'ARCHIVED', userId: id(9) });
  assert.equal(notices.length, 1);
  assert.match(notices[0].message, /archived/i);

  await deleteFutureOpportunity({ resourceId: oppId });
  assert.equal(notices.length, 2);
  assert.match(notices[1].message, /removed/i);
});

test('Req 213: getPrivacySafeFutureInsights strictly suppresses counts under 5', async (t) => {
  t.after(() => mock.restoreAll());
  const pOk = id(1), pLow = id(2);
  mock.method(StudentFutureProfile, 'aggregate', async () => [
    { _id: pOk, studentCount: 6 },
    { _id: pLow, studentCount: 4 },
  ]);
  mock.method(StudentOpportunityTracker, 'aggregate', async () => []);
  mock.method(FuturePathway, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: pOk, title: 'Engineering Management', category: 'CAREER' }] }),
  }));
  mock.method(FutureOpportunity, 'find', () => ({
    select: () => ({ lean: async () => [] }),
  }));

  const result = await getPrivacySafeFutureInsights();
  assert.equal(result.minimumDistinctStudents, 5);
  assert.equal(result.pathways.length, 1);
  assert.equal(result.pathways[0].studentCount, 6);
});
