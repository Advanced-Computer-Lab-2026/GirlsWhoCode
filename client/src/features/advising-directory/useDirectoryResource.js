import { useEffect, useState } from 'react';

export function useDirectoryResource(load, key, retry, { keepPreviousData = false } = {}) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (key === null) return;
        const abort = new AbortController();
        load(key, abort.signal).then((value) => {
            if (!abort.signal.aborted) setResult({ key, retry, status: 'success', value });
        }).catch((error) => {
            if (!abort.signal.aborted) setResult({ key, retry, status: 'error', error });
        });
        return () => abort.abort();
    }, [load, key, retry]);
    if (key === null) return { status: 'idle' };
    const current = result?.key === key && result.retry === retry;
    const previous = keepPreviousData && result?.key === key && result.status === 'success';
    return current || previous ? result : { status: 'loading' };
}

// Page-scoped optimization. Keep the original hook unchanged for academic
// records and other features which require their own freshness semantics.
const resolvedResources = new WeakMap();

function resourceBucket(load) {
    let bucket = resolvedResources.get(load);
    if (!bucket) {
        bucket = new Map();
        resolvedResources.set(load, bucket);
    }
    return bucket;
}

/**
 * Read a recently loaded page instantly when returning from student details or
 * revisiting a filter. Cache is keyed by signed-in account and query, and is
 * bypassed by explicit retry. Nothing is stored outside this browser tab.
 * Requests still start immediately (there is no minimum spinner duration).
 */
export function useCachedDirectoryResource(
    load, key, retry = 0, { sessionKey = '', maxAge = 20_000 } = {}
) {
    const [result, setResult] = useState(null);
    const cacheKey = key === null ? null : `${sessionKey}\u0000${key}`;
    const bucket = resourceBucket(load);
    const cached = cacheKey === null ? null : bucket.get(cacheKey);
    const fresh = Boolean(
        cached && cached.retry >= retry && Date.now() - cached.savedAt < maxAge
    );

    useEffect(() => {
        if (key === null) return undefined;
        const known = bucket.get(cacheKey);
        if (known && known.retry >= retry && Date.now() - known.savedAt < maxAge) {
            return undefined;
        }

        let active = true;
        let abort;
        // Defer by one microtask. React StrictMode's throwaway dev effect can
        // clean up without starting a duplicate network request.
        Promise.resolve().then(() => {
            if (!active) return;
            abort = new AbortController();
            return load(key, abort.signal).then((value) => {
                if (!active || abort.signal.aborted) return;
                bucket.set(cacheKey, { value, savedAt: Date.now(), retry });
                // Bound memory in a long-running browser tab.
                while (bucket.size > 48) bucket.delete(bucket.keys().next().value);
                setResult({ cacheKey, retry, status: 'success', value });
            }).catch((error) => {
                if (active && !abort.signal.aborted) {
                    setResult({ cacheKey, retry, status: 'error', error });
                }
            });
        });
        return () => {
            active = false;
            abort?.abort();
        };
    }, [load, key, retry, cacheKey, maxAge, bucket]);

    if (key === null) return { status: 'idle' };
    if (fresh) return { status: 'success', value: cached.value, cached: true };
    if (result?.cacheKey === cacheKey && result.retry === retry) return result;
    return { status: 'loading' };
}
