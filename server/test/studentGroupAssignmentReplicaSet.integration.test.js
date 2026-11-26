import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Notification } from '../src/models/Notification.js';
import { StandardScheduleTemplate } from '../src/models/StandardScheduleTemplate.js';
import studentSchedulesRouter from '../src/routes/studentSchedules.js';
import studentsRouter from '../src/routes/students.js';
import templatesRouter from '../src/routes/standardScheduleTemplates.js';

const enabled = process.env.REQ30_RUN_DISPOSABLE_TESTS === 'yes';
test('Requirement 30 authorization, schedule copying, concurrency and reassignment rollback', { skip: !enabled }, async () => {
    const dbName = `req30_test_${randomUUID().replaceAll('-', '')}`;
    const uri = `mongodb://127.0.0.1:27099/${dbName}?directConnection=true`;
    // Verify the disposable replica-set runner before Mongoose can create indexes.
    const probe = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 2000 });
    try {
        const admin = probe.db('admin');
        assert.equal((await admin.command({ hello: 1 })).setName, 'req92-isolated');
        assert.match((await admin.command({ getCmdLineOpts: 1 })).parsed.storage.dbPath, /[/\\]gwc-req92-[^/\\]+$/);
    } finally {
        await probe.close();
    }

    await mongoose.connect(uri);
    let server;
    try {
        await Promise.all([AcademicTerm, User, Student, Schedule, CourseOffering, StandardScheduleTemplate, Notification].map(model => model.init()));
        const id = () => new mongoose.Types.ObjectId();
        const termId = id();
        await AcademicTerm.collection.insertOne({ _id: termId, academicYear: '2026/2027', season: 'SUMMER' });
        const coordinator = id();
        const advisor = id();
        await User.collection.insertMany([
            { _id: coordinator, role: 'COORDINATOR', normalizedEmail: 'coordinator@example.test', accountStatus: 'ACTIVE' },
            { _id: advisor, role: 'ADVISOR', normalizedEmail: 'advisor@example.test', accountStatus: 'ACTIVE', advisorMembership: { isActive: true } },
        ]);
        const [student, advising, wrongMajor, wrongSemester, waiting] = await Student.create(
            ['NORMAL', 'ADVISING', 'NORMAL', 'NORMAL', 'NORMAL'].map((studentType, index) => ({
                userId: id(), studentNumber: `64-1000${index}`, studentType, faculty: 'MET',
                major: index === 2 ? 'DMET' : 'CS', currentSemester: index === 3 ? 7 : 5,
                enrollmentStatus: 'active', academicStanding: 'good_academic_standing',
                workflowStatus: 'not_started', workflowLastUpdatedAt: new Date(), gpa: 2, completedHours: 60,
            })),
        );
        await User.collection.insertMany([student, advising, wrongMajor, wrongSemester, waiting].map((record, index) => ({
            _id: record.userId, role: 'STUDENT', normalizedEmail: `student-${index}@example.test`, accountStatus: 'ACTIVE',
        })));
        await Student.create({
            ...waiting.toObject(), _id: id(), userId: id(), studentNumber: '64-orphan',
        });
        const offering = await CourseOffering.create({
            courseId: id(), academicTermId: termId, isPublished: true,
            slots: [1, 2].map(groupNumber => ({
                type: 'LECTURE', groupNumber, day: groupNumber, startTime: '09:00',
                endTime: '10:00', room: 'C1', maximumCapacity: 2,
                assignedStudentCount: groupNumber === 2 ? 2 : 0, instructorIds: [id()],
            })),
        });
        const [original, destination, draft] = await StandardScheduleTemplate.create(
            [1, 2, 3].map(studyGroupNumber => ({
                academicTermId: termId, major: 'CS', semester: 5, studyGroupNumber,
                publicationStatus: studyGroupNumber === 3 ? 'DRAFT' : 'PUBLISHED',
                courseAssignments: [{
                    courseOfferingId: offering._id,
                    assignedSlotIds: [offering.slots[studyGroupNumber === 1 ? 0 : 1]._id],
                }],
            })),
        );
        const app = express();
        app.use(express.json());
        app.use((req, _res, next) => { req.session = { userId: req.get('x-test-user') }; next(); });
        app.use('/students', studentSchedulesRouter, studentsRouter);
        app.use('/standard-schedule-templates', templatesRouter);
        server = await new Promise((resolve, reject) => {
            const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
            listener.once('error', reject);
        });
        const base = `http://127.0.0.1:${server.address().port}/students`;
        const availability = (fields = {}, actor = coordinator) => fetch(
            `${base}/standard-schedule-availability?${new URLSearchParams({ termId, major: 'CS', semester: '5', ...fields })}`,
            { headers: { 'x-test-user': String(actor) } },
        );
        const statuses = (students, actor = coordinator) => fetch(
            `${base}/standard-schedule-status?termId=${termId}&studentIds=${students.map(item => item._id).join(',')}`,
            { headers: { 'x-test-user': String(actor) } },
        );
        const patch = (target, template, changes = {}, actor = coordinator) => fetch(`${base}/${target._id}/standard-schedule`, {
            method: 'PATCH', headers: { 'content-type': 'application/json', 'x-test-user': String(actor) },
            body: JSON.stringify({ termId, templateId: template._id, mode: 'assign', ...changes }),
        });
        const errorCode = async response => (await response.json()).error.code;
        const counts = async () => (await CourseOffering.findById(offering._id)).slots.map(slot => slot.assignedStudentCount);

        assert.equal((await fetch(`${base}/standard-schedule-availability`)).status, 401);
        assert.equal((await availability({}, advisor)).status, 403);
        assert.equal((await availability({ semester: '0' })).status, 400);
        assert.equal((await availability({ termId: id() })).status, 404);
        assert.deepEqual((await (await availability()).json()).data, { matching: 2, assign: 2, reassign: 0, blocked: 0 });
        assert.deepEqual((await (await availability({ major: 'DMET', semester: '3' })).json()).data,
            { matching: 0, assign: 0, reassign: 0, blocked: 0 });
        assert.equal((await fetch(`${base}/standard-schedule-status`)).status, 401);
        assert.equal((await statuses([student], advisor)).status, 403);
        assert.equal((await patch(student, original, {}, advisor)).status, 403);
        assert.equal((await statuses([{ _id: 'invalid' }])).status, 400);
        assert.deepEqual((await (await statuses([student, advising])).json()).data, [{ studentId: String(student._id), type: null }]);
        assert.equal(await Schedule.countDocuments(), 0);
        assert.deepEqual(await counts(), [0, 2]);

        assert.equal(await errorCode(await patch(advising, original)), 'NORMAL_STUDENT_REQUIRED');
        assert.equal(await errorCode(await patch(wrongMajor, original)), 'TEMPLATE_MAJOR_MISMATCH');
        assert.equal(await errorCode(await patch(wrongSemester, original)), 'TEMPLATE_SEMESTER_MISMATCH');
        assert.equal(await errorCode(await patch(student, draft)), 'PUBLISHED_TEMPLATE_NOT_FOUND');
        assert.equal(await errorCode(await patch(student, original, { termId: id() })), 'PUBLISHED_TEMPLATE_NOT_FOUND');
        assert.equal(await errorCode(await patch(student, original, { templateUpdatedAt: new Date(0).toISOString() })), 'STANDARD_TEMPLATE_CHANGED');
        assert.equal(await errorCode(await patch(waiting, destination, { mode: 'reassign', expectedRevision: `${id()}:1` })), 'STANDARD_SCHEDULE_REQUIRED');
        assert.equal((await patch(waiting, destination, { mode: 'reassign' })).status, 400);

        assert.equal(await errorCode(await patch({ _id: id() }, original)), 'STUDENT_NOT_FOUND');
        await Schedule.create({ studentId: waiting._id, academicTermId: termId, scheduleType: 'ADVISING' });
        assert.equal(await errorCode(await patch(waiting, original)), 'SCHEDULE_TYPE_CONFLICT');
        assert.equal((await (await statuses([waiting])).json()).data[0].type, 'ADVISING');
        assert.deepEqual((await (await availability()).json()).data, { matching: 2, assign: 1, reassign: 0, blocked: 1 });

        await CourseOffering.updateOne({ _id: offering._id }, { isPublished: false });
        assert.equal(await errorCode(await patch(student, original)), 'UNAVAILABLE_COURSE_OFFERING');
        await CourseOffering.updateOne({ _id: offering._id }, { isPublished: true });
        await StandardScheduleTemplate.updateOne({ _id: original._id }, { 'courseAssignments.0.assignedSlotIds': [id()] });
        assert.equal(await errorCode(await patch(student, original)), 'INVALID_TEMPLATE_SLOT');
        await StandardScheduleTemplate.updateOne({ _id: original._id }, {
            'courseAssignments.0.assignedSlotIds': original.courseAssignments[0].assignedSlotIds,
        });

        const duplicateAssignments = await Promise.all([patch(student, original), patch(student, original)]);
        assert.deepEqual(duplicateAssignments.map(response => response.status).sort(), [200, 409]);
        assert.equal(await errorCode(duplicateAssignments.find(response => response.status === 409)), 'STANDARD_SCHEDULE_EXISTS');

        const assertMatchesTemplate = async (template, version) => {
            const schedule = await Schedule.findOne({ studentId: student._id, academicTermId: termId }).lean();
            assert.equal(schedule.state, 'PROCESSED');
            assert.equal(schedule.version, version);
            assert.equal(String(schedule.standardTemplateId), String(template._id));
            assert.deepEqual(schedule.courseAssignments.map(item => ({
                courseOfferingId: String(item.courseOfferingId),
                assignedSlotIds: item.assignedSlotIds.map(String),
                selectionType: item.selectionType,
            })), template.courseAssignments.map(item => ({
                courseOfferingId: String(item.courseOfferingId),
                assignedSlotIds: item.assignedSlotIds.map(String),
                selectionType: 'MANDATORY',
            })));
            return schedule;
        };

        const schedule = await assertMatchesTemplate(original, 1);
        assert.deepEqual((await (await availability()).json()).data, { matching: 2, assign: 0, reassign: 1, blocked: 1 });
        const current = (await (await statuses([student])).json()).data[0];
        assert.equal(current.groupNumber, 1);
        const reassign = { mode: 'reassign', expectedRevision: current.revision };
        assert.equal(await errorCode(await patch(student, original, reassign)), 'STANDARD_GROUP_UNCHANGED');
        assert.equal(await errorCode(await patch(student, destination, { ...reassign, expectedRevision: `${schedule._id}:0` })), 'STANDARD_SCHEDULE_CHANGED');
        assert.equal(await errorCode(await patch(student, destination, reassign)), 'SLOT_FULL');
        await assertMatchesTemplate(original, 1);
        assert.deepEqual(await counts(), [1, 2]);
        assert.equal(await Notification.countDocuments(), 1);

        await CourseOffering.updateOne({ _id: offering._id, 'slots._id': offering.slots[1]._id }, { $set: { 'slots.$.assignedStudentCount': 1 } });
        const duplicateReassignments = await Promise.all([
            patch(student, destination, reassign), patch(student, destination, reassign),
        ]);
        assert.deepEqual(duplicateReassignments.map(response => response.status).sort(), [200, 409]);
        assert.equal(await errorCode(duplicateReassignments.find(response => response.status === 409)), 'STANDARD_GROUP_UNCHANGED');
        await assertMatchesTemplate(destination, 2);
        assert.deepEqual(await counts(), [0, 2]);
        assert.equal(await Schedule.countDocuments({ studentId: student._id }), 1);
        assert.equal(await Notification.countDocuments(), 2);

        const dmetOffering = await CourseOffering.create({
            courseId: id(), academicTermId: termId, isPublished: true,
            slots: [3, 4].map(groupNumber => ({
                type: 'LECTURE', groupNumber, day: groupNumber, startTime: '09:00',
                endTime: '10:00', room: 'D1', maximumCapacity: 2,
                assignedStudentCount: 0, instructorIds: [id()],
            })),
        });
        const headers = { 'content-type': 'application/json', 'x-test-user': String(coordinator) };
        const templateApi = `http://127.0.0.1:${server.address().port}/standard-schedule-templates`;
        for (const mode of ['assign', 'reassign']) {
            const studyGroupNumber = mode === 'assign' ? 3 : 4;
            const academicDetails = { termId, major: 'DMET', semester: '5' };
            const preliminary = await (await availability(academicDetails)).json();
            assert.equal(preliminary.data[mode], 1);

            const create = await fetch(templateApi, { method: 'POST', headers, body: JSON.stringify({
                academicTermId: termId, major: 'DMET', semester: 5, studyGroupNumber,
                courseAssignments: [{
                    courseOfferingId: dmetOffering._id,
                    assignedSlotIds: [dmetOffering.slots[studyGroupNumber - 3]._id],
                }],
            }) });
            assert.equal(create.status, 201);
            const { data: created } = await create.json();
            const groupQuery = { ...academicDetails, groupId: created._id };
            assert.equal(await errorCode(await availability(groupQuery)), 'PUBLISHED_TEMPLATE_NOT_FOUND');

            const publish = await fetch(`${templateApi}/${created._id}/publication`, {
                method: 'PATCH', headers, body: JSON.stringify({ publicationStatus: 'PUBLISHED' }),
            });
            assert.equal(publish.status, 200);
            assert.equal((await publish.json()).data.publicationStatus, 'PUBLISHED');
            const listing = await fetch(`${base}?major=DMET&currentSemester=5&page=1&studentType=NORMAL&pageSize=20`, { headers });
            assert.equal(listing.status, 200);
            const roster = await listing.json();
            assert.deepEqual(roster.data.map(entry => entry.id), [String(wrongMajor._id)]);
            const checked = await (await availability(groupQuery)).json();
            assert.equal(checked.data[mode], 1);
            const [existing] = (await (await statuses([wrongMajor])).json()).data;
            assert.equal(existing.type, mode === 'assign' ? null : 'STANDARD');

            const completed = await patch(wrongMajor, created, {
                mode, ...(mode === 'reassign' && { expectedRevision: existing.revision }),
            });
            assert.equal(completed.status, 200);
            assert.deepEqual(
                (({ state, studyGroupNumber }) => ({ state, studyGroupNumber }))((await completed.json()).data),
                { state: 'PROCESSED', studyGroupNumber },
            );
            const sameGroup = await (await availability(groupQuery)).json();
            assert.deepEqual(sameGroup.data, { matching: 1, assign: 0, reassign: 0, blocked: 0, sameGroup: 1 });
        }
        assert.equal(await errorCode(await availability({ major: 'CS', groupId: original._id, semester: '7' })),
            'PUBLISHED_TEMPLATE_NOT_FOUND');
    } finally {
        if (server) await new Promise(resolve => server.close(resolve));
        await mongoose.disconnect();
    }
});
