import { lazy, useEffect } from 'react';
import { matchPath } from 'react-router-dom';
import { navigationByRole, sharedNavigation } from '../components/layout/navigation.js';

// Route chunks are static JavaScript only. Preloading one never fetches data and never
// bypasses AppLayout or RoleGuard: the page still renders only after authorization.
const registry = [];

// Frequent destinations opened from menu items rather than links (no hover/focus intent).
const menuRoutesByRole = {
    ADVISING_STUDENT: ['/student/wallet'], // TopBar profile menu, Advising Students only
};

/**
 * React.lazy with a memoized loader that can run before the route renders.
 * Once the chunk has loaded, React receives an already-resolved thenable and renders
 * the page synchronously, so a preloaded route shows no Suspense fallback.
 *
 * @param {() => Promise<{ default: unknown }>} factory
 * @param {string[]} paths Route patterns served by this component.
 * @param {{ idle?: boolean }} options `idle: false` keeps a large chunk on-intent only.
 */
export function lazyRoute(factory, paths = [], { idle = true } = {}) {
    let pending = null;
    let loaded = null;
    const load = () => {
        pending ??= factory().then(
            (module) => { loaded = module; return module; },
            (error) => { pending = null; throw error; },
        );
        return pending;
    };
    const Component = lazy(() => (loaded ? { then: (resolve) => resolve(loaded) } : load()));
    registry.push({ paths, load, idle });
    return Component;
}

function findRoute(pathname) {
    return registry.find(({ paths }) => paths.some((path) => matchPath({ path, end: true }, pathname)));
}

export function preloadPath(pathname, { intent = true } = {}) {
    const route = findRoute(pathname);
    if (!route || (!intent && !route.idle)) return Promise.resolve();
    return route.load().catch(() => {});
}

const whenIdle = (callback) => (window.requestIdleCallback
    ? window.requestIdleCallback(callback, { timeout: 2000 })
    : window.setTimeout(callback, 200));
const cancelIdle = (id) => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : window.clearTimeout(id));

// The current page is still loading while its skeleton or busy state is visible.
const pageIsBusy = () => Boolean(document.querySelector(
    '.guc-shell-page [aria-busy="true"], .guc-shell-page .acl-skeleton-line',
));

/**
 * Preloads the signed-in role's navigation chunks once the current page has finished
 * its own requests, one chunk at a time during idle periods. Links also preload on
 * hover, focus or touch. Nothing runs before authentication resolves a role.
 */
export function useRoutePreloading(role) {
    useEffect(() => {
        if (!role) return undefined;
        let cancelled = false;
        let timer = null;
        let idleId = null;

        const onIntent = (event) => {
            const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
            if (!link || link.origin !== window.location.origin) return;
            preloadPath(link.pathname);
        };
        document.addEventListener('pointerover', onIntent, { passive: true });
        document.addEventListener('focusin', onIntent);
        document.addEventListener('touchstart', onIntent, { passive: true });

        const queue = [
            ...[...(navigationByRole[role] ?? []), ...sharedNavigation].map((item) => item.to),
            ...(menuRoutesByRole[role] ?? []),
        ];
        const saveData = navigator.connection?.saveData === true;
        const startedAt = Date.now();
        const next = () => {
            if (cancelled || !queue.length) return;
            idleId = whenIdle(() => {
                preloadPath(queue.shift(), { intent: false }).then(() => {
                    if (!cancelled) timer = window.setTimeout(next, 50);
                });
            });
        };
        const waitForQuietPage = () => {
            if (cancelled) return;
            // Do not compete with the current page's critical requests; give up preloading after 8s if still busy.
            if (pageIsBusy()) {
                if (Date.now() - startedAt < 8000) timer = window.setTimeout(waitForQuietPage, 300);
                return;
            }
            next();
        };
        if (!saveData) timer = window.setTimeout(waitForQuietPage, 1000);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            if (idleId !== null) cancelIdle(idleId);
            document.removeEventListener('pointerover', onIntent);
            document.removeEventListener('focusin', onIntent);
            document.removeEventListener('touchstart', onIntent);
        };
    }, [role]);
}
