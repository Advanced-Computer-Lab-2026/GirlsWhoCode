function pause(ms, signal) {
    signal?.throwIfAborted();
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            signal?.removeEventListener('abort', abort);
            resolve();
        }, ms);
        function abort() {
            clearTimeout(timeout);
            reject(signal.reason);
        }
        signal?.addEventListener('abort', abort, { once: true });
    });
}

function previewError(code) {
    return Object.assign(new Error('Fictional action result is unavailable.'), { code });
}

export function createActionPreviewTransport({ now = Date.now, wait = pause } = {}) {
    const records = new Map();
    const snapshot = record => ({
        conversationId: record.conversationId,
        action: structuredClone(record.action),
    });

    function read(conversationId, actionId) {
        const record = records.get(actionId);
        if (!record || record.conversationId !== conversationId) return null;
        if (record.action.status === 'PENDING' && !record.claimed && now() >= Date.parse(record.action.expiresAt)) {
            record.action.status = 'EXPIRED';
        }
        return record;
    }

    return {
        add(conversationId, fixture) {
            records.set(fixture.action.id, { ...structuredClone(fixture), conversationId, claimed: false });
        },
        get(conversationId, id) {
            const record = read(conversationId, id);
            return record ? snapshot(record).action : null;
        },
        async mutate(operation, conversationId, id, { signal, onProgress } = {}) {
            signal?.throwIfAborted();
            const record = read(conversationId, id);
            if (!record || record.claimed || !['confirm', 'cancel'].includes(operation)) throw previewError('ACTION_CONFLICT');
            if (record.action.status === 'EXPIRED') return snapshot(record);
            if (record.action.status !== 'PENDING') throw previewError('ACTION_CONFLICT');

            record.claimed = true;
            if (record.scenario === 'conflict') {
                await wait(450, signal);
                record.action.status = 'CANCELLED';
                throw previewError('ACTION_CONFLICT');
            }
            if (operation === 'cancel') {
                await wait(450, signal);
                record.action.status = 'CANCELLED';
                return snapshot(record);
            }

            record.action.status = 'REVALIDATING';
            onProgress?.(snapshot(record));
            await wait(550, signal);
            record.action.status = 'EXECUTING';
            onProgress?.(snapshot(record));
            await wait(650, signal);
            record.action.status = record.scenario === 'fail' ? 'FAILED' : 'SUCCEEDED';
            if (record.scenario === 'uncertain') throw previewError('OUTCOME_UNKNOWN');
            return snapshot(record);
        },
    };
}
