import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { createCommunityModeration, createCommunityService, validateAcademicYear } from '../src/features/mochi-world/library/community.js';
import {
    CommunityBookmark, CommunityOutput, CommunityReport, CommunityResource, CommunityVote,
} from '../src/features/mochi-world/library/communityModels.js';
import { StudyGeneration } from '../src/features/mochi-world/library/models.js';
import { createLibraryService } from '../src/features/mochi-world/library/service.js';
import { createFakeAcademic } from './helpers/mochiWorldMemoryStore.js';

// Community library against a disposable loopback MongoDB only (real unique
// indexes decide duplicate votes and reports). Skipped by default.
const uri = process.env.MOCHI_WORLD_TEST_MONGO_URI ?? '';
const loopback = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(uri);
const skip = !loopback && 'set MOCHI_WORLD_TEST_MONGO_URI to a disposable loopback MongoDB';

async function withDisposableDatabase(t, prefix) {
    const dbName = `${prefix}_${randomUUID().replaceAll('-', '')}`;
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 3000 });
    assert.equal(mongoose.connection.name, dbName);
    t.after(async () => {
        await Promise.all(Object.values(mongoose.models).map(model => model.init().catch(() => {})));
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
}

const student = n => ({ id: `10000000000000000000000${n}`, studentId: `20000000000000000000000${n}`, actor: 'normal_student' });
const [A, B, C] = [student(1), student(2), student(3)];
const COORDINATOR = { id: '300000000000000000000001', studentId: null, actor: 'coordinator' };
const COURSES = [
    { _id: '400000000000000000000001', courseCode: 'CSEN 602', name: 'Operating Systems' },
    { _id: '400000000000000000000002', courseCode: 'MATH 203', name: 'Linear Algebra' },
];
const catalogue = { list: async () => COURSES, get: async id => COURSES.find(c => c._id === String(id)) ?? null };
const TEXT = 'Deadlock requires mutual exclusion, hold and wait, no preemption and circular wait. '.repeat(4);
const SUMMARY = JSON.stringify({ insufficientMaterial: false, overview: 'Deadlock conditions.',
    keyPoints: [{ point: 'Four conditions are required.', sourceQuote: 'mutual exclusion, hold and wait' }] });

async function setup(t) {
    await withDisposableDatabase(t, 'mochi_world_community');
    await Promise.all([CommunityResource, CommunityVote, CommunityBookmark, CommunityReport, CommunityOutput].map(m => m.init()));
    let community;
    const library = createLibraryService({ academic: createFakeAcademic({ courses: [] }),
        providerFactory: () => ({ complete: async () => ({ content: SUMMARY, model: 'fake' }) }),
        onMaterialDeleted: (studentId, materialId) => community.materialDeleted(studentId, materialId) });
    community = createCommunityService({ library, catalogue });
    return { library, community, moderation: createCommunityModeration() };
}
const share = (materialId, extra = {}) => ({ materialId, courseId: COURSES[0]._id, academicYear: '2023/2024', season: 'WINTER',
    materialType: 'LECTURE_NOTES', title: 'Deadlock notes', description: 'Week 5 notes', permissionBasis: 'OWN_WORK', ...extra });

test('community: private by default, explicit sharing, previews and access control', { skip }, async t => {
    const { library, community } = await setup(t);
    const material = await library.create(A, { title: 'Private deadlock notes', sourceType: 'PASTE', text: TEXT });

    // Nothing is shared until the student contributes explicitly.
    assert.equal((await community.browse(B, {})).total, 0);
    await assert.rejects(library.get(B, material.id), { code: 'MOCHI_WORLD_NOT_FOUND' });

    // Only your own material can be shared, to a catalogue course, with a valid past year.
    await assert.rejects(community.contribute(B, share(material.id)), { code: 'MOCHI_WORLD_NOT_FOUND' });
    await assert.rejects(community.contribute(A, share(material.id, { courseId: '400000000000000000000099' })), { code: 'MOCHI_WORLD_COURSE_NOT_FOUND' });
    await assert.rejects(community.contribute(A, share(material.id, { academicYear: '2023/2025' })), { code: 'MOCHI_WORLD_INVALID_ACADEMIC_YEAR' });
    assert.throws(() => validateAcademicYear('2099/2100', new Date('2026-12-09')), { code: 'MOCHI_WORLD_INVALID_ACADEMIC_YEAR' });

    const shared = await community.contribute(A, share(material.id));
    assert.equal(shared.origin, 'STUDENT_CONTRIBUTION');
    assert.equal(shared.mine, true);
    await assert.rejects(community.contribute(A, share(material.id)), { code: 'MOCHI_WORLD_ALREADY_SHARED' });

    // Others can preview the text but never see who contributed it or the private outputs.
    const seen = await community.get(B, shared.id);
    assert.equal(seen.text, TEXT.trim());
    assert.equal(seen.mine, false);
    for (const field of ['contributorId', 'materialId', 'status', 'permissionBasis']) assert.equal(seen[field], undefined, field);
    assert.equal(JSON.stringify(seen).includes(A.studentId), false);
    // Sharing does not open the private library entry.
    await assert.rejects(library.get(B, material.id), { code: 'MOCHI_WORLD_NOT_FOUND' });

    // Only the contributor can edit or withdraw.
    await assert.rejects(community.update(B, shared.id, { title: 'Hijacked' }), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    await assert.rejects(community.withdraw(B, shared.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    const edited = await community.update(A, shared.id, { title: 'Deadlock (edited)', courseId: COURSES[1]._id, season: 'SPRING' });
    assert.deepEqual([edited.title, edited.course.code, edited.season], ['Deadlock (edited)', 'MATH 203', 'SPRING']);

    await community.withdraw(A, shared.id);
    await assert.rejects(community.get(B, shared.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    assert.equal((await community.browse(B, {})).total, 0);
    // The private material is untouched and can be shared again.
    assert.equal((await library.get(A, material.id)).sourceText, TEXT.trim());
    assert.ok(await community.contribute(A, share(material.id)));

    // Deleting the private material withdraws its contribution.
    const again = (await community.mine(A))[0];
    await library.remove(A, material.id);
    await assert.rejects(community.get(B, again.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    assert.equal((await CommunityResource.findById(again.id).lean()).status, 'WITHDRAWN');
});

test('community: cross-generation discovery, search and filters', { skip }, async t => {
    const { library, community } = await setup(t);
    const add = async (who, title, extra) => community.contribute(who, share((await library.create(who, { title, sourceType: 'PASTE', text: TEXT })).id, { title, ...extra }));
    await add(A, 'Scheduling cheat sheet', { academicYear: '2019/2020', season: 'WINTER', materialType: 'REVISION_SHEET' });
    await add(B, 'Paging worked examples', { academicYear: '2022/2023', season: 'SPRING', materialType: 'WORKED_EXAMPLES' });
    await add(C, 'Eigenvalues summary', { courseId: COURSES[1]._id, academicYear: '2024/2025', materialType: 'SUMMARY' });

    // Organised by catalogue course: a student today finds a 2019 resource for the same course.
    const os = await community.browse(C, { courseId: COURSES[0]._id });
    assert.deepEqual(os.items.map(i => i.academicYear).sort(), ['2019/2020', '2022/2023']);
    assert.equal((await community.browse(C, { q: 'paging' })).items[0].title, 'Paging worked examples');
    assert.equal((await community.browse(C, { q: '.*' })).total, 0, 'search input is treated literally');
    assert.equal((await community.browse(C, { materialType: 'SUMMARY' })).items[0].course.code, 'MATH 203');
    assert.equal((await community.browse(C, { academicYear: '2019/2020', season: 'WINTER' })).total, 1);
    assert.equal((await community.browse(C, { season: 'SUMMER' })).total, 0);
    assert.equal((await community.courses()).length, 2);
});

test('community: bookmarks, one helpful vote per student, private AI aids', { skip }, async t => {
    const { library, community } = await setup(t);
    const material = await library.create(A, { title: 'Deadlock', sourceType: 'PASTE', text: TEXT });
    const shared = await community.contribute(A, share(material.id));

    await community.bookmark(B, shared.id, true);
    await community.bookmark(B, shared.id, true);
    assert.equal((await community.bookmarks(B)).length, 1);
    assert.equal((await community.browse(B, {})).items[0].bookmarked, true);
    await community.bookmark(B, shared.id, false);
    assert.equal((await community.bookmarks(B)).length, 0);

    // Concurrent duplicate votes from one student count once; contributors cannot vote.
    await Promise.all(Array.from({ length: 8 }, () => community.vote(B, shared.id, true)));
    await community.vote(C, shared.id, true);
    assert.equal((await community.get(A, shared.id)).helpfulCount, 2);
    assert.equal(await CommunityVote.countDocuments({ resourceId: shared.id }), 2);
    await assert.rejects(community.vote(A, shared.id, true), { code: 'MOCHI_WORLD_OWN_RESOURCE' });
    await community.vote(B, shared.id, false);
    await community.vote(B, shared.id, false);
    assert.equal((await community.get(A, shared.id)).helpfulCount, 1);

    // AI aids are generated from the shared text and stored privately for B only.
    const generated = await community.generate(B, shared.id, 'SUMMARY');
    assert.equal(generated.outputs.summary.keyPoints.length, 1);
    assert.equal((await community.get(C, shared.id)).outputs.summary, null);
    assert.equal((await community.get(A, shared.id)).outputs.summary, null);
    assert.equal((await library.get(A, material.id)).outputs.summary, null, 'the original is never modified');
    assert.equal(await StudyGeneration.countDocuments({ source: 'COMMUNITY', studentId: B.studentId }), 1);

    // Withdrawal removes everyone else's derived data.
    await community.withdraw(A, shared.id);
    assert.equal(await CommunityOutput.countDocuments({ resourceId: shared.id }), 0);
    assert.equal(await CommunityVote.countDocuments({ resourceId: shared.id }), 0);
});

test('community: reporting and coordinator moderation', { skip }, async t => {
    const { library, community, moderation } = await setup(t);
    const material = await library.create(A, { title: 'Leaked exam', sourceType: 'PASTE', text: TEXT });
    const shared = await community.contribute(A, share(material.id));

    await assert.rejects(community.report(A, shared.id, { reason: 'OTHER' }), { code: 'MOCHI_WORLD_OWN_RESOURCE' });
    await community.report(B, shared.id, { reason: 'CONFIDENTIAL', note: 'Looks like a real exam' });
    await assert.rejects(community.report(B, shared.id, { reason: 'COPYRIGHT' }), { code: 'MOCHI_WORLD_ALREADY_REPORTED' });
    await community.report(C, shared.id, { reason: 'COPYRIGHT' });

    const queue = await moderation.queue();
    assert.equal(queue.length, 1);
    assert.equal(queue[0].openReports, 2);
    const detail = await moderation.get(shared.id);
    assert.equal(detail.text, TEXT.trim());
    assert.deepEqual(detail.reports.map(r => r.reason).sort(), ['CONFIDENTIAL', 'COPYRIGHT']);
    assert.equal(JSON.stringify(detail).includes(B.studentId), false, 'reporters are not identified');

    // Hide: invisible to others, visible (with the note) to the contributor, who can still edit.
    await moderation.act(COORDINATOR, shared.id, { action: 'HIDE', note: 'Under review' });
    await assert.rejects(community.get(B, shared.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    assert.equal((await community.browse(B, {})).total, 0);
    const own = (await community.mine(A))[0];
    assert.deepEqual([own.status, own.moderationNote], ['HIDDEN', 'Under review']);
    assert.equal((await moderation.queue()).length, 0, 'hiding resolves open reports');
    assert.equal((await moderation.queue({ view: 'HIDDEN' })).length, 1);

    await moderation.act(COORDINATOR, shared.id, { action: 'RESTORE' });
    assert.equal((await community.get(B, shared.id)).title, 'Deadlock notes');
    await assert.rejects(moderation.act(COORDINATOR, shared.id, { action: 'RESTORE' }), { code: 'MOCHI_WORLD_MODERATION_CONFLICT' });

    await community.bookmark(B, shared.id, true);
    await moderation.act(COORDINATOR, shared.id, { action: 'REMOVE', note: 'Confidential exam' });
    await assert.rejects(community.get(B, shared.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
    assert.equal(await CommunityBookmark.countDocuments({ resourceId: shared.id }), 0);
    assert.equal((await moderation.get(shared.id)).text, null, 'removed text is not served to moderators either');
    await assert.rejects(community.contribute(A, share(material.id)), { code: 'MOCHI_WORLD_REMOVED_BY_MODERATORS' });
    await assert.rejects(community.withdraw(A, shared.id), { code: 'MOCHI_WORLD_RESOURCE_NOT_FOUND' });
});
