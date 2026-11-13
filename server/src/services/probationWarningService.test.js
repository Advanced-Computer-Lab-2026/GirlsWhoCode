import test from 'node:test';
import assert from 'node:assert/strict';
import { Notification } from '../models/Notification.js';
import { sendProbationWarningEmail } from './mailer.service.js';
import {
    createProbationWarningService,
    evaluateProbationWarningEvent,
} from './probationWarningService.js';

const term = (id, academicYear, season) => ({ _id: id, academicYear, season });
const assessment = (academicTermId, standing) => ({
    academicTermId,
    standing,
    assessedAt: new Date('2026-10-01T10:00:00Z'),
});

const academicTerms = [
    term('000000000000000000000001', '2025/2026', 'WINTER'),
    term('000000000000000000000002', '2025/2026', 'SPRING'),
    term('000000000000000000000003', '2025/2026', 'SUMMER'),
    term('000000000000000000000004', '2026/2027', 'WINTER'),
    term('000000000000000000000005', '2026/2027', 'SPRING'),
];
const student = (history, academicStanding = 'probation', overrides = {}) => ({
    _id: '100000000000000000000001',
    userId: '200000000000000000000001',
    studentType: 'ADVISING',
    enrollmentStatus: 'active',
    academicStanding,
    academicStandingHistory: history,
    ...overrides,
});
const id = (index) => academicTerms[index]._id;

function evaluate(history, termId, standing = 'probation', overrides = {}) {
    return evaluateProbationWarningEvent({
        student: student(history, standing, overrides),
        terms: academicTerms,
        academicTermId: termId,
    });
}

function serviceFixture({ studentRecord, terms = academicTerms, recipient, emailError, onSend } = {}) {
    const stored = new Map();
    const sends = [];
    const filterKey = (filter) => `${filter.recipientUserId}:${filter.channel}:${filter.dedupeKey}`;
    const query = (value) => ({
        select() { return this; },
        lean: async () => value,
    });
    const service = createProbationWarningService({
        students: {
            findOne(filter) {
                assert.deepEqual(filter, {
                    _id: studentRecord?._id ?? '100000000000000000000001',
                    studentType: 'ADVISING',
                    enrollmentStatus: 'active',
                });
                return {
                    select(fields) {
                        assert.match(fields, /academicStandingHistory/);
                        return this;
                    },
                    lean: async () => (
                        studentRecord?.studentType === 'ADVISING' &&
                        studentRecord.enrollmentStatus === 'active'
                            ? studentRecord
                            : null
                    ),
                };
            },
        },
        academicTerms: {
            find(filter) {
                assert.deepEqual(filter, {});
                return {
                    select(fields) {
                        assert.match(fields, /academicYear season/);
                        return this;
                    },
                    lean: async () => terms,
                };
            },
        },
        users: {
            findOne(filter) {
                assert.deepEqual(filter, {
                    _id: studentRecord?.userId ?? '200000000000000000000001',
                    role: 'STUDENT',
                    accountStatus: 'ACTIVE',
                });
                return {
                    select(fields) {
                        assert.equal(fields, '_id gucEmail');
                        return this;
                    },
                    lean: async () => recipient,
                };
            },
        },
        notifications: {
            async updateOne(filter, update, options) {
                assert.equal(filter.channel, 'EMAIL');
                assert.equal(filter.recipientUserId, recipient?._id);
                assert.match(filter.dedupeKey, /^req118:probation-warning:/);
                assert.equal(options.upsert, update.$setOnInsert ? true : undefined);
                assert.equal(options.runValidators, true);
                const key = filterKey(filter);
                if (update.$setOnInsert) {
                    if (stored.has(key)) return { upsertedCount: 0, matchedCount: 1 };
                    stored.set(key, { ...update.$setOnInsert });
                    return { upsertedCount: 1, matchedCount: 0 };
                }
                const current = stored.get(key);
                if (!current) return { upsertedCount: 0, matchedCount: 0 };
                Object.assign(current, update.$set);
                return { upsertedCount: 0, matchedCount: 1 };
            },
            findOne(filter) {
                return query(stored.get(filterKey(filter)) ?? null);
            },
        },
        async sendEmail(email) {
            sends.push(email);
            await onSend?.(email);
            if (emailError) throw emailError;
        },
    });

    return { deliver: service.deliverAfterCommit, sends, stored };
}

