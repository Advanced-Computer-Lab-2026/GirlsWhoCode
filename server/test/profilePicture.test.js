import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { requireCsrfToken } from '../src/middleware/csrfProtection.js';
import authRoutes from '../src/routes/auth.routes.js';
import profileRoutes from '../src/routes/profile.routes.js';
import { maxPictureBytes, normalizeProfilePhoto } from '../src/services/profilePicture.js';

const coordinator = '1'.repeat(24);
const otherCoordinator = '2'.repeat(24);
const advisor = '3'.repeat(24);
const inactive = '4'.repeat(24);
const administrator = '5'.repeat(24);
const normalStudent = '6'.repeat(24);
const advisingStudent = '7'.repeat(24);
const roles = new Map([
    [coordinator, 'COORDINATOR'], [otherCoordinator, 'COORDINATOR'], [advisor, 'ADVISOR'],
    [administrator, 'ADMINISTRATOR'], [normalStudent, 'STUDENT'], [advisingStudent, 'STUDENT'],
    [inactive, 'COORDINATOR'],
]);
const source = { create: { width: 32, height: 48, channels: 3, background: '#a97a51' } };

test('validates decoded JPEG, PNG and WebP and produces a bounded WebP thumbnail', async () => {
    for (const [format, mime] of [['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']]) {
        const original = await sharp(source).toFormat(format).toBuffer();
        const picture = await normalizeProfilePhoto(original, mime);
        assert.match(picture, /^data:image\/webp;base64,/);
        const thumbnail = await sharp(Buffer.from(picture.split(',')[1], 'base64')).metadata();
        assert.deepEqual([thumbnail.format, thumbnail.width, thumbnail.height], ['webp', 384, 384]);
    }
    const png = await sharp(source).png().toBuffer();
    assert.equal(await normalizeProfilePhoto(png, 'image/jpeg'), null);
    assert.equal(await normalizeProfilePhoto(png.subarray(0, 55), 'image/png'), null);
    assert.equal(await normalizeProfilePhoto(Buffer.from('<svg/>'), 'image/png'), null);
});

test('picture routes enforce session ownership, role, CSRF, and size and persist replacement and removal', async t => {
    const accounts = new Map([...roles].map(([id, role]) => [id, {
        _id: id,
        fullName: 'Fixture Account',
        gucEmail: `${id}@guc.edu.eg`,
        role,
        accountStatus: id === inactive ? 'INACTIVE' : 'ACTIVE',
    }]));
    const query = value => ({
        select() { return this; },
        populate() { return this; },
        lean: async () => value,
        then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
    });
    t.mock.method(Student, 'findOne', ({ userId }) => query({
        _id: userId,
        studentType: userId === advisingStudent ? 'ADVISING' : 'NORMAL',
        studentNumber: '64-12345',
        major: 'CS',
        currentSemester: 6,
        academicStanding: 'probation',
        workflowStatus: 'draft',
        assignedAdvisorId: userId === advisingStudent ? { fullName: 'Advisor Fixture', gucEmail: 'advisor@guc.edu.eg' } : null,
    }));
    t.mock.method(User, 'findById', id => query(accounts.get(id)));
    t.mock.method(User, 'findOneAndUpdate', (filter, update) => {
        const account = accounts.get(filter._id);
        assert.deepEqual(filter, { _id: filter._id, accountStatus: 'ACTIVE' });
        assert.equal(account.accountStatus, 'ACTIVE');
        assert.deepEqual(Object.keys(update.$unset ?? update.$set), ['profilePicture']);
        if (update.$unset) delete account.profilePicture;
        else account.profilePicture = update.$set.profilePicture;
        return query({ _id: filter._id });
    });

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        req.session = { userId: req.get('X-Fixture-User'), csrfToken: 'fixture-token' };
        return ['PUT', 'DELETE'].includes(req.method) ? requireCsrfToken(req, res, next) : next();
    });
    app.use('/profile', profileRoutes);
    app.use('/auth', authRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    t.after(() => new Promise(resolve => server.close(resolve)));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const request = (method, path, { id = coordinator, body, type = 'application/json', token = 'fixture-token', expectedAccount } = {}) =>
        fetch(origin + path, { method, body, headers: {
            Origin: origin, 'X-Fixture-User': id, 'X-CSRF-Token': token, 'Content-Type': type,
            ...(expectedAccount && { 'X-Profile-Account': expectedAccount }),
        } });
    const picturePath = '/profile/me/picture';
    const preset = JSON.stringify({ preset: 'campus', userId: otherCoordinator });

    assert.equal((await request('PUT', picturePath, { id: '', body: preset })).status, 401);
    assert.equal((await request('PUT', picturePath, { id: inactive, body: preset })).status, 401);
    assert.equal((await request('PUT', picturePath, {
        id: advisor, body: preset, expectedAccount: accounts.get(coordinator).gucEmail,
    })).status, 403);
    assert.equal((await request('DELETE', picturePath, { token: 'missing' })).status, 403);
    assert.equal((await request('PUT', picturePath, { body: JSON.stringify({ preset: '../invalid' }) })).status, 400);
    assert.equal((await request('PUT', picturePath, { body: '<svg/>', type: 'image/svg+xml' })).status, 415);
    assert.equal((await request('PUT', picturePath, { body: Buffer.from('fake'), type: 'image/png' })).status, 422);
    assert.equal((await request('PUT', picturePath, { body: Buffer.alloc(maxPictureBytes + 1), type: 'image/png' })).status, 413);

    accounts.get(otherCoordinator).profilePicture = 'evergreen';
    const png = await sharp(source).png().toBuffer();
    assert.equal((await request('PUT', picturePath + '?zoom=4', { body: png, type: 'image/png' })).status, 400);
    for (const id of [coordinator, advisor, administrator, normalStudent, advisingStudent]) {
        const selected = await request('PUT', picturePath, { id, body: preset });
        assert.deepEqual((await selected.json()).data, { profilePicture: 'campus' });
        assert.equal(selected.headers.get('cache-control'), 'no-store');
        const isolated = await request('GET', '/profile/me', { id: otherCoordinator });
        assert.equal((await isolated.json()).data.profilePicture, 'evergreen');

        const replaced = await request('PUT', picturePath + '?zoom=2&horizontal=50&vertical=-25', {
            id, body: png, type: 'image/png', expectedAccount: accounts.get(id).gucEmail,
        });
        const { profilePicture } = (await replaced.json()).data;
        assert.match(profilePicture, /^data:image\/webp;base64,/);
        const profile = (await (await request('GET', '/profile/me', { id })).json()).data;
        const session = (await (await request('GET', '/auth/me', { id })).json()).data.user;
        assert.equal(profile.profilePicture, profilePicture);
        assert.equal(session.profilePicture, profilePicture);
        assert.equal(session.role, id === normalStudent ? 'NORMAL_STUDENT' : id === advisingStudent ? 'ADVISING_STUDENT' : roles.get(id));
        if (id === advisingStudent || id === normalStudent) {
            assert.deepEqual([profile.studentNumber, profile.major, profile.currentSemester, profile.academicStanding,
                profile.scheduleStatus, profile.assignedAdvisor?.gucEmail],
            ['64-12345', 'CS', 6, 'probation', 'draft', id === advisingStudent ? 'advisor@guc.edu.eg' : undefined]);
        }

        const removed = await request('DELETE', picturePath, { id });
        assert.deepEqual((await removed.json()).data, { profilePicture: null });
        assert.equal((await (await request('GET', '/auth/me', { id })).json()).data.user.profilePicture, null);
    }
    assert.equal(accounts.get(otherCoordinator).profilePicture, 'evergreen');
});
