import {
    fetchRevalidatingResource, invalidateRevalidatingResource, peekRevalidatingResource,
    rememberRevalidatingResource, revalidatingKey, updateRevalidatingResource,
} from '../advising-directory/useDirectoryResource.js';

// Mochi's World data, kept between visits to its destinations.
//
// Built on the application's account-scoped revalidating cache, so:
// - every value is keyed by the signed-in account and role, and the whole cache
//   is cleared (and in-flight requests abandoned) on logout or an account change;
// - identical concurrent requests share one network call;
// - it is memory only and bounded: nothing is written to browser storage.
//
// A destination shows its last confirmed value immediately and revalidates it
// quietly once it is older than its freshness window. Mutations invalidate the
// affected resources, which refetches them for every view showing them.

// How long a value is trusted without asking the server again. The focus
// session is always revalidated (its timing is authoritative on the server), and
// so is the block list, which the café can change.
const FRESH_MS = { session: 0, blocks: 0, word: 5_000, cafeMap: 5 * 60_000, voice: 60_000, courses: 60_000, options: 60_000 };
const DEFAULT_FRESH_MS = 15_000;

const resourceName = name => `mochi:${name}`;
const updateListeners = new Set();

const keyFor = (identity, name) => revalidatingKey(identity, resourceName(name));

/** The cached value for a resource, or undefined. */
export function peekMochi(identity, name) {
    const key = keyFor(identity, name);
    return key === null ? undefined : peekRevalidatingResource(key)?.value;
}

/** Stores a value confirmed by the server (for example a mutation's response). */
export function rememberMochi(identity, name, value) {
    const key = keyFor(identity, name);
    if (key === null || value === undefined) return;
    // Abandon any request still loading an older copy, so it cannot overwrite this one.
    updateRevalidatingResource(identity, resourceName(name), () => value);
    rememberRevalidatingResource(key, value);
    updateListeners.forEach(listener => listener(key));
}

/** Marks resources out of date: every view showing them refetches quietly. */
export function invalidateMochi(identity, ...names) {
    names.forEach(name => invalidateRevalidatingResource(identity, resourceName(name)));
}

export function isFresh(key, name) {
    const entry = peekRevalidatingResource(key);
    return Boolean(entry) && Date.now() - entry.savedAt < (FRESH_MS[name] ?? DEFAULT_FRESH_MS);
}

/** Loads one resource unless a fresh copy is cached; shares any request already running. */
export function fetchMochi(identity, name, load, { force = false } = {}) {
    const key = keyFor(identity, name);
    if (key === null) return Promise.reject(new Error('Not signed in.'));
    if (!force && isFresh(key, name)) return Promise.resolve(peekRevalidatingResource(key).value);
    const request = fetchRevalidatingResource(key, () => load());
    return request.promise.finally(() => request.release());
}

/** Warms the cache for a destination the student is likely to open next. */
export function prefetchMochi(identity, name, load) {
    if (!identity) return;
    fetchMochi(identity, name, load).catch(() => {});
}

/** Listens for values stored with rememberMochi (called with the cache key). */
export function onMochiRemembered(listener) {
    updateListeners.add(listener);
    return () => updateListeners.delete(listener);
}

export { keyFor as mochiKey };
