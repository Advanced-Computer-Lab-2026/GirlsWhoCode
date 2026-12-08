import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MochiConversation } from '../src/models/MochiConversation.js';
import { createMochiHistoryService } from '../src/features/mochi/history/service.js';
import {
    MAX_CONVERSATION_BYTES, MAX_STORED_MESSAGES, mochiHistoryRepository,
} from '../src/features/mochi/history/repository.js';

const { BSON, ObjectId } = mongoose.mongo;
const owner = '100000000000000000000001';
const otherOwner = '100000000000000000000002';
const missing = '200000000000000000000001';
const timestamp = new Date('2026-12-06T12:00:00Z');
const reference = { resource: 'academic-record', recordId: missing, permission: 'read-record' };
const publicEntry = requestId => ({ requestId, provenance: { kind: 'public' } });
const protectedEntry = requestId => ({ requestId, provenance: { kind: 'protected', references: [reference] } });
const message = (number, extra = {}) => ({
    id: number.toString(16).padStart(24, '0'), role: 'assistant',
    content: `Reply ${number}`, createdAt: timestamp.toISOString(), ...extra,
});
const copy = row => BSON.deserialize(BSON.serialize(row));

function fixture(adapters = {}) {
    const rows = new Map();
    let writes = 0;
    function lookup(ownerId, id) {
        const row = rows.get(String(id));
        return row && row.ownerId.equals(ownerId) ? row : null;
    }
    const repository = {
        async create(ownerId) {
            const _id = new ObjectId();
            const row = { _id, ownerId, createdAt: timestamp, updatedAt: timestamp, messages: [] };
            rows.set(String(_id), row);
            return copy(row);
        },
        async findOwned(ownerId, id) {
            const row = lookup(ownerId, id);
            return row ? copy(row) : null;
        },
        async list(ownerId, cursor) {
            return [...rows.values()].filter(row => row.ownerId.equals(ownerId)
                && (!cursor || row.updatedAt < cursor.updatedAt
                    || (+row.updatedAt === +cursor.updatedAt && String(row._id) < String(cursor.id))))
                .sort((a, b) => +b.updatedAt - +a.updatedAt || String(b._id).localeCompare(String(a._id)))
                .slice(0, 21).map(copy);
        },
        async appendIfCurrent(ownerId, id, revision, { entry, updatedAt, historyRevision }) {
            // Model the native predicate and update as one memory operation.
            const row = lookup(ownerId, id);
            if (!row || String(row.historyRevision) !== String(revision)) return { matchedCount: 0 };
            const next = { ...row, messages: [...row.messages, entry], updatedAt, historyRevision };
            if (next.messages.length > MAX_STORED_MESSAGES || BSON.serialize(next).length > MAX_CONVERSATION_BYTES) {
                return { matchedCount: 0 };
            }
            rows.set(String(id), copy(next));
            writes += 1;
            return { matchedCount: 1 };
        },
    };
    return { rows, writes: () => writes, service: createMochiHistoryService({ repository, ...adapters }) };
}

test('stores and reopens durable, ordered entries with safe summaries and owner isolation', async () => {
    const { rows, service } = fixture();
    const conversation = await service.createConversation(owner);
    rows.get(conversation.id).title = 'Private metadata';
    const userMessage = message(1, { role: 'user' });
    await service.appendMessage(owner, conversation.id, userMessage, publicEntry('same-turn'));
    await service.appendMessage(owner, conversation.id, message(2), publicEntry('same-turn'));
    const reopened = await service.getConversation(owner, conversation.id);
    assert.equal(reopened.title, 'New conversation');
    assert.ok(reopened.updatedAt > conversation.updatedAt);
    assert.deepEqual(reopened.messages.map(row => row.role), ['user', 'assistant']);
    assert.doesNotMatch(JSON.stringify(reopened), /requestId|provenance|ownerId|Private metadata/);
    const error = { status: 404, code: 'NOT_FOUND', message: 'Conversation not found.' };
    await assert.rejects(service.getConversation(otherOwner, conversation.id), error);
    await assert.rejects(service.appendMessage(otherOwner, conversation.id, message(3), publicEntry('three')), error);
    await assert.rejects(service.getConversation(owner, missing), error);
    await assert.rejects(service.listConversations({ $ne: null }), { status: 401 });
});