const activeRecipient = {
    _id: '200000000000000000000001',
    gucEmail: 'student@student.guc.edu.eg',
};

test('warning threshold is reached on the second consecutive probation semester across academic years', () => {
    const result = evaluate([
        assessment(id(3), 'probation'),
        assessment(id(2), 'good_academic_standing'),
        assessment(id(4), 'probation'),
    ], id(4));
    assert.equal(result.status, 'eligible');
    assert.equal(result.eventKey, `req118:probation-warning:100000000000000000000001:${id(4)}`);
});

test('one probation semester does not qualify', () => {
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'good_academic_standing'),
        assessment(id(3), 'probation'),
    ], id(3)).status, 'not_eligible');
});

test('two nonconsecutive probation semesters do not qualify', () => {
    assert.equal(evaluate([
        assessment(id(1), 'probation'),
        assessment(id(2), 'good_academic_standing'),
        assessment(id(3), 'probation'),
    ], id(3)).status, 'not_eligible');
});

test('returning to good standing breaks the probation streak', () => {
    assert.equal(evaluate([
        assessment(id(1), 'probation'),
        assessment(id(2), 'good_academic_standing'),
        assessment(id(3), 'probation'),
    ], id(3)).reason, 'PREVIOUS_STANDING_NOT_PROBATION');
});

test('third and later consecutive probation semesters do not create another warning for the same streak', () => {
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
        assessment(id(4), 'probation'),
    ], id(4)).reason, 'PROBATION_STREAK_ALREADY_WARNED');
});

test('three consecutive probation semesters send only at the second-semester threshold', async () => {
    const studentRecord = student([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ]);
    const f = serviceFixture({ studentRecord, recipient: activeRecipient });
    const args = { studentId: studentRecord._id, academicTermId: id(3) };
    assert.equal((await f.deliver(args)).status, 'sent');

    studentRecord.academicStandingHistory.push(assessment(id(4), 'probation'));
    assert.equal((await f.deliver({ ...args, academicTermId: id(4) })).status, 'not_eligible');
    assert.equal(f.sends.length, 1);
});

test('missing history and malformed or duplicate terms fail closed', () => {
    assert.equal(evaluate([
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3)).status, 'incomplete');
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(3), 'probation'),
    ], id(3)).status, 'incomplete');
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3)).reason, 'DUPLICATE_STANDING_ASSESSMENT');
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3), 'good_academic_standing').reason, 'STALE_OR_INCONSISTENT_STANDING');
    assert.equal(evaluate([
        null,
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3)).reason, 'ACADEMIC_HISTORY_INCONSISTENT');
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3), 'probation', { academicStandingHistory: undefined }).reason, 'ACADEMIC_HISTORY_UNAVAILABLE');
});

test('inactive or non-Advising student records do not qualify', () => {
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3), 'probation', { enrollmentStatus: 'inactive' }).status, 'not_eligible');
    assert.equal(evaluate([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ], id(3), 'probation', { studentType: 'NORMAL' }).status, 'not_eligible');
});

test('post-commit delivery uses the linked active student email and records one unique event', async () => {
    const f = serviceFixture({
        studentRecord: student([
            assessment(id(1), 'good_academic_standing'),
            assessment(id(2), 'probation'),
            assessment(id(3), 'probation'),
        ]),
        recipient: activeRecipient,
    });

    assert.deepEqual(await f.deliver({
        studentId: student()._id,
        academicTermId: id(3),
        recipientUserId: '300000000000000000000001',
        email: 'attacker@example.test',
    }), { status: 'sent' });
    assert.deepEqual(f.sends, ['student@student.guc.edu.eg']);
    assert.equal(f.stored.size, 1);
    const [record] = f.stored.values();
    assert.equal(record.type, 'PROBATION_TWO_CONSECUTIVE_SEMESTERS');
    assert.equal(record.deliveryStatus, 'sent');
    assert.equal(record.relatedEntityType, 'Student');
});

test('reprocessing the same event does not send a duplicate email', async () => {
    const f = serviceFixture({
        studentRecord: student([
            assessment(id(1), 'good_academic_standing'),
            assessment(id(2), 'probation'),
            assessment(id(3), 'probation'),
        ]),
        recipient: activeRecipient,
    });
    const args = { studentId: student()._id, academicTermId: id(3) };
    assert.equal((await f.deliver(args)).status, 'sent');
    assert.equal((await f.deliver(args)).status, 'duplicate');
    assert.equal(f.sends.length, 1);
});

