import { Notification } from '../src/models/Notification.js';
import { deliverTeamUpMeetingReminders } from '../src/features/teamup/service.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { requireCsrfToken } from '../src/middleware/csrfProtection.js';
import * as models from '../src/features/teamup/models.js';
import teamUpRouter from '../src/features/teamup/router.js';
import { addDays, localDate, localInstant } from '../src/features/teamup/policy.js';

const enabled = process.env.TEAMUP_RUN_DISPOSABLE_TESTS === 'yes';

test('TeamUp persistence, permissions, recommendations, availability and transactional meetings', { skip: !enabled }, async t => {
    const dbName = `teamup_test_${randomUUID().replaceAll('-', '')}`;
    const uri = `mongodb://127.0.0.1:27097/${dbName}?directConnection=true`;
    const probe = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 2000 });
    try {
        assert.equal((await probe.db('admin').command({ hello: 1 })).setName, 'gwc-teamup-isolated');
    } finally {
        await probe.close();
    }
    await mongoose.connect(uri);
    t.after(async () => {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
    await Promise.all([...Object.values(models), Notification].map(model => model.init()));

    const oid = () => new mongoose.Types.ObjectId();
    const termId = oid(), courseId = oid(), offeringId = oid(), slotId = oid();
    const today = localDate(new Date());
    const day = addDays(today, 1);
    const dayNumber = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
    const clock = time => localInstant(day, time).toISOString();
    await AcademicTerm.collection.insertOne({ _id: termId, academicYear: '2026/2027', season: 'WINTER',
        termStartDate: new Date(`${today}T00:00:00Z`), termEndDate: new Date(`${addDays(today, 30)}T00:00:00Z`) });
    await Course.collection.insertOne({ _id: courseId, courseCode: 'CS501', name: 'Software design' });
    await CourseOffering.collection.insertOne({ _id: offeringId, academicTermId: termId, slots: [
        { _id: slotId, day: dayNumber, startTime: '16:30', endTime: '17:00' },
    ] });
    const owner = { user: oid(), student: oid(), name: 'Owner', type: 'NORMAL' };
    const candidate = { user: oid(), student: oid(), name: 'Candidate', type: 'ADVISING' };
    const hidden = { user: oid(), student: oid(), name: 'Hidden', type: 'NORMAL' };
    const inactive = { user: oid(), student: oid(), name: 'Inactive', type: 'NORMAL', enrollmentStatus: 'inactive' };
    const otherMajor = { user: oid(), student: oid(), name: 'Other major', type: 'NORMAL', major: 'DMET' };
    const otherOwner = { user: oid(), student: oid(), name: 'Other owner', type: 'NORMAL' };
    const advisor = oid();
    for (const person of [owner, candidate, hidden, inactive, otherMajor, otherOwner]) {
        await User.collection.insertOne({ _id: person.user, fullName: person.name, normalizedEmail: `${person.user}@example.test`, role: 'STUDENT', accountStatus: 'ACTIVE' });
        await Student.collection.insertOne({ _id: person.student, userId: person.user, studentNumber: String(person.student), studentType: person.type,
            enrollmentStatus: person.enrollmentStatus ?? 'active', major: person.major ?? 'CS', currentSemester: 6,
            courseRecords: [{ courseId, status: 'completed', grade: 'A' }] });
        if (person !== hidden) await Schedule.collection.insertOne({ studentId: person.student, academicTermId: termId,
            scheduleType: person.type === 'NORMAL' ? 'STANDARD' : 'ADVISING', state: 'PROCESSED',
            courseAssignments: person === candidate ? [{ courseOfferingId: offeringId, assignedSlotIds: [slotId] }] : [] });
    }
    await User.collection.insertOne({ _id: advisor, normalizedEmail: 'advisor@example.test', role: 'ADVISOR', accountStatus: 'ACTIVE', advisorMembership: { isActive: true } });

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        req.session = { userId: req.get('x-fixture-user'), csrfToken: 'test-token' };
        if (req.method === 'GET') return next();
        return requireCsrfToken(req, res, next);
    });
    app.use('/api/teamup', teamUpRouter);
    app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
    const server = await new Promise((resolve, reject) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
        listening.once('error', reject);
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    async function call(person, path, method = 'GET', body, csrf = true) {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/teamup${path}`, {
            method, headers: { ...(person ? { 'x-fixture-user': String(person.user ?? person) } : {}),
                'content-type': 'application/json', origin: 'http://localhost',
                ...(csrf ? { 'x-csrf-token': 'test-token' } : {}) },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const result = await response.json();
        return { status: response.status, ...result };
    }
    const profile = { skills: ['React', 'SQL'], experience: 'A self-reported team project', interests: ['Robotics'],
        preferredRoles: ['Developer'], recruiting: true, discoverable: true, availability: [{ day: dayNumber, start: '16:00', end: '20:00' }] };
    const announcement = { title: 'Robotics Lab', description: 'Build an autonomous model', category: 'ACADEMIC',
        termId: String(termId), deadline: clock('20:00'), maxTeamSize: 4, interests: ['Robotics'],
        roles: [{ title: 'Developer', openings: 3, requiredSkills: ['React'], preferredSkills: ['SQL'] }],
        criteria: { majors: ['CS'], minimumSemester: 5, completedCourses: ['CS501'] } };
    let project;
    const meeting = (start, end) => ({ title: 'Project review', start: clock(start), end: clock(end) });

    await t.test('168–169 enforce auth, CSRF, strict ownership and discoverability persistence', async () => {
        assert.equal((await call(null, '/profile/me')).status, 401);
        assert.equal((await call(advisor, '/profile/me')).status, 403);
        assert.equal((await call(advisor, '/academic-options')).status, 403);
        assert.deepEqual((await call(owner, '/academic-options')).data, { majors: ['CS', 'DMET'], semesters: [6] });
        assert.equal((await call(inactive, '/profile/me')).status, 403);
        assert.equal((await call(owner, '/profile/me')).data, null);
        assert.equal((await call(owner, '/profile/me', 'PUT', profile, false)).status, 403);
        assert.equal((await call(owner, '/profile/me', 'PUT', { ...profile, studentId: candidate.student })).status, 400);
        for (const person of [owner, candidate, hidden, otherMajor, otherOwner]) {
            const response = await call(person, '/profile/me', 'PUT', { ...profile, discoverable: person !== hidden && person !== otherOwner });
            assert.equal(response.status, 200, JSON.stringify(response));
        }
        assert.equal((await call(candidate, '/profile/me', 'PUT', { ...profile, experience: 'Updated experience' })).status, 200);
        assert.equal((await call(candidate, '/profile/me')).data.experience, 'Updated experience');
        assert.equal((await call(hidden, '/profile/me')).data.discoverable, false);
        assert.equal((await call(owner, `/profile/${hidden.student}`)).status, 404);
        await models.TeamUpCollaborationProfile.create({ ...profile, studentId: inactive.student });
    });

    await t.test('170–172 create, discover, search and paginate actual announcements', async () => {
        const created = await call(owner, '/projects', 'POST', announcement);
        assert.equal(created.status, 201, JSON.stringify(created));
        project = created.data;
        assert.equal(project.remaining, 3);
        assert.equal(project.isOwner, true);
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: project.id }), 1);
        assert.equal((await call(owner, '/projects', 'POST', { ...announcement, deadline: new Date(0).toISOString() })).status, 400);
        assert.equal((await call(owner, '/projects', 'POST', { ...announcement, ownerStudentId: candidate.student })).status, 400);
        assert.equal((await call(candidate, `/projects/${project.id}`, 'PATCH', announcement)).status, 403);
        assert.equal((await call(candidate, `/projects/${project.id}/close`, 'POST')).status, 403);
        assert.equal((await call(candidate, '/projects?search=%5B%2E%2A')).data.total, 0);
        assert.equal((await call(candidate, '/projects?search=React&category=ACADEMIC')).data.total, 1);
        for (let i = 0; i < 13; i++) {
            assert.equal((await call(otherOwner, '/projects', 'POST', { ...announcement, category: 'PERSONAL', title: `Sandbox ${i}` })).status, 201);
        }
        assert.equal((await call(candidate, '/projects')).data.projects.length, 12);
        assert.equal((await call(candidate, '/projects?page=2')).data.projects.length, 2);
        assert.deepEqual((await call(otherOwner, '/projects/summary')).data, { total: 13, recruiting: 13, closed: 0 });
        assert.deepEqual((await call(candidate, '/projects/summary')).data, { total: 0, recruiting: 0, closed: 0 });
    });

    await t.test('173–174 exclude hidden, inactive and ineligible candidates and keep private records out', async () => {
        const endpoint = `/projects/${project.id}/recommendations/teammates?roleId=${project.roles[0].id}`;
        assert.equal((await call(candidate, endpoint)).status, 403);
        const first = (await call(owner, endpoint)).data;
        const second = (await call(owner, endpoint)).data;
        assert.deepEqual(first, second);
        assert.deepEqual(first.map(item => item.name), ['Candidate']);
        assert.equal(first[0].score, 80);
        assert.ok(first[0].factors.availability.minutes > 0);
        assert.doesNotMatch(JSON.stringify(first), /grade|scheduleType|courseRecords|academicTermId/);
        const reads = { schedules: 0, terms: 0 };
        const previousDebug = mongoose.get('debug');
        mongoose.set('debug', (collection, method) => {
            if (collection === Schedule.collection.name && method === 'findOne') reads.schedules++;
            if (collection === AcademicTerm.collection.name && method === 'find') reads.terms++;
        });
        let suggested;
        try {
            suggested = (await call(candidate, '/recommendations/projects')).data;
        } finally {
            mongoose.set('debug', previousDebug ?? false);
        }
        assert.equal(suggested.length, 12);
        assert.deepEqual(reads, { schedules: 3, terms: 1 });
        assert.ok(suggested.every(item => item.recommendation.role === 'Developer'));
        const missing = (await call(hidden, '/recommendations/projects')).data;
        assert.ok(missing.length && missing.every(item => item.recommendation.factors.availability.value === null));
        assert.equal((await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: false })).status, 200);
        assert.deepEqual((await call(owner, endpoint)).data, []);
    });

    await t.test('175 validates applications, preserves capacity and rejects concurrent duplicates', async () => {
        const endpoint = `/projects/${project.id}/applications`;
        const input = { roleId: project.roles[0].id, message: 'I have experience building React applications.' };
        assert.equal((await call(null, endpoint, 'POST', input)).status, 401);
        assert.equal((await call(advisor, endpoint, 'POST', input)).status, 403);
        assert.equal((await call(inactive, endpoint, 'POST', input)).status, 403);
        assert.equal((await call(candidate, endpoint, 'POST', input, false)).status, 403);
        assert.equal((await call(candidate, endpoint, 'POST', { ...input, message: '   ' })).status, 400);
        assert.equal((await call(candidate, endpoint, 'POST', { ...input, studentId: hidden.student })).status, 400);
        assert.equal((await call(candidate, endpoint, 'POST', { ...input, roleId: String(oid()) })).status, 409);
        assert.equal((await call(owner, endpoint, 'POST', input)).status, 409);
        assert.equal((await call(otherMajor, endpoint, 'POST', input)).status, 403);
        const writes = await Promise.all([call(candidate, endpoint, 'POST', input), call(candidate, endpoint, 'POST', input)]);
        assert.deepEqual(writes.map(item => item.status).sort(), [201, 409], JSON.stringify(writes));
        const created = writes.find(item => item.status === 201).data;
        assert.equal(created.status, 'PENDING');
        const notification = { type: 'TEAMUP_APPLICATION_RECEIVED', relatedEntityId: project.id };
        assert.equal(await Notification.countDocuments({ ...notification, recipientUserId: owner.user }), 1);
        assert.equal(await Notification.countDocuments({ ...notification, recipientUserId: candidate.user }), 0);
        assert.equal(created.message, input.message);
        assert.equal(await models.TeamUpApplication.countDocuments({ projectId: project.id, studentId: candidate.student }), 1);
        const details = (await call(candidate, `/projects/${project.id}`)).data;
        assert.deepEqual(details.pendingApplicationRoleIds, [input.roleId]);
        assert.equal(details.remaining, 3);
        assert.deepEqual((await call(hidden, `/projects/${project.id}`)).data.pendingApplicationRoleIds, []);
        assert.equal((await call(hidden, endpoint, 'POST', input)).status, 201, 'A private collaboration profile may still apply');
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: project.id }), 1);
        const create = async overrides => {
            const response = await call(owner, '/projects', 'POST', { ...announcement, ...overrides });
            assert.equal(response.status, 201, JSON.stringify(response));
            return response.data;
        };
        const attempt = target => call(candidate, `/projects/${target.id}/applications`, 'POST', { ...input, roleId: target.roles[0].id });
        const full = await create({ maxTeamSize: 1, roles: [{ ...announcement.roles[0], openings: 1 }] });
        assert.equal((await attempt(full)).status, 409);
        const filled = await create({ roles: [{ ...announcement.roles[0], openings: 1 }] });
        await models.TeamUpMembership.create({ projectId: filled.id, studentId: hidden.student, roleId: filled.roles[0].id });
        assert.equal((await attempt(filled)).status, 409);
        const expired = await create({});
        await models.TeamUpProject.updateOne({ _id: expired.id }, { deadline: new Date(0) });
        assert.equal((await attempt(expired)).status, 409);
        const closed = await create({});
        assert.equal((await call(owner, `/projects/${closed.id}/close`, 'POST')).status, 200);
        assert.equal((await attempt(closed)).status, 409);
        await models.TeamUpCollaborationProfile.deleteOne({ studentId: otherOwner.student });
        assert.equal((await call(otherOwner, endpoint, 'POST', input)).status, 403);
        assert.equal((await call(otherOwner, '/profile/me', 'PUT', { ...profile, discoverable: false })).status, 200);
        // Keep later Karen regression cases independent of these temporary fixtures.
        for (const target of [full, filled, expired, closed]) {
            await models.TeamUpMembership.deleteMany({ projectId: target.id });
            await models.TeamUpProject.deleteOne({ _id: target.id });
        }
    });

    await t.test('176 invitations enforce ownership, discoverability and vacancy without reserving capacity', async () => {
        const endpoint = `/projects/${project.id}/invitations`;
        const input = { studentId: String(candidate.student), roleId: project.roles[0].id, message: 'Join our team' };
        assert.equal((await call(candidate, endpoint, 'POST', input)).status, 403);
        assert.equal((await call(owner, endpoint, 'POST', input, false)).status, 403);
        assert.equal((await call(owner, endpoint, 'POST', input)).status, 404);
        assert.equal((await call(owner, endpoint, 'POST', { ...input, studentId: inactive.student })).status, 404);
        assert.equal((await call(owner, endpoint, 'POST', { ...input, studentId: otherMajor.student })).status, 409);
        assert.equal((await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: true })).status, 200);
        assert.equal((await call(owner, endpoint, 'POST', { ...input, roleId: String(oid()) })).status, 409);
        const writes = await Promise.all([call(owner, endpoint, 'POST', input), call(owner, endpoint, 'POST', input)]);
        assert.deepEqual(writes.map(item => item.status).sort(), [201, 409], JSON.stringify(writes));
        assert.equal(writes.find(item => item.status === 201).data.status, 'PENDING');
        assert.equal(await models.TeamUpInvitation.countDocuments({ projectId: project.id }), 1);
        assert.equal((await call(owner, `/projects/${project.id}`)).data.remaining, 3);
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: project.id }), 1);
        const recommendations = await call(owner, `/projects/${project.id}/recommendations/teammates?roleId=${input.roleId}`);
        assert.equal(recommendations.data.find(item => item.id === String(candidate.student)).invitationPending, true);
        await models.TeamUpInvitation.deleteMany({ projectId: project.id });
        await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: false });
    });

    await t.test('177 owner decisions preserve history and serialize acceptance for the last seat', async () => {
        const created = await call(owner, '/projects', 'POST', { ...announcement, title: 'Decision test', maxTeamSize: 2,
            roles: [{ ...announcement.roles[0], openings: 1 }] });
        assert.equal(created.status, 201);
        const target = created.data;
        const path = `/projects/${target.id}/applications`;
        const input = { roleId: target.roles[0].id, message: 'Relevant experience' };
        const first = await call(candidate, path, 'POST', input);
        const second = await call(hidden, path, 'POST', input);
        assert.equal(first.status, 201);
        assert.equal(second.status, 201);
        assert.equal((await call(candidate, path)).status, 403);
        const history = await call(owner, path);
        assert.equal(history.data.length, 2);
        assert.doesNotMatch(JSON.stringify(history.data), /courseRecords|scheduleType|grade/);
        const decide = (person, record, decision) => call(person, `${path}/${record.data.id}/decision`, 'POST', { decision });
        assert.equal((await decide(candidate, first, 'ACCEPTED')).status, 403);
        const outcomes = await Promise.all([decide(owner, first, 'ACCEPTED'), decide(owner, second, 'ACCEPTED')]);
        assert.deepEqual(outcomes.map(item => item.status).sort(), [200, 409], JSON.stringify(outcomes));
        const winner = outcomes[0].status === 200 ? first : second;
        const loser = winner === first ? second : first;
        assert.equal((await decide(owner, winner, 'ACCEPTED')).status, 409);
        assert.equal((await decide(owner, loser, 'REJECTED')).data.status, 'REJECTED');
        assert.equal((await call(owner, `/projects/${target.id}`)).data.remaining, 0);
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: target.id, status: 'ACCEPTED' }), 2);
        assert.deepEqual((await call(owner, path)).data.map(item => item.status).sort(), ['ACCEPTED', 'REJECTED']);
        await models.TeamUpApplication.deleteMany({ projectId: target.id });
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });
    });

    await t.test('177 acceptance revalidates existing meetings and recruitment', async () => {
        const target = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Meeting acceptance test' })).data;
        const path = `/projects/${target.id}/applications`;
        const application = await call(candidate, path, 'POST', { roleId: target.roles[0].id, message: 'Relevant experience' });
        assert.equal(application.status, 201);
        const decision = `${path}/${application.data.id}/decision`;
        const booked = await call(owner, `/teams/${target.id}/meetings`, 'POST', meeting('16:15', '16:45'));
        assert.equal(booked.status, 201);
        assert.equal((await call(owner, decision, 'POST', { decision: 'ACCEPTED' })).status, 409);
        assert.equal((await call(owner, path)).data[0].status, 'PENDING');
        await call(owner, `/teams/${target.id}/meetings/${booked.data.id}/cancel`, 'POST');
        await call(owner, `/projects/${target.id}/close`, 'POST');
        assert.equal((await call(owner, decision, 'POST', { decision: 'ACCEPTED' })).status, 409);
        assert.equal((await call(owner, decision, 'POST', { decision: 'REJECTED' })).status, 200);
        await models.TeamUpMeetingEvent.deleteMany({ projectId: target.id });
        await models.TeamUpMeeting.deleteMany({ projectId: target.id });
        await models.TeamUpApplication.deleteMany({ projectId: target.id });
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });
    });

    await t.test('178 personal history and recipient-only invitation decisions', async () => {
        await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: true });
        const target = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Invitation decision test', maxTeamSize: 2,
            roles: [{ ...announcement.roles[0], openings: 1 }, { ...announcement.roles[0], title: 'Tester', openings: 1 }] })).data;
        const path = `/projects/${target.id}`;
        const application = await call(candidate, `${path}/applications`, 'POST', { roleId: target.roles[0].id, message: 'Experience' });
        assert.equal(application.status, 201);
        assert.ok((await call(candidate, '/applications/me')).data.some(item => item.id === application.data.id));
        assert.ok(!(await call(owner, '/applications/me')).data.some(item => item.id === application.data.id));
        const input = { studentId: String(candidate.student), roleId: target.roles[0].id, message: 'Join us' };
        const first = await call(owner, `${path}/invitations`, 'POST', input);
        assert.equal(first.status, 201);
        const decide = (person, record, decision) => call(person, `/invitations/${record.data.id}/decision`, 'POST', { decision });
        assert.equal((await decide(owner, first, 'ACCEPTED')).status, 404);
        assert.ok(!(await call(owner, '/invitations/me')).data.some(item => item.id === first.data.id));
        assert.equal((await decide(candidate, first, 'DECLINED')).data.status, 'DECLINED');
        assert.equal((await decide(candidate, first, 'ACCEPTED')).status, 409);
        assert.equal((await call(owner, path)).data.remaining, 1);
        const second = await call(owner, `${path}/invitations`, 'POST', input);
        assert.equal(second.status, 201);
        const alternate = await call(candidate, `${path}/applications`, 'POST',
            { roleId: target.roles[1].id, message: 'Alternate role' });
        assert.equal(alternate.status, 201);
        const alternateInvite = await call(owner, `${path}/invitations`, 'POST',
            { ...input, roleId: target.roles[1].id });
        assert.equal(alternateInvite.status, 201);
        // Race the invitation against application acceptance for the same final seat.
        const outcomes = await Promise.all([decide(candidate, second, 'ACCEPTED'),
            call(owner, `${path}/applications/${application.data.id}/decision`, 'POST', { decision: 'ACCEPTED' })]);
        assert.deepEqual(outcomes.map(item => item.status).sort(), [200, 409], JSON.stringify(outcomes));
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: target.id, status: 'ACCEPTED' }), 2);
        assert.ok((await call(candidate, '/teams')).data.some(item => item.id === target.id));
        const history = (await call(candidate, '/invitations/me')).data;
        assert.equal(history.find(item => item.id === first.data.id).status, 'DECLINED');
        assert.equal(history.find(item => item.id === second.data.id).status, outcomes[0].status === 200 ? 'ACCEPTED' : 'SUPERSEDED');
        const applicationHistory = (await call(candidate, '/applications/me')).data;
        assert.equal(applicationHistory.find(item => item.id === application.data.id).status,
            outcomes[1].status === 200 ? 'ACCEPTED' : 'SUPERSEDED');
        assert.equal(applicationHistory.find(item => item.id === alternate.data.id).status, 'SUPERSEDED');
        assert.equal(history.find(item => item.id === alternateInvite.data.id).status, 'SUPERSEDED');
        assert.ok(applicationHistory.some(item => item.projectId === project.id && item.status === 'PENDING'));
        await call(owner, `${path}/close`, 'POST');
        const sent = await call(owner, `${path}/invitations`);
        assert.equal(sent.status, 200);
        assert.deepEqual(sent.data.map(item => item.id).sort(), [first.data.id, second.data.id, alternateInvite.data.id].sort());
        assert.equal(sent.data.find(item => item.id === first.data.id).status, 'DECLINED');
        assert.equal(sent.data.find(item => item.id === second.data.id).status, history.find(item => item.id === second.data.id).status);
        assert.equal(sent.data.find(item => item.id === first.data.id).message, 'Join us');
        assert.ok(sent.data.every(item => typeof item.name === 'string' && !('grades' in item) && !('studentId' in item)));
        assert.equal((await call(candidate, `${path}/invitations`)).status, 403);
        assert.ok((await call(candidate, '/applications/me')).data.some(item => item.id === application.data.id));
        await models.TeamUpInvitation.deleteMany({ projectId: target.id });
        await models.TeamUpApplication.deleteMany({ projectId: target.id });
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });
        await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: false });
    });

    await t.test('179 only applicants can withdraw pending applications, including after closure', async () => {
        const target = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Withdrawal test' })).data;
        const path = `/projects/${target.id}`;
        const apply = () => call(candidate, `${path}/applications`, 'POST', { roleId: target.roles[0].id, message: 'Experience' });
        const first = await apply();
        assert.equal(first.status, 201);
        const withdraw = (person, record) => call(person, `/applications/${record.data.id}/withdraw`, 'POST');
        const decide = (record, decision) => call(owner, `${path}/applications/${record.data.id}/decision`, 'POST', { decision });
        assert.equal((await withdraw(owner, first)).status, 404);
        assert.equal((await withdraw(candidate, first)).data.status, 'WITHDRAWN');
        assert.equal((await withdraw(candidate, first)).status, 409);
        assert.equal((await decide(first, 'ACCEPTED')).status, 409);
        assert.equal((await call(owner, path)).data.remaining, target.remaining);
        assert.ok(!(await call(candidate, path)).data.pendingApplicationRoleIds.includes(target.roles[0].id));
        const second = await apply();
        assert.equal(second.status, 201);
        assert.equal((await decide(second, 'REJECTED')).status, 200);
        assert.equal((await withdraw(candidate, second)).status, 409);
        const third = await apply();
        assert.equal(third.status, 201);
        const results = await Promise.all([withdraw(candidate, third), decide(third, 'ACCEPTED')]);
        assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
        const history = (await call(owner, `${path}/applications`)).data;
        assert.equal(history.find(item => item.id === first.data.id).status, 'WITHDRAWN');
        assert.equal(history.find(item => item.id === third.data.id).status, results[0].status === 200 ? 'WITHDRAWN' : 'ACCEPTED');
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: target.id, status: 'ACCEPTED' }), results[0].status === 200 ? 1 : 2);
        if (results[0].status === 409) assert.equal((await withdraw(candidate, third)).status, 409);
        await models.TeamUpApplication.deleteMany({ projectId: target.id });
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });

        const closed = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Closed withdrawal test' })).data;
        const pending = await call(candidate, `/projects/${closed.id}/applications`, 'POST', { roleId: closed.roles[0].id, message: 'Experience' });
        assert.equal(pending.status, 201);
        assert.equal((await call(owner, `/projects/${closed.id}/close`, 'POST')).status, 200);
        assert.equal((await withdraw(candidate, pending)).data.status, 'WITHDRAWN');
        assert.equal((await call(candidate, '/applications/me')).data.find(item => item.id === pending.data.id).status, 'WITHDRAWN');
        await models.TeamUpApplication.deleteMany({ projectId: closed.id });
        await models.TeamUpMembership.deleteMany({ projectId: closed.id });
        await models.TeamUpProject.deleteOne({ _id: closed.id });
    });

    await t.test('180 roster access, member removal, leaving and capacity history', async () => {
        const target = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Membership test' })).data;
        const path = `/teams/${target.id}/members`;
        const roleId = target.roles[0].id;
        const first = await models.TeamUpMembership.create({ projectId: target.id, studentId: candidate.student, roleId });
        const second = await models.TeamUpMembership.create({ projectId: target.id, studentId: otherOwner.student, roleId });
        const roster = await call(candidate, path);
        assert.equal(roster.status, 200);
        assert.equal(roster.data.length, 3);
        assert.equal(roster.data.find(item => item.id === String(first._id)).roleTitle, 'Developer');
        assert.equal((await call(hidden, path)).status, 404);
        const end = (person, member) => call(person, `${path}/${member}/end`, 'POST');
        assert.equal((await end(candidate, second._id)).status, 403);
        assert.equal((await end(owner, roster.data.find(item => item.isOwner).id)).status, 409);
        assert.equal((await end(owner, first._id)).data.status, 'REMOVED');
        assert.equal((await call(candidate, path)).status, 404);
        assert.equal((await call(candidate, `/teams/${target.id}/meetings`)).status, 404);
        assert.equal((await call(owner, `/projects/${target.id}`)).data.remaining, 2);
        assert.equal((await end(otherOwner, second._id)).data.status, 'LEFT');
        assert.equal((await call(owner, path)).data.length, 1);
        assert.equal((await call(owner, `/projects/${target.id}`)).data.remaining, 3);
        assert.equal((await models.TeamUpMembership.findById(first._id)).status, 'REMOVED');
        assert.equal((await models.TeamUpMembership.findById(second._id)).status, 'LEFT');
        assert.equal((await end(owner, first._id)).status, 404);
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });
    });

    await t.test('184 creates tasks and milestones only for accepted members of the owned project', async () => {
        const target = (await call(owner, '/projects', 'POST', { ...announcement, title: 'Work test' })).data;
        const path = `/teams/${target.id}/work-items`;
        const member = await models.TeamUpMembership.create({ projectId: target.id, studentId: candidate.student, roleId: target.roles[0].id });
        const milestone = { kind: 'MILESTONE', title: 'First release', deadline: clock('20:00'), assigneeMembershipId: null, milestoneId: null };
        assert.equal((await call(candidate, path, 'POST', milestone)).status, 403);
        assert.equal((await call(hidden, path)).status, 404);
        const created = await call(owner, path, 'POST', milestone);
        assert.equal(created.status, 201);
        const task = { ...milestone, kind: 'TASK', title: 'Build API', assigneeMembershipId: String(member._id), milestoneId: created.data.id };
        assert.equal((await call(owner, path, 'POST', { ...task, assigneeMembershipId: String(oid()) })).status, 409);
        assert.equal((await call(owner, path, 'POST', { ...task, milestoneId: String(oid()) })).status, 400);
        assert.equal((await call(owner, path, 'POST', { ...task, title: '  ' })).status, 400);
        assert.equal((await call(owner, path, 'POST', { ...task, deadline: '2000-01-01T00:00:00Z' })).status, 400);
        assert.equal((await call(owner, path, 'POST', task)).status, 201);
        const items = (await call(candidate, path)).data;
        assert.equal(items.length, 2);
        assert.equal(items.find(item => item.kind === 'TASK').assignedToMe, true);
        assert.equal(items.find(item => item.kind === 'TASK').status, 'TODO');
        const taskId = items.find(item => item.kind === 'TASK').id;
        const statusPath = `${path}/${taskId}/status`;
        assert.equal((await call(hidden, statusPath, 'PATCH', { status: 'DONE' })).status, 404);
        assert.equal((await call(candidate, statusPath, 'PATCH', { status: 'INVALID' })).status, 400);
        assert.equal((await call(candidate, `${path}/${created.data.id}/status`, 'PATCH', { status: 'DONE' })).status, 404);
        const other = await models.TeamUpMembership.create({ projectId: target.id, studentId: otherMajor.student, roleId: target.roles[0].id });
        assert.equal((await call(otherMajor, statusPath, 'PATCH', { status: 'DONE' })).status, 403);
        assert.equal((await call(candidate, statusPath, 'PATCH', { status: 'IN_PROGRESS' })).status, 200);
        assert.equal((await call(owner, path)).data.find(item => item.id === taskId).status, 'IN_PROGRESS');
        assert.equal((await call(owner, statusPath, 'PATCH', { status: 'DONE' })).status, 200);
        assert.equal((await call(candidate, path)).data.find(item => item.id === taskId).status, 'DONE');
        assert.equal((await call(candidate, statusPath, 'PATCH', { status: 'TODO' })).status, 200);
        const completed = await call(owner, path, 'POST', { ...task, title: 'Completed work' });
        assert.equal(completed.status, 201);
        await call(owner, `${path}/${completed.data.id}/status`, 'PATCH', { status: 'DONE' });
        const retained = await call(owner, path, 'POST', { ...task, title: 'Unfinished work retained' });
        assert.equal(retained.status, 201);
        await call(candidate, `${path}/${retained.data.id}/status`, 'PATCH', { status: 'IN_PROGRESS' });
        const reassignPath = `${path}/${taskId}/assignee`;
        const newAssignee = { assigneeMembershipId: String(other._id) };
        assert.equal((await call(candidate, reassignPath, 'PATCH', newAssignee)).status, 403);
        assert.equal((await call(owner, reassignPath, 'PATCH', newAssignee)).status, 409);
        await call(owner, `/teams/${target.id}/members/${member._id}/end`, 'POST');
        assert.equal((await call(candidate, statusPath, 'PATCH', { status: 'DONE' })).status, 404);
        assert.equal((await call(candidate, path)).status, 404);
        assert.equal((await call(owner, path, 'POST', task)).status, 409);
        assert.equal((await call(owner, path)).data.find(item => item.id === taskId).assigneeActive, false);
        assert.equal((await call(owner, reassignPath, 'PATCH', { assigneeMembershipId: String(member._id) })).status, 409);
        assert.equal((await call(owner, reassignPath, 'PATCH', { assigneeMembershipId: String(oid()) })).status, 409);
        assert.equal((await call(owner, `${path}/${completed.data.id}/assignee`, 'PATCH', newAssignee)).status, 409);
        assert.equal((await call(owner, reassignPath, 'PATCH', newAssignee)).status, 200);
        const reassigned = await models.TeamUpWorkItem.findById(taskId).lean();
        assert.equal(String(reassigned.assigneeMembershipId), String(other._id));
        assert.equal(String(reassigned.assignmentHistory[0].fromMembershipId), String(member._id));
        assert.equal(String(reassigned.assignmentHistory[0].toMembershipId), String(other._id));
        assert.equal(reassigned.status, 'TODO');
        assert.equal(reassigned.title, task.title);
        assert.equal(reassigned.deadline.toISOString(), task.deadline);
        assert.equal(String(reassigned.milestoneId), task.milestoneId);
        assert.equal((await call(otherMajor, path)).data.find(item => item.id === taskId).assignedToMe, true);
        assert.equal((await call(otherMajor, statusPath, 'PATCH', { status: 'IN_PROGRESS' })).status, 200);
        // Rejoin through the real application acceptance route, creating a new membership.
        const application = await call(candidate, `/projects/${target.id}/applications`, 'POST',
            { roleId: target.roles[0].id, message: 'Returning to the project' });
        assert.equal(application.status, 201);
        assert.equal((await call(owner, `/projects/${target.id}/applications/${application.data.id}/decision`, 'POST',
            { decision: 'ACCEPTED' })).status, 200);
        const returned = await models.TeamUpMembership.findOne({ projectId: target.id, studentId: candidate.student, status: 'ACCEPTED' });
        assert.notEqual(String(returned._id), String(member._id));
        const afterRejoin = (await call(candidate, path)).data;
        for (const id of [retained.data.id, completed.data.id]) {
            assert.equal(afterRejoin.find(item => item.id === id).assigneeActive, true);
            assert.equal(afterRejoin.find(item => item.id === id).assignedToMe, true);
        }
        assert.equal(afterRejoin.find(item => item.id === retained.data.id).status, 'IN_PROGRESS');
        assert.equal(afterRejoin.find(item => item.id === completed.data.id).status, 'DONE');
        assert.equal(afterRejoin.find(item => item.id === taskId).assignedToMe, false);
        assert.equal((await call(candidate, statusPath, 'PATCH', { status: 'DONE' })).status, 403);
        assert.equal((await call(candidate, `${path}/${retained.data.id}/status`, 'PATCH', { status: 'DONE' })).status, 200);
        assert.equal(String((await models.TeamUpWorkItem.findById(retained.data.id)).assigneeMembershipId), String(member._id));
        // Reopening a retained task does not let the owner treat an active student as a former member.
        await call(candidate, `${path}/${retained.data.id}/status`, 'PATCH', { status: 'TODO' });
        assert.equal((await call(owner, `${path}/${retained.data.id}/assignee`, 'PATCH', newAssignee)).status, 409);
        // Leaving voluntarily and returning through an invitation follows the same rule.
        assert.equal((await call(candidate, `/teams/${target.id}/members/${returned._id}/end`, 'POST')).data.status, 'LEFT');
        await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: true });
        const invitation = await call(owner, `/projects/${target.id}/invitations`, 'POST',
            { roleId: target.roles[0].id, studentId: String(candidate.student), message: 'Welcome back' });
        assert.equal(invitation.status, 201);
        assert.equal((await call(candidate, `/invitations/${invitation.data.id}/decision`, 'POST', { decision: 'ACCEPTED' })).status, 200);
        assert.equal((await call(candidate, path)).data.find(item => item.id === retained.data.id).assignedToMe, true);
        assert.equal((await call(candidate, path)).data.find(item => item.id === taskId).assignedToMe, false);
        await call(candidate, '/profile/me', 'PUT', { ...profile, discoverable: false });
        await models.TeamUpInvitation.deleteMany({ projectId: target.id });
        await models.TeamUpApplication.deleteMany({ projectId: target.id });
        await models.TeamUpWorkItem.deleteMany({ projectId: target.id });
        await models.TeamUpMembership.deleteMany({ projectId: target.id });
        await models.TeamUpProject.deleteOne({ _id: target.id });
    });

    await t.test('171 and 181 respect accepted membership, preserve roles and return privacy-safe availability', async () => {
        assert.deepEqual((await call(candidate, '/teams')).data, []);
        assert.equal((await call(candidate, `/teams/${project.id}/availability`)).status, 404);
        assert.equal((await call(candidate, `/teams/${project.id}/meetings`)).status, 404);
        await models.TeamUpMembership.create({ projectId: project.id, studentId: candidate.student, roleId: project.roles[0].id });
        const edited = { ...announcement, roles: [{ ...announcement.roles[0], id: project.roles[0].id }] };
        assert.equal((await call(owner, `/projects/${project.id}`, 'PATCH', { ...edited, maxTeamSize: 1 })).status, 409);
        assert.equal((await call(owner, `/projects/${project.id}`, 'PATCH', { ...edited, roles: [] })).status, 409);
        const change = await call(owner, `/projects/${project.id}`, 'PATCH', { ...edited, title: 'Updated robotics lab' });
        assert.equal(change.status, 200);
        assert.equal(change.data.roles[0].id, project.roles[0].id);
        assert.deepEqual((await call(candidate, '/teams')).data, [{
            id: project.id, title: 'Updated robotics lab', category: 'ACADEMIC', status: 'OPEN',
            maxTeamSize: 4, remaining: 2, isOwner: false, acceptedCount: 2, memberInitials: ['O', 'C'], nextMeeting: null,
        }]);
        const result = (await call(candidate, `/teams/${project.id}/availability?from=${day}`)).data;
        assert.equal(result.memberCount, 2);
        assert.equal(result.title, 'Updated robotics lab');
        assert.equal(result.missingSchedules, false);
        assert.equal(result.missingDeclarations, false);
        assert.deepEqual(result.days[0].intervals, [{ start: clock('16:00'), end: clock('16:30') }, { start: clock('17:00'), end: clock('20:00') }]);
        assert.doesNotMatch(JSON.stringify(result), /Candidate|scheduleType|studentId|courseRecords/);
        await Schedule.updateOne({ studentId: candidate.student }, { state: 'DRAFT' });
        const unknown = (await call(owner, `/teams/${project.id}/availability?from=${day}`)).data;
        assert.equal(unknown.days[0].status, 'UNKNOWN');
        assert.equal(unknown.missingSchedules, true);
        assert.equal(unknown.missingDeclarations, false);
        assert.equal((await call(owner, `/teams/${project.id}/meetings`, 'POST', meeting('17:00', '18:00'))).status, 409);
        await Schedule.updateOne({ studentId: candidate.student }, { state: 'PROCESSED' });
    });

    await t.test('182 rejects conflicts and serializes concurrent bookings across teams', async () => {
        const team = `/teams/${project.id}/meetings`;
        assert.equal((await call(candidate, team, 'POST', meeting('17:00', '18:00'))).status, 403);
        assert.equal((await call(owner, team, 'POST', meeting('16:15', '16:45'))).status, 409);
        const second = (await call(otherOwner, '/projects', 'POST', { ...announcement, title: 'Other team' })).data;
        await models.TeamUpMembership.create({ projectId: second.id, studentId: candidate.student, roleId: second.roles[0].id });
        const other = `/teams/${second.id}/meetings`;
        const writes = await Promise.all([call(owner, team, 'POST', meeting('17:00', '18:00')),
            call(otherOwner, other, 'POST', meeting('17:30', '18:30'))]);
        assert.deepEqual(writes.map(item => item.status).sort(), [201, 409], JSON.stringify(writes));
        const firstWon = writes[0].status === 201;
        const manager = firstWon ? owner : otherOwner;
        const path = firstWon ? team : other;
        const { id } = (firstWon ? writes[0] : writes[1]).data;
        assert.equal((await call(candidate, path)).data.meetings[0].id, id);
        const teamId = firstWon ? project.id : second.id;
        assert.equal((await call(candidate, '/teams')).data.find(item => item.id === teamId).nextMeeting.id, id);
        const availability = `/teams/${teamId}/availability?from=${day}`;
        assert.equal((await call(candidate, `${availability}&meetingId=${id}`)).status, 403);
        const standard = (await call(manager, availability)).data.days[0].intervals;
        const rescheduling = (await call(manager, `${availability}&meetingId=${id}`)).data.days[0].intervals;
        assert.ok(rescheduling.some(interval => interval.start <= clock('17:30') && interval.end >= clock('18:00')));
        assert.ok(!standard.some(interval => interval.start <= clock('17:30') && interval.end >= clock('18:00')));

        assert.equal((await call(hidden, path)).status, 404);
        assert.equal((await call(manager, `${path}/${id}`, 'PATCH', meeting('18:00', '19:00'))).status, 200);
        const reminderTime = new Date(new Date(clock('18:00')).getTime() - 15 * 60_000);
        await deliverTeamUpMeetingReminders(reminderTime);
        await deliverTeamUpMeetingReminders(reminderTime);
        const reminder = { type: 'TEAMUP_MEETING_REMINDER', relatedEntityId: teamId };
        assert.equal(await Notification.countDocuments({ ...reminder, recipientUserId: candidate.user }), 1);
        assert.equal(await Notification.countDocuments({ ...reminder, recipientUserId: manager.user }), 1);
        assert.equal(await Notification.countDocuments({ ...reminder, recipientUserId: hidden.user }), 0);
        assert.equal((await call(manager, `${path}/${id}/cancel`, 'POST')).data.status, 'CANCELLED');
        await deliverTeamUpMeetingReminders(reminderTime);
        assert.equal(await Notification.countDocuments({ ...reminder, recipientUserId: candidate.user }), 1);
        assert.equal(await Notification.countDocuments({ type: 'TEAMUP_MEETING_CHANGED', relatedEntityId: teamId, recipientUserId: candidate.user }), 3);
        assert.equal((await call(manager, `${path}/${id}/cancel`, 'POST')).status, 409);
        assert.deepEqual((await models.TeamUpMeetingEvent.find({ meetingId: id }).sort({ revision: 1 }).lean()).map(event => event.type),
            ['CREATED', 'RESCHEDULED', 'CANCELLED']);
        assert.equal((await call(owner, `/projects/${project.id}/close`, 'POST')).data.status, 'CLOSED');
        assert.deepEqual((await call(owner, '/projects/summary')).data, { total: 1, recruiting: 0, closed: 1 });
        assert.equal((await call(candidate, '/projects?search=Updated%20robotics')).data.total, 0);
        assert.equal((await call(candidate, `/projects/${project.id}`)).status, 200);
        assert.equal(await models.TeamUpMembership.countDocuments({ projectId: project.id }), 2);
    });
    await t.test('termless recruitment feeds the shared roster, meeting validation, notifications and task permissions', async () => {
        const { termId: legacyTermId, ...input } = announcement;
        assert.equal(legacyTermId, String(termId));
        const created = await call(owner, '/projects', 'POST', { ...input, category: 'PERSONAL', title: 'Termless integration studio' });
        assert.equal(created.status, 201);
        const target = created.data;
        assert.equal(target.termId, null);
        assert.equal((await call(candidate, '/projects?search=Termless%20integration')).data.projects[0].id, target.id);
        const projectPath = `/projects/${target.id}`;
        const teamPath = `/teams/${target.id}`;
        const application = await call(candidate, `${projectPath}/applications`, 'POST', {
            roleId: target.roles[0].id, message: 'Experience building studio prototypes.',
        });
        assert.equal(application.status, 201);
        assert.equal((await call(owner, `${teamPath}/availability?from=${day}`)).data.memberCount, 1);
        assert.equal((await call(candidate, `${projectPath}/applications`)).status, 403);
        const decision = `${projectPath}/applications/${application.data.id}/decision`;
        const booked = await call(owner, `${teamPath}/meetings`, 'POST', meeting('16:15', '16:45'));
        assert.equal(booked.status, 201);
        assert.equal((await call(owner, decision, 'POST', { decision: 'ACCEPTED' })).status, 409);
        assert.equal((await call(owner, `${teamPath}/meetings/${booked.data.id}`, 'PATCH', meeting('17:15', '17:45'))).status, 200);
        assert.equal((await call(owner, decision, 'POST', { decision: 'ACCEPTED' })).status, 200);
        const roster = (await call(candidate, `${teamPath}/members`)).data;
        const assigned = roster.find(member => member.isMe);
        assert.equal(roster.length, 2);
        assert.equal((await call(owner, projectPath)).data.remaining, target.remaining - 1);
        const availability = (await call(owner, `${teamPath}/availability?from=${day}`)).data;
        assert.equal(availability.memberCount, 2);
        assert.deepEqual(availability.days[0].intervals[0], { start: clock('16:00'), end: clock('16:30') });
        assert.equal((await call(candidate, `${teamPath}/meetings`, 'POST', meeting('18:00', '18:30'))).status, 403);
        const confirmed = await call(owner, `${teamPath}/meetings`, 'POST', meeting('18:00', '18:30'));
        assert.equal(confirmed.status, 201);
        assert.ok((await call(candidate, `${teamPath}/meetings`)).data.meetings.some(item => item.id === confirmed.data.id));
        const notified = await Notification.find({ relatedEntityId: target.id, recipientUserId: candidate.user }).distinct('type');
        assert.ok(notified.includes('TEAMUP_APPLICATION_DECIDED'));
        assert.ok(notified.includes('TEAMUP_MEETING_CHANGED'));
        const work = `${teamPath}/work-items`;
        const task = await call(owner, work, 'POST', { kind: 'TASK', title: 'Prototype', deadline: clock('20:00'),
            assigneeMembershipId: assigned.id, milestoneId: null });
        assert.equal(task.status, 201);
        assert.equal((await call(hidden, `${work}/${task.data.id}/status`, 'PATCH', { status: 'DONE' })).status, 404);
        assert.equal((await call(candidate, `${work}/${task.data.id}/status`, 'PATCH', { status: 'DONE' })).status, 200);
        assert.equal((await call(owner, work)).data[0].status, 'DONE');
        for (const id of [booked.data.id, confirmed.data.id]) {
            assert.equal((await call(owner, `${teamPath}/meetings/${id}/cancel`, 'POST')).status, 200);
        }
        await call(owner, projectPath + '/close', 'POST');
    });

    await t.test('172 filters vacancies in MongoDB before counting and pagination, including reopened roles', async () => {
        const payload = { ...announcement, category: 'HACKATHON', maxTeamSize: 5 };
        const create = async (title, roles = [{ ...announcement.roles[0], openings: 1 }], maxTeamSize = 5) =>
            (await call(otherOwner, '/projects', 'POST', { ...payload, title: `Vacancy audit ${title}`, roles, maxTeamSize })).data;
        const empty = await create('no roles', []);
        const zero = await create('zero seats', [{ ...announcement.roles[0], openings: 0 }]);
        const exhausted = await create('all advertised seats occupied');
        const full = await create('full team', announcement.roles, 3);
        for (const target of [exhausted, full]) {
            await models.TeamUpMembership.create({ projectId: target.id, studentId: candidate.student, roleId: target.roles[0].id });
        }
        await models.TeamUpMembership.create({ projectId: full.id, studentId: otherMajor.student, roleId: full.roles[0].id });
        const expired = await create('expired');
        await models.TeamUpProject.updateOne({ _id: expired.id }, { deadline: new Date(0) });
        const closed = await create('closed');
        await call(otherOwner, `/projects/${closed.id}/close`, 'POST');
        for (let index = 0; index < 13; index++) await create(`open ${index}`);
        const search = '/projects?scope=open&category=HACKATHON&search=Vacancy%20audit';
        const first = (await call(candidate, search)).data;
        const second = (await call(candidate, search + '&page=2')).data;
        assert.equal(first.total, 13);
        assert.equal(second.total, 13);
        assert.equal(first.projects.length, 12);
        assert.equal(second.projects.length, 1);
        assert.equal(new Set([...first.projects, ...second.projects].map(item => item.id)).size, 13);
        for (const [target, expected] of [[empty, 'NO_VACANCIES'], [zero, 'NO_VACANCIES'], [exhausted, 'NO_VACANCIES'],
            [full, 'FULL'], [expired, 'EXPIRED'], [closed, 'CLOSED']]) {
            assert.equal((await call(otherOwner, `/projects/${target.id}`)).data.status, expected);
            if (target.roles.length) assert.equal((await call(otherOwner,
                `/projects/${target.id}/recommendations/teammates?roleId=${target.roles[0].id}`)).status, 409);
        }
        const ownerFilter = '/projects?scope=owned&recruitment=recruiting&category=HACKATHON&search=Vacancy%20audit';
        assert.equal((await call(otherOwner, ownerFilter)).data.total, 13);
        const roster = (await call(candidate, `/teams/${exhausted.id}/members`)).data;
        const member = roster.find(item => item.isMe);
        assert.equal((await call(candidate, `/teams/${exhausted.id}/members/${member.id}/end`, 'POST')).status, 200);
        assert.equal((await call(candidate, search)).data.total, 14);
        const fullRoster = (await call(otherOwner, `/teams/${full.id}/members`)).data;
        const removed = fullRoster.find(item => !item.isOwner);
        assert.equal((await call(otherOwner, `/teams/${full.id}/members/${removed.id}/end`, 'POST')).status, 200);
        assert.equal((await call(otherOwner, ownerFilter)).data.total, 15);
        const closedMember = await models.TeamUpMembership.create({ projectId: closed.id, studentId: hidden.student, roleId: closed.roles[0].id });
        assert.equal((await call(otherOwner, `/teams/${closed.id}/members/${closedMember.id}/end`, 'POST')).status, 200);
        const edit = await call(otherOwner, `/projects/${closed.id}`, 'PATCH', {
            ...payload, title: closed.title, roles: [{ ...announcement.roles[0], id: closed.roles[0].id, openings: 1 }],
        });
        assert.equal(edit.status, 200);
        assert.equal(edit.data.status, 'CLOSED');
        assert.equal((await call(candidate, search)).data.total, 15);

        const shared = await create('shared capacity',
            [{ ...announcement.roles[0], openings: 3 }, { ...announcement.roles[0], title: 'Designer', openings: 3 }], 4);
        assert.equal(shared.remaining, 3);
        assert.equal(shared.roles.reduce((sum, role) => sum + role.remaining, 0), 6);
        assert.equal((await call(otherOwner, '/projects', 'POST', { ...payload, roles: [
            { ...announcement.roles[0], openings: 6 },
        ] })).status, 400);
    });

    await t.test('173–174 exclude rounded zeroes before limits and preserve low matches, aliases, original labels and gaps', async () => {
        const ownerProfile = (await call(otherOwner, '/profile/me')).data;
        await call(otherOwner, '/profile/me', 'PUT', { ...ownerProfile, availability: [] });
        const quiet = { ...profile, skills: [' JS ', 'JavaScript'], preferredRoles: ['Web Development'],
            interests: ['Audit interest'], availability: [], discoverable: true };
        await call(candidate, '/profile/me', 'PUT', quiet);
        const saved = (await call(candidate, '/profile/me')).data;
        assert.deepEqual(saved.skills, ['JS', 'JavaScript']);
        const noCriteria = { majors: [], minimumSemester: null, completedCourses: [] };
        const mismatch = { ...announcement.roles[0], title: 'Cellist', requiredSkills: ['Cello'], preferredSkills: [] };
        const scope = { ...announcement, interests: [], criteria: noCriteria, category: 'COMPETITION' };
        const create = (title, roles, extra = {}) => call(otherOwner, '/projects', 'POST', { ...scope, title, roles, ...extra });
        for (let index = 0; index < 13; index++) await create(`Zero audit ${index}`, [mismatch]);
        const zeroResult = (await call(candidate, '/recommendations/projects')).data;
        assert.deepEqual(zeroResult, []);
        assert.equal((await call(candidate, '/projects?search=Zero%20audit')).data.total, 13);
        const positive = (await create('Low audit match', [mismatch, { ...mismatch, title: 'Frontend Developer', openings: 1,
            requiredSkills: ['JS', 'JavaScript', 'React'] }], { criteria: { ...noCriteria, majors: ['DMET'] } })).data;
        const justInterests = (await create('Interest audit match', [mismatch, { ...mismatch, title: 'Pianist' }], { interests: ['Audit interest'] })).data;
        const peer = (await create('Second interest audit match', [mismatch], { interests: ['Audit interest'] })).data;
        const results = (await call(candidate, '/recommendations/projects')).data;
        assert.deepEqual(results.map(item => item.id), [positive.id, ...[justInterests.id, peer.id].sort()]);
        assert.equal(results[0].score, 30);
        assert.deepEqual(results[0].recommendation.factors.skills, { value: 0.5, matched: ['JS'], missing: ['React'] });
        assert.equal(results[0].recommendation.role, 'Frontend Developer');
        assert.equal(results[0].recommendation.academicEligible, false);
        assert.deepEqual(results[0].recommendation.missingRequirements, ['Eligible major', 'React']);
        assert.equal(results[0].recommendation.factors.availability.value, null);
        assert.equal(results.at(-1).score, 15);
        const tied = results.find(item => item.id === justInterests.id);
        assert.equal(tied.recommendation.id, justInterests.roles.map(role => role.id).sort()[0]);
        assert.deepEqual((await call(candidate, '/recommendations/projects')).data, results);
        await models.TeamUpMembership.create({ projectId: positive.id, studentId: otherMajor.student,
            roleId: positive.roles.find(role => role.title === 'Frontend Developer').id });
        assert.ok(!(await call(candidate, '/recommendations/projects')).data.some(item => item.id === positive.id));
        const endpoint = `/projects/${justInterests.id}/recommendations/teammates?roleId=${justInterests.roles[0].id}`;
        const candidates = (await call(otherOwner, endpoint)).data;
        assert.deepEqual(candidates.map(item => item.id), [String(candidate.student)]);
        assert.equal(candidates[0].score, 10);
        assert.deepEqual(candidates[0].factors.required.missing, ['Cello']);
        await User.updateOne({ _id: candidate.user }, { accountStatus: 'INACTIVE' });
        assert.deepEqual((await call(otherOwner, endpoint)).data, []);
        await User.updateOne({ _id: candidate.user }, { accountStatus: 'ACTIVE' });
        await call(candidate, '/profile/me', 'PUT', profile);
        await call(otherOwner, '/profile/me', 'PUT', ownerProfile);
    });

    await t.test('173 uses catalogued verified completion, not in-progress or self-reported coursework', async () => {
        const mapped = oid();
        await Course.collection.insertOne({ _id: mapped, courseCode: 'CSEN603', name: 'Software Engineering' });
        const candidateRecord = await Student.findById(candidate.student).lean();
        const original = (await call(candidate, '/profile/me')).data;
        await call(candidate, '/profile/me', 'PUT', { ...original, skills: [], interests: [], availability: [], discoverable: true,
            experience: 'Self-reported JavaScript and Software Engineering' });
        const target = (await call(otherOwner, '/projects', 'POST', { ...announcement, interests: [],
            criteria: { majors: ['CS'], minimumSemester: null, completedCourses: [] },
            roles: [{ ...announcement.roles[0], requiredSkills: ['JavaScript'], preferredSkills: [] }],
        })).data;
        const endpoint = `/projects/${target.id}/recommendations/teammates?roleId=${target.roles[0].id}`;
        for (const status of ['in_progress', 'completed']) {
            await Student.collection.updateOne({ _id: candidate.student }, { $set: { courseRecords: [{ courseId: mapped, status, grade: 'A' }] } });
            const response = await call(otherOwner, endpoint);
            const match = response.data.find(item => item.id === String(candidate.student));
            if (status === 'in_progress') assert.equal(match, undefined);
            else {
                assert.equal(match.score, 20);
                assert.deepEqual(match.factors.academic, { value: 1 });
                assert.doesNotMatch(JSON.stringify(match), /CSEN603|grade|courseRecords|assignedSlotIds/);
            }
        }
        await Student.collection.updateOne({ _id: candidate.student }, { $set: { courseRecords: candidateRecord.courseRecords } });
        await call(candidate, '/profile/me', 'PUT', original);
    });

    await t.test('173–177 enforce verified course eligibility for Normal and Advising students', async () => {
        const target = (await call(otherOwner, '/projects', 'POST', { ...announcement, title: 'Verified coursework gate' })).data;
        const projectPath = `/projects/${target.id}`;
        const roleId = target.roles[0].id;
        const recommendations = `${projectPath}/recommendations/teammates?roleId=${roleId}`;
        const invite = person => call(otherOwner, `${projectPath}/invitations`, 'POST', { studentId: String(person.student), roleId });
        for (const person of [hidden, candidate]) {
            const selector = { _id: person.student };
            const { courseRecords } = await Student.findById(person.student).lean();
            const saved = (await call(person, '/profile/me')).data;
            const apply = () => call(person, `${projectPath}/applications`, 'POST', { roleId, message: 'I have relevant experience.' });
            const findMatch = async () => (await call(otherOwner, recommendations)).data.find(item => item.id === String(person.student));
            const failed = [{ courseId, status: 'failed' }];
            try {
                assert.equal((await call(person, '/profile/me', 'PUT', { ...profile, experience: 'I studied CS501.' })).status, 200);
                await Student.collection.updateOne(selector, { $set: { courseRecords: failed } });
                assert.equal(await findMatch(), undefined);
                assert.equal((await apply()).status, 403);
                assert.equal((await invite(person)).status, 409);

                await Student.collection.updateOne(selector, { $set: { courseRecords } });
                const match = await findMatch();
                assert.equal(match.factors.academic.value, 1);
                const { experience, ...verifiedResponse } = match;
                assert.equal(experience, 'I studied CS501.');
                assert.doesNotMatch(JSON.stringify(verifiedResponse), /CS501|grade|courseRecords|assignedSlotIds/);
                const application = await apply();
                const invitation = await invite(person);
                assert.equal(application.status, 201);
                assert.equal(invitation.status, 201);

                await Student.collection.updateOne(selector, { $set: { courseRecords: failed } });
                const applicationDecision = `${projectPath}/applications/${application.data.id}/decision`;
                const invitationDecision = `/invitations/${invitation.data.id}/decision`;
                assert.equal((await call(otherOwner, applicationDecision, 'POST', { decision: 'ACCEPTED' })).status, 409);
                assert.equal((await call(person, invitationDecision, 'POST', { decision: 'ACCEPTED' })).status, 409);
                assert.equal(await models.TeamUpMembership.countDocuments({ projectId: target.id, studentId: person.student }), 0);
                assert.equal((await models.TeamUpApplication.findById(application.data.id)).status, 'PENDING');
                assert.equal((await models.TeamUpInvitation.findById(invitation.data.id)).status, 'PENDING');
            } finally {
                await Student.collection.updateOne(selector, { $set: { courseRecords } });
                await call(person, '/profile/me', 'PUT', saved);
            }
        }
        assert.equal((await call(otherOwner, projectPath + '/close', 'POST')).status, 200);
    });

    await t.test('181–182 incomplete academic assignments invalidate fresh booking and rescheduling', async () => {
        const target = (await call(otherOwner, '/projects', 'POST', { ...announcement, title: 'Schedule quality audit' })).data;
        const path = `/teams/${target.id}`;
        const initial = await call(otherOwner, `${path}/availability?from=${day}`);
        assert.equal(initial.data.days[0].status, 'AVAILABLE'); // Visible schedule, zero course assignments.
        const first = await call(otherOwner, `${path}/meetings`, 'POST', meeting('17:00', '17:30'));
        assert.equal(first.status, 201);
        const schedule = { studentId: otherOwner.student, academicTermId: termId };
        assert.equal((await call(otherOwner, `${path}/meetings`, 'POST', meeting('18:00', '17:30'))).status, 400);
        assert.equal((await call(otherOwner, `${path}/meetings`, 'POST', meeting('19:45', '20:15'))).status, 409);
        assert.equal((await call(hidden, `${path}/meetings`, 'POST', meeting('18:00', '18:30'))).status, 403);
        assert.equal((await call(hidden, `${path}/meetings/${first.data.id}/cancel`, 'POST')).status, 403);
        const affected = [
            { courseOfferingId: offeringId, assignedSlotIds: [] },
            { courseOfferingId: oid(), assignedSlotIds: [slotId] },
            { courseOfferingId: offeringId, assignedSlotIds: [oid()] },
        ];
        for (const assignment of affected) {
            await Schedule.collection.updateOne(schedule, { $set: { courseAssignments: [assignment] } });
            const unavailable = await call(otherOwner, `${path}/availability?from=${day}`);
            assert.equal(unavailable.data.days[0].status, 'UNKNOWN');
            assert.equal(unavailable.data.missingSchedules, true);
            assert.equal((await call(otherOwner, `${path}/meetings`, 'POST', meeting('18:00', '18:30'))).status, 409);
            assert.equal((await call(otherOwner, `${path}/meetings/${first.data.id}`, 'PATCH', meeting('18:00', '18:30'))).status, 409);
        }
        const offering = await CourseOffering.findById(offeringId).lean();
        await CourseOffering.collection.updateOne({ _id: offeringId, 'slots._id': slotId }, { $set: { 'slots.$.endTime': '15:00' } });
        await Schedule.collection.updateOne(schedule, { $set: { courseAssignments: [{ courseOfferingId: offeringId, assignedSlotIds: [slotId] }] } });
        assert.equal((await call(otherOwner, `${path}/availability?from=${day}`)).data.days[0].status, 'UNKNOWN');
        assert.deepEqual((await call(otherOwner, `${path}/meetings`)).data.meetings, [first.data]);
        const suggested = await call(otherOwner, `/projects/${target.id}/recommendations/teammates?roleId=${target.roles[0].id}`);
        assert.ok(suggested.data.length && suggested.data.every(item => item.factors.availability.value === null));
        await CourseOffering.collection.updateOne({ _id: offeringId }, { $set: { slots: offering.slots } });
        const visible = await call(otherOwner, `${path}/availability?from=${day}`);
        assert.doesNotMatch(JSON.stringify(visible.data), /courseOfferingId|assignedSlotIds|studentId/);
        await Schedule.collection.updateOne(schedule, { $set: { courseAssignments: [] } });
        assert.equal((await call(otherOwner, `${path}/meetings/${first.data.id}/cancel`, 'POST')).status, 200);
        const released = (await call(otherOwner, `${path}/availability?from=${day}`)).data.days[0].intervals;
        assert.ok(released.some(interval => interval.start <= clock('17:00') && interval.end >= clock('17:30')));
    });

    await t.test('170, 181 and 182 use meeting dates independently of legacy terms and verify exact evening minutes', async () => {
        const { termId: legacyTermId, ...withoutTerm } = announcement;
        assert.equal(legacyTermId, String(termId));
        const futureTerm = oid();
        await AcademicTerm.collection.insertOne({
            _id: futureTerm, academicYear: '2027/2028', season: 'WINTER',
            termStartDate: new Date(`${addDays(today, 100)}T00:00:00Z`),
            termEndDate: new Date(`${addDays(today, 130)}T00:00:00Z`),
        });
        const legacy = await call(owner, '/projects', 'POST', { ...announcement, termId: String(futureTerm), title: 'Legacy term project' });
        assert.equal(legacy.status, 201);
        const legacyPath = `/teams/${legacy.data.id}`;
        const legacyDefault = await call(owner, `${legacyPath}/availability`);
        assert.equal(legacyDefault.data.from, today);
        assert.equal(legacyDefault.data.termId, String(futureTerm));
        assert.equal(legacyDefault.data.memberCount, 1);
        const preserved = await call(owner, `/projects/${legacy.data.id}`, 'PATCH', { ...withoutTerm, title: 'Legacy updated' });
        assert.equal(preserved.data.termId, String(futureTerm));
        const outside = await call(owner, `${legacyPath}/availability?from=${addDays(today, 50)}`);
        assert.equal(outside.data.outsideAcademicTerms, true);
        assert.ok(outside.data.days.every(item => item.status === 'UNKNOWN'));
        assert.equal(outside.data.missingSchedules, false);

        const active = `/teams/${project.id}`;
        const evening = [{ day: dayNumber, start: '20:04', end: '22:04' }];
        await call(owner, '/profile/me', 'PUT', { ...profile, availability: evening });
        await call(candidate, '/profile/me', 'PUT', { ...profile, availability: [] });
        const missing = await call(owner, `${active}/availability?from=${day}`);
        assert.equal(missing.data.missingDeclarations, true);
        assert.equal(missing.data.missingSchedules, false);
        assert.equal(missing.data.days[0].status, 'UNKNOWN');
        await call(candidate, '/profile/me', 'PUT', profile);
        const noOverlap = await call(owner, `${active}/availability?from=${day}`);
        assert.equal(noOverlap.data.days[0].status, 'UNAVAILABLE');
        assert.equal(noOverlap.data.missingDeclarations, false);

        await call(candidate, '/profile/me', 'PUT', { ...profile, availability: evening });
        assert.deepEqual((await call(candidate, `${active}/availability?from=${day}`)).data.days[0].intervals,
            [{ start: clock('20:04'), end: clock('22:04') }]);
        await call(candidate, '/profile/me', 'PUT', profile);
        assert.equal((await call(owner, `${active}/meetings`, 'POST', meeting('20:04', '20:34'))).status, 409);
        await call(candidate, '/profile/me', 'PUT', { ...profile, availability: evening });
        const legacyRole = preserved.data.roles[0].id;
        const legacyScores = `/projects/${legacy.data.id}/recommendations/teammates?roleId=${legacyRole}`;
        const legacyMatch = (await call(owner, legacyScores)).data.find(item => item.id === String(candidate.student));
        assert.equal(legacyMatch.factors.availability.minutes, 120);
        assert.equal(legacyMatch.factors.availability.unknownDays, 0);
        await call(candidate, '/profile/me', 'PUT', profile);
        const solo = await call(candidate, '/projects', 'POST', { ...withoutTerm, title: 'Studio afternoon', category: 'PERSONAL' });
        assert.equal(solo.status, 201);
        assert.equal(solo.data.termId, null);
        const termlessAcademic = await call(candidate, '/projects', 'POST', { ...withoutTerm, title: 'Independent coursework' });
        assert.equal(termlessAcademic.status, 201);
        assert.deepEqual(termlessAcademic.data.criteria, announcement.criteria);
        await call(candidate, '/profile/me', 'PUT', { ...profile, availability: evening });
        const soloPath = `/teams/${solo.data.id}`;
        const booked = await call(candidate, `${soloPath}/meetings`, 'POST', meeting('20:04', '20:34'));
        assert.equal(booked.status, 201);
        assert.deepEqual((await call(candidate, `${soloPath}/meetings`)).data.meetings, [booked.data]);
        assert.equal((await call(candidate, '/projects?scope=owned&recruitment=recruiting')).data.total, 2);
        assert.equal((await call(candidate, '/projects?scope=owned&recruitment=closed')).data.total, 0);
        await AcademicTerm.collection.insertOne({
            academicYear: '2026/2027', season: 'SPRING',
            termStartDate: new Date(`${addDays(day, 1)}T00:00:00Z`),
            termEndDate: new Date(`${addDays(day, 8)}T00:00:00Z`),
        });
        const overlapping = await call(candidate, `${soloPath}/availability?from=${day}`);
        assert.equal(overlapping.data.outsideAcademicTerms, false);
        assert.equal(overlapping.data.missingSchedules, true);
        assert.equal(overlapping.data.days[0].status, 'AVAILABLE');
        assert.equal(overlapping.data.days[1].status, 'UNKNOWN');
        const partial = (await call(owner, legacyScores)).data.find(item => item.id === String(candidate.student));
        assert.deepEqual(partial.factors.availability, { value: 0.5, minutes: 90, unknownDays: 5 });


    });

});