test('concurrent appends prevent duplicates and conflicting IDs while preserving distinct messages', async () => {
    const { service, writes } = fixture();
    const { id } = await service.createConversation(owner);
    const append = (number, requestId, extra) => service.appendMessage(owner, id, message(number, extra), publicEntry(requestId));
    const [first, retry] = await Promise.all([
        append(1, 'first'), append(1, 'first', { createdAt: '2026-12-06T12:01:00Z' }), append(2, 'second'),
    ]);
    assert.deepEqual(first, retry);
    assert.equal(writes(), 2);
    assert.equal((await service.getConversation(owner, id)).messages.length, 2);
    await assert.rejects(append(1, 'first', { content: 'changed' }), { code: 'MESSAGE_CONFLICT' });
    await assert.rejects(append(3, 'first'), { code: 'MESSAGE_CONFLICT' });
    await assert.rejects(append(1, 'third'), { code: 'MESSAGE_CONFLICT' });
    const action = { id: missing, type: 'CREATE_ACADEMIC_TERM', status: 'PENDING',
        title: 'Create term', summary: 'Preview', details: [], expiresAt: new Date(Date.now() + 600_000).toISOString() };
    await append(4, 'action-turn', { pendingAction: action });
    await assert.rejects(append(4, 'action-turn', { pendingAction: { ...action, id } }), { code: 'MESSAGE_CONFLICT' });
    assert.equal(writes(), 3);
});

test('concurrent appends cannot overrun the count limit and an exact retry still works when full', async () => {
    const { service, rows } = fixture();
    const { id } = await service.createConversation(owner);
    rows.get(id).messages = Array.from({ length: MAX_STORED_MESSAGES - 1 }, (_, index) => ({
        ...publicEntry(`seed-${index}`), message: message(index),
    }));
    const append = number => service.appendMessage(owner, id, message(number), publicEntry(`append-${number}`));
    const results = await Promise.allSettled([append(201), append(202)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected').reason.code, 'CONVERSATION_LIMIT_REACHED');
    const winner = results[0].status === 'fulfilled' ? 201 : 202;
    assert.equal((await append(winner)).id, message(winner).id);
    assert.equal(rows.get(id).messages.length, MAX_STORED_MESSAGES);
});

test('counts the entire BSON document at the byte boundary under competing writes', async () => {
    const { service, rows, writes } = fixture({ revalidatePermission: async () => true });
    const { id } = await service.createConversation(owner);
    const row = rows.get(id);
    const first = { ...protectedEntry('one'), message: { ...message(1), cards: [], pendingAction: null } };
    row.internal = '';
    row.internal = 'x'.repeat(MAX_CONVERSATION_BYTES - BSON.serialize({
        ...row, messages: [first], historyRevision: new ObjectId(),
    }).length);
    const results = await Promise.allSettled([
        service.appendMessage(owner, id, message(1), protectedEntry('one')),
        service.appendMessage(owner, id, message(2), protectedEntry('two')),
    ]);
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].reason.code, 'CONVERSATION_LIMIT_REACHED');
    assert.equal(writes(), 1);
    assert.equal(BSON.serialize(rows.get(id)).length, MAX_CONVERSATION_BYTES);
});

test('native atomic update contains owner and revision conditions and measures complete candidate BSON', async (t) => {
    const ownerId = new ObjectId(owner);
    const id = new ObjectId(missing);
    const revision = new ObjectId();
    const change = { entry: { ...publicEntry('one'), message: message(1) }, updatedAt: timestamp, historyRevision: new ObjectId() };
    const mocked = t.mock.method(MochiConversation.collection, 'updateOne', async (filter, pipeline) => {
        assert.equal(filter.ownerId, ownerId);
        assert.equal(filter._id, id);
        assert.equal(filter.historyRevision, revision);
        const changes = pipeline[0].$set;
        assert.deepEqual(changes.messages.$concatArrays[1].$literal, [change.entry]);
        assert.deepEqual(filter.$expr.$and, [
            { $lte: [{ $size: changes.messages }, MAX_STORED_MESSAGES] },
            { $lte: [{ $bsonSize: { $mergeObjects: ['$$ROOT', changes] } }, MAX_CONVERSATION_BYTES] },
        ]);
        return { matchedCount: 1 };
    });
    await mochiHistoryRepository.appendIfCurrent(ownerId, id, revision, change);
    assert.equal(mocked.mock.callCount(), 1);
});