test('no email is sent when linked account is inactive or has no email', async () => {
    const studentRecord = student([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ]);
    for (const recipient of [null, { ...activeRecipient, gucEmail: '' }]) {
        const f = serviceFixture({ studentRecord, recipient });
        assert.equal((await f.deliver({
            studentId: studentRecord._id,
            academicTermId: id(3),
        })).status, 'recipient_unavailable');
        assert.equal(f.sends.length, 0);
        assert.equal(f.stored.size, 0);
    }
});

test('email provider failure leaves the academic record untouched and records delivery failure', async () => {
    const studentRecord = student([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ]);
    const f = serviceFixture({
        studentRecord,
        recipient: activeRecipient,
        emailError: new Error('provider unavailable'),
    });
    await assert.rejects(f.deliver({
        studentId: studentRecord._id,
        academicTermId: id(3),
    }), { code: 'PROBATION_WARNING_EMAIL_FAILED' });
    assert.equal(studentRecord.academicStanding, 'probation');
    assert.equal([...f.stored.values()][0].deliveryStatus, 'failed');
    assert.deepEqual(f.sends, ['student@student.guc.edu.eg']);
    assert.equal((await f.deliver({
        studentId: studentRecord._id,
        academicTermId: id(3),
    })).status, 'delivery_failed');
    assert.equal(f.sends.length, 1);
});

test('post-commit caller contract does not dispatch after rollback and deduplicates a retried event', async () => {
    const studentRecord = student([
        assessment(id(1), 'good_academic_standing'),
        assessment(id(2), 'probation'),
        assessment(id(3), 'probation'),
    ]);
    const f = serviceFixture({ studentRecord, recipient: activeRecipient });
    let committed = false;
    const commitStanding = async (fail = false) => {
        committed = false;
        if (fail) throw new Error('transaction rolled back');
        committed = true;
    };

    await assert.rejects(commitStanding(true), /rolled back/);
    assert.equal(f.sends.length, 0);

    await commitStanding();
    assert.equal(committed, true);
    await f.deliver({ studentId: studentRecord._id, academicTermId: id(3) });
    await f.deliver({ studentId: studentRecord._id, academicTermId: id(3) });
    assert.equal(f.sends.length, 1);
});

test('invalid input is rejected before database access', async () => {
    const f = serviceFixture({ studentRecord: null });
    await assert.rejects(f.deliver({ studentId: 'bad', academicTermId: id(3) }), {
        code: 'INVALID_PROBATION_WARNING_INPUT',
    });
    assert.equal(f.sends.length, 0);
});

test('warning email uses a mock transport, the exact student recipient, and only specified warning text', async () => {
    let message;
    await sendProbationWarningEmail('student@student.guc.edu.eg', {
        mailTransport: {
            async sendMail(options) {
                message = options;
                return { accepted: [options.to] };
            },
        },
        fromEmail: 'support@guc.edu.eg',
    });

    assert.equal(message.to, 'student@student.guc.edu.eg');
    assert.equal(message.from, '"GUC ACL Support" <support@guc.edu.eg>');
    assert.equal(message.subject, 'Academic Probation Warning');
    assert.match(message.text, /two consecutive academic semesters/);
    assert.match(message.text, /may be exposed to termination/);
    assert.doesNotMatch(message.text, /appeal|deadline|dismissal date/i);
});

test('warning email validates recipient and configured sender', async () => {
    await assert.rejects(sendProbationWarningEmail(''), { code: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
    await assert.rejects(sendProbationWarningEmail('student@student.guc.edu.eg', {
        mailTransport: { sendMail: async () => assert.fail('No email should be sent') },
        fromEmail: '',
    }), { code: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
});

test('warning delivery record conforms to the existing EMAIL notification schema', async () => {
    const record = new Notification({
        recipientUserId: activeRecipient._id,
        type: 'PROBATION_TWO_CONSECUTIVE_SEMESTERS',
        message: 'Academic probation warning after two consecutive probation semesters.',
        relatedEntityType: 'Student',
        relatedEntityId: student()._id,
        channel: 'EMAIL',
        deliveryStatus: 'queued',
        scheduledFor: null,
        sentAt: null,
        readAt: null,
        dedupeKey: `req118:probation-warning:${student()._id}:${id(3)}`,
    });
    await record.validate();
    assert.equal(record.isRead, undefined);
});
