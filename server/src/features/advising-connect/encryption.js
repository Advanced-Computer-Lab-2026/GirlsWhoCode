import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function key() {
    const value = process.env.ADVISING_CONNECT_ENCRYPTION_KEY;
    if (!/^[a-fA-F0-9]{64}$/.test(value ?? '')) {
        throw new Error('Advising Connect encryption key is missing or invalid.');
    }
    return Buffer.from(value, 'hex');
}

// Bind ciphertext to its immutable record context to prevent record swapping.
function contextBytes({ conversationId, messageId, kind }) {
    if (![conversationId, messageId].every(v => typeof v === 'string' && /^[a-fA-F0-9]{24}$/.test(v)) || !['text', 'voice'].includes(kind)) {
        throw new Error('Invalid encryption context.');
    }
    return Buffer.from(JSON.stringify(['advising-connect-v1', conversationId, messageId, kind]));
}

export function encryptContent(content, context) {
    if (!Buffer.isBuffer(content) && typeof content !== 'string') throw new TypeError('Invalid content.');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    cipher.setAAD(contextBytes(context));
    const ciphertext = Buffer.concat([cipher.update(content), cipher.final()]);
    return { version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
}

export function decryptContent(record, context) {
    if (record.version !== 1) throw new Error('Unsupported encryption version.');
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(record.iv, 'base64'), { authTagLength: 16 });
    decipher.setAAD(contextBytes(context));
    decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(record.ciphertext, 'base64')), decipher.final()]);
}