test('rejects missing provenance and filters entire protected replies, including assistant summaries, on revocation or failure', async () => {
    let status = 'allowed';
    const { service, rows } = fixture({
        async revalidatePermission(input) {
            const { requestCache, ...scope } = input;
            assert.ok(requestCache instanceof Map);
            assert.deepEqual(scope, { ownerId: owner, conversationId: id, reference });
            if (status === 'failed') throw new Error('private failure');
            return status === 'allowed';
        },
    });
    const { id } = await service.createConversation(owner);
    await assert.rejects(service.appendMessage(owner, id, message(1)), { code: 'VALIDATION_ERROR' });
    await assert.rejects(service.appendMessage(owner, id, message(1), {
        ...protectedEntry('one'), provenance: { kind: 'protected', references: [] },
    }), { code: 'VALIDATION_ERROR' });
    await service.appendMessage(owner, id, message(1), publicEntry('one'));
    const content = 'Protected academic summary';
    const protectedMessage = message(2, {
        content,
        cards: [{ type: 'course', title: 'Private title', data: { internal: 'Private result' },
            navigation: { target: 'STUDENT_ACADEMIC_RECORDS', params: { id: missing } } }],
    });
    await service.appendMessage(owner, id, protectedMessage, protectedEntry('two'));
    rows.get(id).messages.push({ message: message(3, { content: 'Legacy protected result' }) });
    assert.equal((await service.getAuthorizedAgentContext(owner, id)).at(-1).content, content);
    assert.deepEqual((await service.getConversation(owner, id)).messages.at(-1).cards, []);
    for (const denied of ['revoked', 'failed']) {
        status = denied;
        assert.deepEqual((await service.getConversation(owner, id)).messages.map(item => item.content), ['Reply 1']);
        assert.deepEqual((await service.getAuthorizedAgentContext(owner, id)).map(item => item.content), ['Reply 1']);
        assert.equal(await service.appendMessage(owner, id, protectedMessage, protectedEntry('two')), null);
    }
});

test('without authorization adapters, protected replies disappear and historical previews are inert', async () => {
    const { service } = fixture();
    const { id } = await service.createConversation(owner);
    const action = { id: missing, type: 'CREATE_ACADEMIC_TERM', status: 'PENDING',
        title: 'Term', summary: 'Preview', details: [], expiresAt: new Date(Date.now() + 600_000).toISOString() };
    assert.equal(await service.appendMessage(owner, id, message(1), protectedEntry('one')), null);
    await service.appendMessage(owner, id, message(2, { pendingAction: action }), publicEntry('two'));
    const { messages } = await service.getConversation(owner, id);
    assert.equal(messages.length, 1);
    assert.equal(messages[0].pendingAction, null);
});

test('only current authorized action state is replayed and agent context never includes previews', async () => {
    const action = { id: missing, type: 'CREATE_ACADEMIC_TERM', status: 'PENDING',
        title: 'Term', summary: 'Preview', details: [], expiresAt: new Date(Date.now() + 600_000).toISOString() };
    let current = action;
    const { service } = fixture({ readCurrentAction: async context => {
        assert.deepEqual(context, { ownerId: owner, conversationId: id, actionId: missing });
        if (current instanceof Error) throw current;
        return current;
    } });
    const { id } = await service.createConversation(owner);
    await service.appendMessage(owner, id, message(1, { pendingAction: action }), publicEntry('one'));
    for (const status of ['PENDING', 'SUCCEEDED', 'CANCELLED', 'EXPIRED', 'FAILED']) {
        current = { ...action, status };
        assert.equal((await service.getConversation(owner, id)).messages[0].pendingAction.status, status);
    }
    for (const invalid of [null, new Error('unavailable'), { ...action, id }, { ...action, expiresAt: timestamp.toISOString() }]) {
        current = invalid;
        assert.equal((await service.getConversation(owner, id)).messages[0].pendingAction, null);
    }
    assert.equal(Object.hasOwn((await service.getAuthorizedAgentContext(owner, id))[0], 'pendingAction'), false);
});

test('returns only the most recent 20 authorized messages in chronological order', async () => {
    const { service, rows } = fixture();
    const { id } = await service.createConversation(owner);
    rows.get(id).messages = Array.from({ length: 25 }, (_, index) => ({
        ...(index === 24 ? protectedEntry('last') : publicEntry(`seed-${index}`)), message: message(index),
    }));
    assert.deepEqual((await service.getAuthorizedAgentContext(owner, id)).map(entry => entry.content),
        Array.from({ length: 20 }, (_, index) => `Reply ${index + 4}`));
});

