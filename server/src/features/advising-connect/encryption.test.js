import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encryptContent, decryptContent } from './encryption.js';
process.env.ADVISING_CONNECT_ENCRYPTION_KEY = randomBytes(32).toString('hex');
const context = { conversationId: 'a'.repeat(24), messageId: 'b'.repeat(24), kind: 'text' };
test('text round trip and randomized IV', () => {
    const a = encryptContent('private message', context), b = encryptContent('private message', context);
    assert.equal(decryptContent(a, context).toString(), 'private message');
    assert.notEqual(a.iv, b.iv);
});
test('binary round trip', () => {
    const bytes = randomBytes(128), c = {...context, kind:'voice'};
    assert.deepEqual(decryptContent(encryptContent(bytes,c),c),bytes);
});
test('reject tampering and cross-record replay', () => {
    const a = encryptContent('secret', context);
    assert.throws(() => decryptContent({...a, tag: Buffer.alloc(16).toString('base64')}, context));
    assert.throws(() => decryptContent(a, {...context, messageId:'c'.repeat(24)}));
});
test('reject missing key', () => {
    const previous = process.env.ADVISING_CONNECT_ENCRYPTION_KEY;
    delete process.env.ADVISING_CONNECT_ENCRYPTION_KEY;
    try { assert.throws(() => encryptContent('secret',context)); } finally { process.env.ADVISING_CONNECT_ENCRYPTION_KEY = previous; }
});
