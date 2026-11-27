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

/* ------------------------------------------------------------------------- *
 * Opt-in stale-while-revalidate cache, used only by Academic Records (own
 * records), Graduation Plan and Notifications. The hooks above are unchanged.
 *
 * - A cached value is shown only while a fresh request is in flight. Every
 *   mount revalidates, so the server stays authoritative.
 * - Cached values are display data only. They never authorize an action or
 *   prove current eligibility; the backend checks every request.
 * - Keys are scoped by account identity. The cache is cleared on every
 *   identity change (logout, account switch, expired session) and a response
 *   started under a previous identity can never repopulate it.
 * - Concurrent identical requests share one network request.
 * - Memory only and bounded; nothing is written to browser storage.
 * ------------------------------------------------------------------------- */
const REVALIDATING_MAX_AGE = 5 * 60_000;
const REVALIDATING_STALE_AFTER = 60_000;
const revalidatingEntries = new Map();
const revalidatingInflight = new Map();
const revalidatingListeners = new Set();
let revalidatingEpoch = 0;

/** Identity used in cache keys. Prefers an immutable account ID when the session provides one. */
export function revalidatingIdentity(user) {
    const account = user?.id ?? user?._id ?? user?.gucEmail;
    return account && user?.role ? `${account}|${user.role}` : null;
}

const resourcePrefix = (identity, resource) => `${identity}\u0000${resource}\u0000`;

/** Cache key for one resource; null (no caching) without an identity. */
export function revalidatingKey(identity, resource, params = null) {
    return identity ? `${resourcePrefix(identity, resource)}${JSON.stringify(params)}` : null;
}

function notifyRevalidating(prefix) {
    revalidatingListeners.forEach((listener) => listener(prefix));
}

/** Drops every cached value and abandons in-flight requests. Called on identity changes. */
export function resetRevalidatingResources() {
    revalidatingEpoch += 1;
    revalidatingEntries.clear();
    revalidatingInflight.forEach((entry) => entry.controller.abort());
    revalidatingInflight.clear();
    notifyRevalidating('');
}

/** Removes an identity's cached values for a resource after a successful mutation. */
export function invalidateRevalidatingResource(identity, resource) {
    if (!identity) return;
    const prefix = resourcePrefix(identity, resource);
    for (const key of [...revalidatingEntries.keys()]) if (key.startsWith(prefix)) revalidatingEntries.delete(key);
    // Abandon outdated requests before notifying subscribers.
    for (const [key, entry] of revalidatingInflight) {
        if (key.startsWith(prefix)) {
            entry.controller.abort();
            revalidatingInflight.delete(key);
        }
    }
    notifyRevalidating(prefix);
}

/** Applies a confirmed server result to an identity's cached values for a resource. */
export function updateRevalidatingResource(identity, resource, update) {
    if (!identity) return;
    const prefix = resourcePrefix(identity, resource);
    revalidatingEntries.forEach((entry, key) => {
        if (key.startsWith(prefix)) revalidatingEntries.set(key, { ...entry, value: update(entry.value) });
    });
    for (const [key, entry] of revalidatingInflight) {
        if (key.startsWith(prefix)) {
            entry.controller.abort();
            revalidatingInflight.delete(key);
        }
    }
    notifyRevalidating(prefix);
}

/** Saves a value derived from a confirmed response (for example, the last term shown). */
export function rememberRevalidatingResource(key, value) {
    if (key === null) return;
    revalidatingEntries.delete(key);
    revalidatingEntries.set(key, { value, savedAt: Date.now(), epoch: revalidatingEpoch });
    while (revalidatingEntries.size > 48) revalidatingEntries.delete(revalidatingEntries.keys().next().value);
}

/** A usable cached value with its age state, or null. */
export function peekRevalidatingResource(key) {
    const entry = key === null ? undefined : revalidatingEntries.get(key);
    if (!entry || entry.epoch !== revalidatingEpoch) return null;
    const age = Date.now() - entry.savedAt;
    if (age > REVALIDATING_MAX_AGE) return null;
    return { value: entry.value, savedAt: entry.savedAt, stale: age > REVALIDATING_STALE_AFTER };
}

/**
 * Starts or joins the request for a key. Identical concurrent requests share one
 * network call, which is aborted only when its last subscriber releases it.
 */
