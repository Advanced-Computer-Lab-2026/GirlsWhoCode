import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/useAuth.js';
import {
    fetchRevalidatingResource, isAbortError, peekRevalidatingResource, revalidatingIdentity, subscribeRevalidatingResources,
} from '../advising-directory/useDirectoryResource.js';
import { invalidateMochi, isFresh, mochiKey as keyFor, onMochiRemembered } from './mochiCache.js';

// React access to Mochi's World's kept data (see mochiCache.js).
export { fetchMochi, invalidateMochi, peekMochi, prefetchMochi, rememberMochi } from './mochiCache.js';

export function useMochiIdentity() {
    const { user } = useAuth();
    return revalidatingIdentity(user);
}

/**
 * { value, error, loading, arrived, reload } for one resource.
 * value is the cached value at once when there is one; it is revalidated in the
 * background when stale. `arrived` is true when the view started without data,
 * so its content may fade in once; revisits render immediately, without motion.
 */
export function useMochiResource(name, load, { enabled = true } = {}) {
    const identity = useMochiIdentity();
    const key = enabled ? keyFor(identity, name) : null;
    const loadRef = useRef(load);
    useEffect(() => { loadRef.current = load; }, [load]);
    const [own, setOwn] = useState(null);
    const [generation, setGeneration] = useState(0);
    const [, setTick] = useState(0);
    const [startedEmpty] = useState(() => key === null || peekRevalidatingResource(key) === null);

    useEffect(() => {
        if (key === null) return undefined;
        const unsubscribeCache = subscribeRevalidatingResources(prefix => { if (key.startsWith(prefix)) setGeneration(g => g + 1); });
        const unsubscribeUpdates = onMochiRemembered(updated => { if (updated === key) setTick(t => t + 1); });
        return () => { unsubscribeCache(); unsubscribeUpdates(); };
    }, [key]);

    useEffect(() => {
        if (key === null || isFresh(key, name)) return undefined;
        let active = true;
        const request = fetchRevalidatingResource(key, () => loadRef.current());
        request.promise.then(
            value => { if (active) setOwn({ key, value }); },
            error => { if (active && !isAbortError(error)) setOwn(previous => ({ key, error, value: previous?.key === key ? previous.value : undefined })); },
        );
        return () => { active = false; request.release(); };
    }, [key, name, generation]);

    const reload = useCallback(() => { if (identity) invalidateMochi(identity, name); }, [identity, name]);
    if (key === null) return { value: undefined, error: null, loading: false, arrived: false, confirmed: false, reload };
    const cached = peekRevalidatingResource(key);
    const mine = own?.key === key ? own : null;
    const value = cached ? cached.value : mine?.value;
    const error = mine?.error && !cached ? mine.error : null;
    // confirmed: this visit's check with the server has finished (or the value is within its
    // freshness window). After a failed check the last known value is used.
    const confirmed = value !== undefined && (mine !== null || isFresh(key, name));
    return { value, error, loading: value === undefined && !error, arrived: startedEmpty, confirmed, reload };
}

// Loaders shared by every destination, so one cache entry serves them all.
export const mochiLoaders = {
    courses: api => () => api.courses().then(result => ({ courses: result.courses, notice: result.notice ?? null })),
    goals: api => () => api.goals(),
    companion: api => () => api.companion(),
    room: api => () => api.room(),
    session: api => () => api.activeSession().then(result => ({ session: result.session, receivedAt: Date.now(), expired: Boolean(result.expired) })),
};