test('production proposal history excludes protected context and renders verified outcomes', async () => {
    const action = { id: missing, type: 'CREATE_ACADEMIC_TERM', status: 'PENDING',
        title: 'Term', summary: 'Preview', details: [], expiresAt: new Date(Date.now() + 600_000).toISOString() };
    let current = action;
    let permitted = true;
    const { service } = fixture({ includeProtectedAgentHistory: false,
        revalidatePermission: async () => permitted,
        readCurrentAction: async () => current,
        renderActionContent: fresh => `Backend status: ${fresh.status}`,
    });
    const { id } = await service.createConversation(owner);
    const saved = await service.appendMessage(owner, id, message(1, { pendingAction: action }), protectedEntry('one'));
    assert.equal(saved.content, 'Backend status: PENDING');
    assert.deepEqual(await service.getAuthorizedAgentContext(owner, id), []);
    current = { ...action, status: 'SUCCEEDED' };
    const [updated] = (await service.getConversation(owner, id)).messages;
    assert.equal(updated.content, 'Backend status: SUCCEEDED');
    assert.equal(updated.pendingAction.status, 'SUCCEEDED');
    permitted = false;
    assert.deepEqual((await service.getConversation(owner, id)).messages, []);
});


test('internal academic context includes checked provenance, but HTTP history does not expose it', async () => {
    let permitted = true;
    const { service } = fixture({ includeAgentProvenance: true, revalidatePermission: async () => permitted });
    const { id } = await service.createConversation(owner);
    await service.appendMessage(owner, id, message(1), publicEntry('one'));
    await service.appendMessage(owner, id, message(2), protectedEntry('two'));
    const context = await service.getAuthorizedAgentContext(owner, id);
    assert.deepEqual(context.map(entry => entry.provenance), [publicEntry('one').provenance, protectedEntry('two').provenance]);
    assert.ok((await service.getConversation(owner, id)).messages.every(entry => !Object.hasOwn(entry, 'provenance')));
    permitted = false;
    assert.deepEqual((await service.getAuthorizedAgentContext(owner, id)).map(entry => entry.content), ['Reply 1']);
});

test('academic context excludes action previews and action-derived entries', async () => {
    const { service } = fixture({ includeAgentProvenance: true, revalidatePermission: async () => true });
    const { id } = await service.createConversation(owner);
    const action = { id: missing, type: 'CREATE_ACADEMIC_TERM', status: 'PENDING', title: 'Term', summary: 'Preview', details: [], expiresAt: new Date(Date.now() + 600_000).toISOString() };
    await service.appendMessage(owner, id, message(1, { pendingAction: action }), protectedEntry('one'));
    await service.appendMessage(owner, id, message(2), { requestId: 'two', provenance: { kind: 'protected', references: [{ resource: 'mochi-pending-action', recordId: missing, permission: 'read-owned-action' }] } });
    await service.appendMessage(owner, id, message(3), protectedEntry('three'));
    assert.deepEqual((await service.getAuthorizedAgentContext(owner, id)).map(entry => entry.content), ['Reply 3']);
});

test('live cards replay only with current protected permission and never enter model context', async () => {
    let permitted = true;
    const { service } = fixture({ revalidatePermission: async () => permitted });
    const { id } = await service.createConversation(owner);
    const card = { type: 'schedule', title: 'Your weekly schedule', data: { sessions: [{ day: 'Monday', start: '08:00', end: '10:00', course: 'CS101', location: 'H1' }] }, navigation: { target: 'MY_SCHEDULE', params: { termId: missing } } };
    const provenance = { kind: 'protected', references: [{ resource: 'mochi-student-schedule', recordId: missing, permission: `own:advising_student:${'a'.repeat(64)}` }] };
    await service.appendMessage(owner, id, message(1, { cards: [card] }), publicEntry('public'));
    const saved = await service.appendMessage(owner, id, message(2, { cards: [card, { ...structuredClone(card), navigation: { target: 'https://example.invalid', params: {} } }] }), { requestId: 'protected', provenance });
    assert.deepEqual(saved.cards, [card]);
    assert.deepEqual((await service.getConversation(owner, id)).messages.map(m => m.cards), [[], [card]]);
    assert.ok((await service.getAuthorizedAgentContext(owner, id)).every(m => !Object.hasOwn(m, 'cards')));
    permitted = false;
    assert.deepEqual((await service.getConversation(owner, id)).messages.map(m => m.cards), [[]]);
});