export function fetchRevalidatingResource(key, load) {
    if (key === null || key === undefined) {
        throw new TypeError('An account-scoped cache key is required');
    }
    let entry = revalidatingInflight.get(key);
    if (!entry) {
        const controller = new AbortController();
        const epoch = revalidatingEpoch;
        entry = { controller, subscribers: 0 };
        const current = entry;
        entry.promise = Promise.resolve()
            .then(() => load(controller.signal))
            .then((value) => {
                // Never deliver a response from an abandoned request.
                if (epoch !== revalidatingEpoch || controller.signal.aborted) {
                    throw new DOMException('Request invalidated', 'AbortError');
                }
                // Discard a response that started before logout or an account switch.
                if (epoch === revalidatingEpoch && !controller.signal.aborted) {
                    revalidatingEntries.delete(key);
                    revalidatingEntries.set(key, { value, savedAt: Date.now(), epoch });
                    while (revalidatingEntries.size > 48) revalidatingEntries.delete(revalidatingEntries.keys().next().value);
                }
                return value;
            })
            .finally(() => {
                if (revalidatingInflight.get(key) === current) revalidatingInflight.delete(key);
            });
        revalidatingInflight.set(key, entry);
    }
    const joined = entry;
    joined.subscribers += 1;
    let released = false;
    return {
        promise: joined.promise,
        release() {
            if (released) return;
            released = true;
            joined.subscribers -= 1;
            // Deferred so a StrictMode remount can rejoin instead of restarting the request.
            queueMicrotask(() => {
                if (joined.subscribers <= 0 && revalidatingInflight.get(key) === joined) {
                    joined.controller.abort();
                    revalidatingInflight.delete(key);
                }
            });
        },
    };
}

export function subscribeRevalidatingResources(listener) {
    revalidatingListeners.add(listener);
    return () => revalidatingListeners.delete(listener);
}

export const isAbortError = (error) =>
    error?.name === 'AbortError' || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED';

/**
 * Same result shape as useDirectoryResource ({ status, value, error }) plus `freshness`:
 * 'fresh' (loaded by this view), 'refreshing' (recent cached value, revalidating),
 * 'stale' (cached value older than a minute, revalidating) or 'refresh-failed'
 * (revalidation failed; cached value kept with `error` and `savedAt`).
 * key=null disables the hook: no request and no cache.
 */
export function useRevalidatingResource(load, key, retry = 0, { identity = null, resource } = {}) {
    const cacheKey = key === null ? null : revalidatingKey(identity, resource, key);
    const [result, setResult] = useState(null);
    const [generation, setGeneration] = useState(0);

    useEffect(() => {
        if (cacheKey === null) return undefined;
        // Refetch only when this key is invalidated or the cache is reset.
        return subscribeRevalidatingResources((prefix) => {
            if (cacheKey.startsWith(prefix)) setGeneration((value) => value + 1);
        });
    }, [cacheKey]);

    useEffect(() => {
        if (cacheKey === null) return undefined;
        let active = true;
        const request = fetchRevalidatingResource(cacheKey, (signal) => load(key, signal));
        request.promise.then(
            (value) => { if (active) setResult({ cacheKey, retry, generation, status: 'success', value }); },
            (error) => { if (active && !isAbortError(error)) setResult({ cacheKey, retry, generation, status: 'error', error }); },
        );
        return () => {
            active = false;
            request.release();
        };
    }, [load, key, cacheKey, retry, generation]);

    if (cacheKey === null) return { status: 'idle' };
    const own = result?.cacheKey === cacheKey && result.retry === retry && result.generation === generation ? result : null;
    if (own?.status === 'success') return { status: 'success', value: own.value, freshness: 'fresh' };
    const cached = peekRevalidatingResource(cacheKey);
    if (own?.status === 'error') {
        return cached
            ? { status: 'success', value: cached.value, freshness: 'refresh-failed', error: own.error, savedAt: cached.savedAt }
            : { status: 'error', error: own.error };
    }
    if (cached) return { status: 'success', value: cached.value, freshness: cached.stale ? 'stale' : 'refreshing', savedAt: cached.savedAt };
    // Keep showing this view's last value while an invalidation refetch runs.
    if (result?.cacheKey === cacheKey && result.status === 'success') return { status: 'success', value: result.value, freshness: 'refreshing' };
    return { status: 'loading' };
}
